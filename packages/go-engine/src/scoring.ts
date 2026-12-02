import { neighborsFor } from './board.js'
import { BLACK, WHITE } from './types.js'
import type { Game } from './board.js'
import type { Score } from './types.js'

export function scoreBoard(game: Game): Score {
  const board = game.position.board.slice()
  const prisoners = [...game.position.prisoners]
  const stones = [0, 0, 0]
  const territory = [0, 0, 0]
  const neighbors = neighborsFor(game.config.size)
  for (const point of game.dead) {
    if (board[point] === BLACK) prisoners[WHITE]++
    if (board[point] === WHITE) prisoners[BLACK]++
    board[point] = 0
  }
  const visited = new Uint8Array(board.length)
  for (let point = 0; point < board.length; point++) {
    if (board[point]) {
      stones[board[point]]++
      continue
    }
    if (visited[point]) continue
    const region = [point]
    visited[point] = 1
    let border = 0
    let excluded = false
    for (let i = 0; i < region.length; i++) {
      if (game.neutral.has(region[i])) excluded = true
      for (const next of neighbors[region[i]]) {
        if (board[next]) border |= board[next]
        else if (!visited[next]) {
          visited[next] = 1
          region.push(next)
        }
      }
    }
    territory[!excluded && (border === BLACK || border === WHITE) ? border : 0] += region.length
  }
  const area = game.config.rules === 'chinese'
  const black = territory[BLACK] + (area ? stones[BLACK] : prisoners[BLACK])
  const white = territory[WHITE] + (area ? stones[WHITE] : prisoners[WHITE]) + game.config.komi
  return {
    black, white, blackStones: stones[BLACK], whiteStones: stones[WHITE],
    blackTerritory: territory[BLACK], whiteTerritory: territory[WHITE],
    blackPrisoners: prisoners[BLACK], whitePrisoners: prisoners[WHITE], neutral: territory[0],
    komi: game.config.komi, margin: Math.abs(black - white),
    winner: black === white ? null : black > white ? BLACK : WHITE,
  }
}
