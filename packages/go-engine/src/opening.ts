import type { BoardSize } from './types.js'

export function handicapPoints(size: BoardSize, handicap: number): number[] {
  if (handicap === 0) return []
  if (!Number.isInteger(handicap) || handicap < 2 || handicap > 9) throw new Error('让子须为 0 或 2–9 子')
  const near = size === 9 ? 2 : 3
  const far = size - 1 - near
  const mid = (size - 1) / 2
  const points = [near * size + far, far * size + near, far * size + far, near * size + near]
  if (handicap <= 4) return points.slice(0, handicap)
  if (handicap >= 6) points.push(mid * size + near, mid * size + far)
  if (handicap >= 8) points.push(near * size + mid, far * size + mid)
  if (handicap % 2 === 1) points.push(mid * size + mid)
  return points
}

export function starPoints(size: BoardSize): number[] {
  return handicapPoints(size, size === 19 ? 9 : 5)
}

export function openingPoints(size: BoardSize): number[] {
  const near = size === 9 ? 2 : 3
  const far = size - 1 - near
  const points = handicapPoints(size, size === 9 ? 5 : 9)
  for (const r of [near, far]) for (const c of [near, far]) {
    const dr = r === near ? -1 : 1
    const dc = c === near ? -1 : 1
    points.push((r + dr) * size + c, r * size + c + dc)
  }
  return points
}

const COORDINATES = 'ABCDEFGHJKLMNOPQRST'
export const columnName = (column: number) => COORDINATES[column]
export const pointName = (point: number | null, size: BoardSize) =>
  point === null ? '虚手' : columnName(point % size) + (size - Math.floor(point / size))
