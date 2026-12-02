import type { BoardSize } from './types.js'

const tables = new Map<BoardSize, bigint[]>()

// SplitMix64 produces the same key table on the server and in browsers.
export function zobristKeys(size: BoardSize): readonly bigint[] {
  const cached = tables.get(size)
  if (cached) return cached
  let state = 0x243f6a8885a308d3n ^ BigInt(size)
  const keys = Array.from({ length: size * size * 2 }, () => {
    state = BigInt.asUintN(64, state + 0x9e3779b97f4a7c15n)
    let z = state
    z = BigInt.asUintN(64, (z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n)
    z = BigInt.asUintN(64, (z ^ (z >> 27n)) * 0x94d049bb133111ebn)
    return z ^ (z >> 31n)
  })
  tables.set(size, keys)
  return keys
}

export function boardHash(board: Uint8Array, size: BoardSize): bigint {
  const keys = zobristKeys(size)
  let hash = 0n
  for (let i = 0; i < board.length; i++) {
    if (board[i]) hash ^= keys[2 * i + board[i] - 1]
  }
  return hash
}
