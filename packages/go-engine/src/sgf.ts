import { replay } from './board.js'
import type { Game } from './board.js'
import { BLACK, BOARD_SIZES, WHITE, defaultKomi, isGameConfig } from './types.js'
import type { BoardSize, Color, GameConfig, Outcome, PositionEdit, ReplayStep, Setup } from './types.js'
import { handicapPoints } from './opening.js'

type Node = Map<string, string[]>
interface Tree { nodes: Node[]; children: Tree[] }
export interface SgfMetadata { blackName?: string; whiteName?: string; date?: string }
export interface SgfLine { name: string; game: Game; comments: Record<number, string>; metadata: SgfMetadata }

function parseCollection(source: string): Tree[] {
  let i = 0
  const peek = () => source[i]
  const space = () => { while (/\s/.test(peek() ?? '')) i++ }
  function expect(character: string) {
    space()
    if (peek() !== character) throw new Error('SGF 格式有误，字符位置 ' + (i + 1) + ' 应为 ' + character)
    i++
  }
  function value(): string {
    expect('[')
    let output = ''
    while (i < source.length) {
      const character = source[i++]
      if (character === ']') return output
      if (character === '\\') {
        const escaped = source[i++]
        if (escaped === '\r' && peek() === '\n') i++
        if (escaped !== '\r' && escaped !== '\n') output += escaped ?? ''
      } else output += character
    }
    throw new Error('SGF 属性缺少右方括号')
  }
  function tree(depth: number): Tree {
    if (depth > 120) throw new Error('SGF 分支嵌套过深')
    expect('(')
    space()
    const nodes: Node[] = []
    while (peek() === ';') {
      i++
      space()
      const node: Node = new Map()
      while (/[A-Za-z]/.test(peek() ?? '')) {
        const start = i
        while (/[A-Za-z]/.test(peek() ?? '')) i++
        const key = source.slice(start, i).toUpperCase()
        const values = [value()]
        space()
        while (peek() === '[') {
          values.push(value())
          space()
        }
        if (node.has(key)) throw new Error('SGF 节点包含重复属性 ' + key)
        node.set(key, values)
      }
      nodes.push(node)
    }
    if (!nodes.length) throw new Error('SGF 分支没有节点')
    const children: Tree[] = []
    while (peek() === '(') {
      children.push(tree(depth + 1))
      space()
    }
    expect(')')
    return { nodes, children }
  }
  const roots: Tree[] = []
  space()
  while (peek() === '(') {
    roots.push(tree(0))
    space()
  }
  if (!roots.length || i < source.length) throw new Error('请选择有效的 SGF 棋谱')
  return roots
}

const item = (node: Node, key: string) => node.get(key)?.[0]
const encodePoint = (point: number, size: BoardSize) => String.fromCharCode(97 + point % size, 97 + Math.floor(point / size))
function decodePoint(value: string, size: BoardSize): number {
  const [column, row] = [...value].map(character => character.charCodeAt(0) - 97)
  if (value.length !== 2 || column < 0 || row < 0 || column >= size || row >= size) {
    throw new Error('SGF 坐标无效：' + value)
  }
  return row * size + column
}
function points(node: Node, key: string, size: BoardSize) {
  return (node.get(key) ?? []).flatMap(value => {
    const corners = value.split(':')
    const first = decodePoint(corners[0], size)
    if (corners.length === 1) return [first]
    if (corners.length !== 2) throw new Error('SGF 范围无效')
    const last = decodePoint(corners[1], size)
    const result: number[] = []
    for (let row = Math.floor(first / size); row <= Math.floor(last / size); row++) {
      for (let col = first % size; col <= last % size; col++) result.push(row * size + col)
    }
    if (!result.length) throw new Error('SGF 范围无效')
    return result
  })
}
function player(value?: string): Color | undefined {
  if (value === undefined) return undefined
  if (value === 'B') return BLACK
  if (value === 'W') return WHITE
  throw new Error('SGF 执色无效')
}
function readOutcome(value?: string): Outcome | null {
  if (!value || /^(?:\?|Void|Unknown)$/i.test(value)) return null
  if (/^(?:0|draw|jigo)$/i.test(value)) return { winner: null, margin: 0, reason: 'score' }
  const result = /^([BW])\+(.*)$/i.exec(value)
  if (!result) return null
  const winner = player(result[1].toUpperCase())!
  if (/^(r|resign)$/i.test(result[2])) return { winner, reason: 'resign' }
  if (/^(t|time)$/i.test(result[2])) return { winner, reason: 'timeout' }
  if (result[2] && Number.isFinite(Number(result[2]))) return { winner, reason: 'score', margin: Number(result[2]) }
  return { winner, reason: 'record' }
}

function importLine(nodes: Node[], name: string): SgfLine {
  const [root] = nodes
  if (item(root, 'GM') && item(root, 'GM') !== '1') throw new Error('SGF 棋种不是围棋')
  const size = Number(item(root, 'SZ') ?? 19) as BoardSize
  if (!BOARD_SIZES.includes(size)) throw new Error('仅支持 9×9、13×13、19×19 棋谱')
  const rules = /japan|korea|日本|韩国|日韩/i.test(item(root, 'RU') ?? '') ? 'japanese' : 'chinese'
  const handicap = Number(item(root, 'HA') ?? 0)
  const config: GameConfig = { size, rules, handicap, komi: Number(item(root, 'KM') ?? defaultKomi(rules)) }
  if (!isGameConfig(config)) throw new Error('SGF 对局设置无效')
  const clear = new Set(points(root, 'AE', size))
  const setup: Setup = {
    black: (root.has('AB') ? points(root, 'AB', size) : handicapPoints(size, handicap)).filter(p => !clear.has(p)),
    white: points(root, 'AW', size).filter(p => !clear.has(p)),
    toPlay: player(item(root, 'PL')) ?? (handicap ? WHITE : BLACK),
  }
  const steps: ReplayStep[] = []
  const comments: Record<number, string> = {}
  let result: string | undefined
  for (const [index, node] of nodes.entries()) {
    if (node.has('B') && node.has('W')) throw new Error('SGF 节点同时包含黑白着法')
    if (index && ['AB', 'AW', 'AE', 'PL'].some(key => node.has(key))) {
      steps.push({ edit: {
        black: points(node, 'AB', size), white: points(node, 'AW', size), clear: points(node, 'AE', size),
        toPlay: player(item(node, 'PL')),
      } })
    }
    const color = node.has('B') ? BLACK : node.has('W') ? WHITE : undefined
    if (color) {
      const move = item(node, color === BLACK ? 'B' : 'W')!
      steps.push({ point: !move || move === 'tt' ? null : decodePoint(move, size), color })
    }
    const comment = item(node, 'C')
    if (comment) comments[steps.length] = [comments[steps.length], comment].filter(Boolean).join('\n')
    result = item(node, 'RE') ?? result
  }
  let game = replay(config, setup, steps)
  const outcome = readOutcome(result)
  const dead = new Set(points(root, 'XD', size))
  const neutral = new Set(points(root, 'XN', size))
  if (outcome) game = { ...game, phase: 'finished', outcome, dead, neutral }
  return { name, game, comments, metadata: {
    blackName: item(root, 'PB'), whiteName: item(root, 'PW'), date: item(root, 'DT'),
  } }
}

export function importSgf(source: string): SgfLine[] {
  if (source.length > 2_000_000) throw new Error('SGF 文件过大')
  const roots = parseCollection(source)
  const lines: SgfLine[] = []
  function visit(tree: Tree, preceding: Node[], route: number[], title: string) {
    const nodes = [...preceding, ...tree.nodes]
    if (tree.children.length) {
      tree.children.forEach((child, index) => visit(child, nodes, [...route, index + 1], title))
    } else {
      if (lines.length >= 200) throw new Error('SGF 分支过多')
      lines.push(importLine(nodes, lines.length === 0 ? title + ' · 主谱' : title + ' · 分支 ' + route.join('.')))
    }
  }
  roots.forEach((root, index) => visit(root, [], [], item(root.nodes[0], 'GN') || '棋谱 ' + (index + 1)))
  return lines
}

function property(key: string, values: string[]): string {
  return values.length ? key + values.map(value => '[' + value.replace(/[\\\]]/g, '\\$&') + ']').join('') : ''
}
function outcomeValue(outcome: Outcome): string {
  if (!outcome.winner) return '0'
  const prefix = outcome.winner === BLACK ? 'B+' : 'W+'
  if (outcome.reason === 'resign') return prefix + 'R'
  if (outcome.reason === 'timeout') return prefix + 'T'
  return prefix + (outcome.margin ?? '')
}
function setupProperties(edit: PositionEdit, size: BoardSize) {
  return property('AB', edit.black.map(point => encodePoint(point, size)))
    + property('AW', edit.white.map(point => encodePoint(point, size)))
    + property('AE', edit.clear.map(point => encodePoint(point, size)))
    + (edit.toPlay ? property('PL', [edit.toPlay === BLACK ? 'B' : 'W']) : '')
}
export function exportSgf(game: Game, metadata: SgfMetadata = {}, comments: Record<number, string> = {}): string {
  const { config: { size, rules, komi, handicap }, setup, outcome } = game
  const root = ['GM[1]FF[4]CA[UTF-8]AP[Shudan:1.0]', property('SZ', [String(size)]),
    property('RU', [rules === 'chinese' ? 'Chinese' : 'Japanese']), property('KM', [String(komi)]),
    handicap ? property('HA', [String(handicap)]) : '', setupProperties({ ...setup, clear: [] }, size),
    property('PB', metadata.blackName ? [metadata.blackName] : []),
    property('PW', metadata.whiteName ? [metadata.whiteName] : []),
    property('DT', metadata.date ? [metadata.date] : []),
    property('RE', outcome ? [outcomeValue(outcome)] : []),
    property('XD', [...game.dead].map(point => encodePoint(point, size))),
    property('XN', [...game.neutral].map(point => encodePoint(point, size))),
    property('C', comments[0] ? [comments[0]] : []),
  ].join('')
  const moves = game.steps.map((step, index) => {
    const node = 'edit' in step ? setupProperties(step.edit, size)
      : property(step.color === BLACK ? 'B' : 'W', [step.point === null ? '' : encodePoint(step.point, size)])
    const comment = comments[index + 1]
    return ';' + node + property('C', comment ? [comment] : [])
  })
  return '(;' + root + moves.join('') + ')\n'
}
