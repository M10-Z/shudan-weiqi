import { handicapPoints } from './opening.js'
import { scoreBoard } from './scoring.js'
import { BLACK, WHITE, isGameConfig, other } from './types.js'
import type { BoardSize, Color, GameConfig, Move, MoveError, Outcome, Phase, Position, PositionEdit, ReplayStep, Setup } from './types.js'
import { boardHash, zobristKeys } from './zobrist.js'

const neighborCache = new Map<BoardSize, number[][]>()
export function neighborsFor(size: BoardSize): readonly (readonly number[])[] {
  const cached = neighborCache.get(size)
  if (cached) return cached
  const neighbors = Array.from({ length: size * size }, (_, point) => {
    const list: number[] = []
    if (point >= size) list.push(point - size)
    if (point < size * (size - 1)) list.push(point + size)
    if (point % size) list.push(point - 1)
    if (point % size < size - 1) list.push(point + 1)
    return list
  })
  neighborCache.set(size, neighbors)
  return neighbors
}

export function groupAt(board: Uint8Array, point: number, neighbors: readonly (readonly number[])[]) {
  const stones = [point]
  const liberties: number[] = []
  const marked = new Uint8Array(board.length)
  const color = board[point]
  if (!color) return { stones: [], liberties }
  marked[point] = 1
  for (let i = 0; i < stones.length; i++) {
    for (const next of neighbors[stones[i]]) {
      if (marked[next]) continue
      if (board[next] === color) stones.push(next)
      else if (!board[next]) liberties.push(next)
      else continue
      marked[next] = 1
    }
  }
  return { stones, liberties }
}

export type Placement = { position: Position; move: Move; liberties: number }
export function tryPlacement(
  position: Position, size: BoardSize, point: number, seen: ReadonlySet<bigint>,
): Placement | MoveError {
  if (!Number.isInteger(point) || point < 0 || point >= position.board.length) return 'point'
  if (position.board[point]) return 'occupied'
  if (point === position.ko) return 'ko'
  const color = position.toPlay
  const enemy = other(color)
  const board = position.board.slice()
  const neighbors = neighborsFor(size)
  const keys = zobristKeys(size)
  let hash = position.hash ^ keys[2 * point + color - 1]
  board[point] = color
  const captures: number[] = []
  const checked = new Set<number>()
  for (const next of neighbors[point]) {
    if (board[next] !== enemy || checked.has(next)) continue
    const group = groupAt(board, next, neighbors)
    for (const stone of group.stones) checked.add(stone)
    if (group.liberties.length) continue
    for (const stone of group.stones) {
      board[stone] = 0
      hash ^= keys[2 * stone + enemy - 1]
      captures.push(stone)
    }
  }
  const own = groupAt(board, point, neighbors)
  if (!own.liberties.length) return 'suicide'
  if (seen.has(hash)) return 'superko'
  const prisoners: Position['prisoners'] = [...position.prisoners]
  prisoners[color] += captures.length
  const ko = captures.length === 1 && own.stones.length === 1 && own.liberties.length === 1 ? captures[0] : null
  return {
    position: { board, hash, ko, toPlay: enemy, prisoners, passes: 0 },
    move: { point, color, captures },
    liberties: own.liberties.length,
  }
}

export interface Game {
  config: GameConfig
  setup: Setup
  position: Position
  phase: Phase
  frames: Position[]
  steps: ReplayStep[]
  moves: Move[]
  seen: ReadonlySet<bigint>
  dead: ReadonlySet<number>
  neutral: ReadonlySet<number>
  outcome: Outcome | null
}

export function createGame(config: GameConfig, customSetup?: Setup): Game {
  if (!isGameConfig(config)) throw new Error('对局设置无效')
  const setup = customSetup ?? {
    black: handicapPoints(config.size, config.handicap), white: [],
    toPlay: config.handicap ? WHITE : BLACK,
  }
  const board = new Uint8Array(config.size ** 2)
  for (const [color, points] of [[BLACK, setup.black], [WHITE, setup.white]] as const) {
    for (const point of points) {
      if (!Number.isInteger(point) || point < 0 || point >= board.length || board[point]) {
        throw new Error('初始棋子位置无效')
      }
      board[point] = color
    }
  }
  if (setup.toPlay !== BLACK && setup.toPlay !== WHITE) throw new Error('初始执色无效')
  const hash = boardHash(board, config.size)
  const position: Position = { board, hash, toPlay: setup.toPlay, prisoners: [0, 0, 0], passes: 0, ko: null }
  return {
    config: { ...config }, setup: { black: [...setup.black], white: [...setup.white], toPlay: setup.toPlay },
    position, phase: 'play', frames: [position], steps: [], moves: [], seen: new Set([hash]),
    dead: new Set(), neutral: new Set(), outcome: null,
  }
}

export function play(game: Game, point: number | null, color = game.position.toPlay):
  { ok: true; game: Game; move: Move } | { ok: false; error: MoveError } {
  if (game.phase !== 'play') return { ok: false, error: 'phase' }
  if (color !== game.position.toPlay) return { ok: false, error: 'turn' }
  const result = point === null
    ? { position: { ...game.position, ko: null, toPlay: other(color), passes: game.position.passes + 1 },
        move: { point, color, captures: [] } }
    : tryPlacement(game.position, game.config.size, point, game.seen)
  if (typeof result === 'string') return { ok: false, error: result }
  const { position, move } = result
  return {
    ok: true, move,
    game: { ...game, position, phase: position.passes >= 2 ? 'scoring' : 'play',
      seen: point === null ? game.seen : new Set([...game.seen, position.hash]),
      moves: [...game.moves, move], steps: [...game.steps, { point, color }], frames: [...game.frames, position] },
  }
}

export function editPosition(game: Game, edit: PositionEdit): Game {
  const board = game.position.board.slice()
  const touched = new Set<number>()
  for (const [color, points] of [[0, edit.clear], [BLACK, edit.black], [WHITE, edit.white]] as const) {
    for (const point of points) {
      if (!Number.isInteger(point) || point < 0 || point >= board.length || touched.has(point)) {
        throw new Error('棋谱摆子位置无效')
      }
      touched.add(point)
      board[point] = color
    }
  }
  const position = { ...game.position, board, hash: boardHash(board, game.config.size),
    toPlay: edit.toPlay ?? game.position.toPlay, passes: 0, ko: null }
  return {
    ...resumePlay(game), position, frames: [...game.frames, position], steps: [...game.steps, { edit }],
    seen: new Set([position.hash]),
  }
}

export function positionAt(game: Game, index: number): Game {
  const end = Math.max(0, Math.min(game.steps.length, Math.trunc(index)))
  const frames = game.frames.slice(0, end + 1)
  const steps = game.steps.slice(0, end)
  const moves = game.moves.slice(0, steps.filter(step => 'point' in step).length)
  const lastEdit = steps.findLastIndex(step => 'edit' in step)
  const position = frames[end]
  return { ...game, position, frames, steps, moves, seen: new Set(frames.slice(lastEdit + 1).map(frame => frame.hash)),
    phase: position.passes >= 2 ? 'scoring' : 'play', dead: new Set(), neutral: new Set(), outcome: null }
}

export const undo = (game: Game, count = 1) => positionAt(game, game.steps.length - count)
export const startScoring = (game: Game): Game => game.phase === 'play' ? { ...game, phase: 'scoring' } : game
export const resumePlay = (game: Game): Game => ({
  ...game, phase: 'play', position: { ...game.position, passes: 0 }, outcome: null, dead: new Set(), neutral: new Set(),
})

export function toggleDead(game: Game, point: number): Game {
  if (game.phase !== 'scoring' || !Number.isInteger(point) || !game.position.board[point]) return game
  const group = groupAt(game.position.board, point, neighborsFor(game.config.size))
  const dead = new Set(game.dead)
  for (const stone of group.stones) {
    if (game.dead.has(point)) dead.delete(stone)
    else dead.add(stone)
  }
  return { ...game, dead, neutral: new Set() }
}

export function toggleNeutral(game: Game, point: number): Game {
  if (game.phase !== 'scoring' || !Number.isInteger(point) || point < 0 || point >= game.position.board.length
    || (game.position.board[point] && !game.dead.has(point))) return game
  const neighbors = neighborsFor(game.config.size)
  const neutral = new Set(game.neutral)
  const region = new Set([point])
  for (const at of region) {
    for (const next of neighbors[at]) {
      if (!game.position.board[next] || game.dead.has(next)) region.add(next)
    }
  }
  for (const at of region) {
    if (game.neutral.has(point)) neutral.delete(at)
    else neutral.add(at)
  }
  return { ...game, neutral }
}

export function finishScoring(game: Game): Game {
  if (game.phase !== 'scoring') return game
  const { winner, margin } = scoreBoard(game)
  return { ...game, phase: 'finished', outcome: { winner, margin, reason: 'score' } }
}

export function endGame(game: Game, loser: Color, reason: 'resign' | 'timeout'): Game {
  return game.phase === 'finished' ? game : { ...game, phase: 'finished', outcome: { winner: other(loser), reason } }
}

export function replay(config: GameConfig, setup: Setup, steps: ReplayStep[]): Game {
  let game = createGame(config, setup)
  for (const step of steps) {
    if ('edit' in step) {
      game = editPosition(game, step.edit)
      continue
    }
    if (game.phase === 'scoring') game = resumePlay(game)
    // SGF and wire replays can resume from explicit PL nodes and recorded turns.
    if (step.color && game.position.toPlay !== step.color) {
      game = { ...game, position: { ...game.position, toPlay: step.color } }
    }
    const result = play(game, step.point)
    if (!result.ok) throw new Error('棋谱第 ' + (game.moves.length + 1) + ' 手不合法（' + result.error + '）')
    game = result.game
  }
  return game
}
