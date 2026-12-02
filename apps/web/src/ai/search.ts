import {
  BLACK, estimateInfluence, groupAt, neighborsFor, openingPoints, other, tryPlacement,
} from '@shudan/go-engine'
import type { BoardSize, Color, GameConfig, Placement, Position } from '@shudan/go-engine'

export type Difficulty = 'easy' | 'medium' | 'hard'
export const DIFFICULTY = { easy: '入门', medium: '进阶', hard: '高手' } as const
export const SEARCH_BUDGET = { 9: 1000, 13: 1400, 19: 2000 } as const
export interface SearchInput { config: GameConfig; position: Position; seen: ReadonlySet<bigint>; difficulty: Difficulty }
type Candidate = Placement & { point: number; weight: number }
type NeighborTable = ReturnType<typeof neighborsFor>

function diagonals(point: number, size: BoardSize) {
  const row = Math.floor(point / size)
  const col = point % size
  const result: number[] = []
  for (const y of [-1, 1]) for (const x of [-1, 1]) {
    if (row + y >= 0 && row + y < size && col + x >= 0 && col + x < size) {
      result.push(point + y * size + x)
    }
  }
  return result
}
function trueEye(position: Position, point: number, size: BoardSize, neighbors: NeighborTable) {
  if (!neighbors[point].every(next => position.board[next] === position.toPlay)) return false
  const diagonal = diagonals(point, size)
  const unfriendly = diagonal.filter(next => position.board[next] !== position.toPlay).length
  return unfriendly <= (diagonal.length === 4 ? 1 : 0)
}

function tacticalMap(position: Position, neighbors: NeighborTable) {
  const targets = new Map<number, number>()
  const groups = new Map<number, number>()
  const enemy = other(position.toPlay)
  for (let point = 0; point < position.board.length; point++) {
    const color = position.board[point]
    if (!color || groups.has(point)) continue
    const { stones, liberties } = groupAt(position.board, point, neighbors)
    for (const stone of stones) groups.set(stone, point)
    if (liberties.length < 1 || liberties.length > 2) continue
    const weight = liberties.length === 1
      ? (color === enemy ? 10 : 7) + stones.length * 2.7
      : color === enemy ? 1.8 + Math.min(3, stones.length) : 0.4
    for (const liberty of liberties) targets.set(liberty, weight + (targets.get(liberty) ?? 0))
  }
  return { targets, groups }
}

function rank(input: SearchInput, random: () => number, local = false, deadline = Infinity) {
  const { position, config, seen, difficulty } = input
  const { board, toPlay } = position
  const { size } = config
  const neighbors = neighborsFor(size)
  const { targets, groups } = tacticalMap(position, neighbors)
  const opening = openingPoints(size)
  const count = board.reduce((sum, stone) => sum + Number(Boolean(stone)), 0)
  const values = count > size ? estimateInfluence(position, config, 6).values : null
  const results: Candidate[] = []
  for (let point = 0; point < board.length; point++) {
    if ((point & 31) === 0 && performance.now() >= deadline) break
    if (board[point] || trueEye(position, point, size, neighbors)) continue
    const row = Math.floor(point / size)
    const col = point % size
    const line = Math.min(row, col, size - 1 - row, size - 1 - col)
    const nearby = neighbors[point]
    const close = nearby.some(next => board[next])
    const withinTwo = nearby.some(next => neighbors[next].some(near => board[near]))
    const book = opening.indexOf(point)
    if (local && !targets.has(point) && !close && !withinTwo && book < 0) continue
    const result = tryPlacement(position, size, point, seen)
    if (typeof result === 'string') continue
    const ours = new Set(nearby.filter(next => board[next] === toPlay).map(next => groups.get(next)))
    const theirs = new Set(nearby.filter(next => board[next] === other(toPlay)).map(next => groups.get(next)))
    let weight = (targets.get(point) ?? 0) + result.move.captures.length * 2.5
    weight += Math.min(4, result.liberties) * 0.44 - (result.liberties === 1 ? 7.5 : 0)
    weight += line === 2 || line === 3 ? 0.9 : line === 0 ? -0.7 : 0
    if (count < size && book >= 0) {
      const open = !close && !withinTwo
      weight += (open ? 3.5 : 0.45) + (book < 4 ? 1.3 : 0)
    }
    if (count < size / 2 && !withinTwo && book < 0) weight -= 0.7
    if (values) {
      const influence = values[point] * (toPlay === BLACK ? 1 : -1)
      weight -= Math.max(0, influence) * 5
      weight += Math.max(0, 0.7 - Math.abs(influence)) * 1.2
      if (Math.abs(influence) < 0.22 && close) weight += 0.7
    }
    if (difficulty !== 'easy') {
      weight += Math.max(0, ours.size - 1) * 2.2 + Math.max(0, theirs.size - 1) * 2
      const diagonal = diagonals(point, size)
      if (theirs.size && diagonal.some(next => board[next] === other(toPlay)) && ours.size) weight += 0.9
      if (ours.size && nearby.filter(next => board[next] === toPlay).length >= 2 && result.liberties >= 3) weight += 0.5
    }
    weight += random() * (difficulty === 'easy' ? 2.2 : 0.35)
    results.push({ ...result, point, weight })
  }
  return results.sort((a, b) => b.weight - a.weight)
}

function ladderCaptured(
  position: Position, point: number, size: BoardSize, seen: ReadonlySet<bigint>, depth: number,
): boolean {
  const color = position.board[point] as Color
  if (!color) return true
  if (!depth) return false
  const neighbors = neighborsFor(size)
  const group = groupAt(position.board, point, neighbors)
  if (group.liberties.length >= 3) return false
  const defender = position.toPlay === color
  const moves = new Set(group.liberties)
  if (defender) {
    for (const stone of group.stones) for (const next of neighbors[stone]) {
      if (position.board[next] !== other(color)) continue
      const adjacent = groupAt(position.board, next, neighbors).liberties
      if (adjacent.length === 1) moves.add(adjacent[0])
    }
  }
  for (const liberty of moves) {
    const result = tryPlacement(position, size, liberty, seen)
    if (typeof result === 'string') continue
    const captured = ladderCaptured(result.position, point, size, new Set([...seen, result.position.hash]), depth - 1)
    if (captured !== defender) return captured
  }
  return defender
}

function tacticalChoice(input: SearchInput, choices: Candidate[], random: () => number, deadline: number) {
  let best = choices[0]
  let bestWeight = -Infinity
  for (const candidate of choices.slice(0, 12)) {
    if (performance.now() >= deadline) break
    const nextSeen = new Set([...input.seen, candidate.position.hash])
    const counter = rank({ ...input, position: candidate.position, seen: nextSeen }, random, true, deadline)[0]
    let weight = candidate.weight - Math.min(11, counter?.weight ?? 0) * 0.36
    if (counter?.move.captures.includes(candidate.point)) weight -= 5
    if (candidate.liberties <= 2 && ladderCaptured(candidate.position, candidate.point, input.config.size, nextSeen, 7)) {
      weight -= 6
    }
    if (weight > bestWeight) {
      bestWeight = weight
      best = candidate
    }
  }
  return best.point
}

interface Node {
  position: Position
  point: number | null
  prior: number
  remaining: Candidate[] | null
  children: Node[]
  visits: number
  wins: number
}
function node(position: Position, point: number | null, prior = 0): Node {
  return { position, point, prior, remaining: null, children: [], visits: 0, wins: 0 }
}

function rollout(input: SearchInput, initial: Position, seen: Set<bigint>, seed: number | null,
  random: () => number, deadline: number) {
  let position = initial
  let last = seed
  const size = input.config.size
  const neighbors = neighborsFor(size)
  for (let ply = 0; ply < (size === 9 ? 23 : 30) && performance.now() < deadline; ply++) {
    const choices = new Set<number>()
    if (last !== null) {
      for (const next of neighbors[last]) {
        if (!position.board[next]) choices.add(next)
        for (const near of neighbors[next]) {
          if (!position.board[near]) choices.add(near)
        }
      }
      if (position.board[last]) {
        for (const liberty of groupAt(position.board, last, neighbors).liberties.slice(0, 3)) choices.add(liberty)
      }
    }
    for (let i = 0; i < 10; i++) choices.add(Math.floor(random() * position.board.length))
    let move: Placement | null = null
    let best = -Infinity
    for (const point of choices) {
      if (position.board[point] || trueEye(position, point, size, neighbors)) continue
      const placement = tryPlacement(position, size, point, seen)
      if (typeof placement === 'string') continue
      const weight = placement.move.captures.length * 3 + Math.min(3, placement.liberties) * 0.5
        - (placement.liberties === 1 ? 3 : 0) + random() * 2
      if (weight > best) { best = weight; move = placement }
    }
    if (!move || best < 0) break
    position = move.position
    last = move.move.point
    seen.add(position.hash)
  }
  const { lead } = estimateInfluence(position, input.config, 8)
  return 0.5 + 0.5 * Math.tanh(lead / (size * 0.85))
}

function monteCarlo(input: SearchInput, choices: Candidate[], random: () => number, deadline: number) {
  const root = node(input.position, null)
  root.remaining = choices.slice(0, input.config.size === 9 ? 13 : 16)
  while (performance.now() < deadline) {
    const seen = new Set(input.seen)
    const path = [root]
    let cursor = root
    for (let depth = 0; depth < 9 && performance.now() < deadline; depth++) {
      cursor.remaining ??= rank({ ...input, position: cursor.position, seen }, random, true, deadline).slice(0, 7)
      const expansion = cursor.remaining.shift()
      if (expansion) {
        cursor = node(expansion.position, expansion.point, expansion.weight)
        path.at(-1)!.children.push(cursor)
        path.push(cursor)
        seen.add(cursor.position.hash)
        break
      }
      if (!cursor.children.length) break
      const blackTurn = cursor.position.toPlay === BLACK
      const value = (child: Node) => {
        const blackChance = child.wins / child.visits
        return (blackTurn ? blackChance : 1 - blackChance)
          + 1.35 * Math.sqrt(Math.log(cursor.visits + 1) / child.visits)
          + 0.08 * Math.tanh(child.prior / 9) / (1 + child.visits)
      }
      cursor = cursor.children.reduce((best, child) => value(child) > value(best) ? child : best)
      path.push(cursor)
      seen.add(cursor.position.hash)
    }
    const blackChance = rollout(input, cursor.position, seen, cursor.point, random, deadline)
    for (const visited of path) { visited.visits++; visited.wins += blackChance }
  }
  const best = root.children.toSorted((a, b) => b.visits - a.visits || b.prior - a.prior)[0]
  return best?.point ?? choices[0].point
}

export function pickMove(input: SearchInput, random = Math.random): number | null {
  const { difficulty, config, position } = input
  const deadline = performance.now() + (difficulty === 'hard' ? SEARCH_BUDGET[config.size] - 12
    : difficulty === 'medium' ? 440 : 190)
  const choices = rank(input, random, difficulty === 'hard', deadline)
  if (!choices.length) return null
  const fullness = position.board.reduce((sum, stone) => sum + Number(Boolean(stone)), 0) / position.board.length
  if (choices[0].weight < 1.35 && (fullness > 0.42 || position.passes > 0)) return null
  if (difficulty === 'easy') return choices[0].point
  if (difficulty === 'medium') return tacticalChoice(input, choices, random, deadline)
  if (choices[0].weight > 22 && choices[0].weight - (choices[1]?.weight ?? 0) > 10) return choices[0].point
  return monteCarlo(input, choices, random, deadline)
}
