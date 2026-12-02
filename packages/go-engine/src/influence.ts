import { neighborsFor } from './board.js'
import { BLACK } from './types.js'
import type { GameConfig, Position } from './types.js'

export interface Influence { values: Float32Array; lead: number }

export function estimateInfluence(position: Position, config: GameConfig, iterations = 12): Influence {
  const { board, prisoners } = position
  const neighbors = neighborsFor(config.size)
  let values = new Float32Array(board.length)
  let buffer = new Float32Array(board.length)
  for (let pass = 0; pass < iterations; pass++) {
    for (let point = 0; point < board.length; point++) {
      if (board[point]) {
        buffer[point] = board[point] === BLACK ? 1 : -1
        continue
      }
      let sum = 0
      for (const next of neighbors[point]) sum += values[next]
      buffer[point] = 0.87 * sum / neighbors[point].length
    }
    const previous = values
    values = buffer
    buffer = previous
  }
  let lead = -config.komi
  if (config.rules === 'japanese') lead += prisoners[1] - prisoners[2]
  for (let point = 0; point < values.length; point++) {
    if (board[point] && config.rules === 'japanese') continue
    lead += Math.max(-1, Math.min(1, 1.35 * values[point]))
  }
  return { values, lead }
}
