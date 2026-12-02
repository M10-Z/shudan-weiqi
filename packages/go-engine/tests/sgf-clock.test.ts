import { expect, it } from 'vitest'
import {
  BLACK, WHITE, advanceClocks, createGame, exportSgf, importSgf, newClocks, play, startScoring, toggleDead, finishScoring,
} from '../src/index.js'

it('FF[4] 往返保留让子、行棋、点目、贴目与转义文本', () => {
  let game = createGame({ size: 13, rules: 'japanese', komi: 0.5, handicap: 3 })
  for (const point of [0, 14, null, null]) {
    const result = play(game, point)
    if (!result.ok) throw new Error(result.error)
    game = result.game
  }
  game = finishScoring(toggleDead(startScoring(game), 0))
  const metadata = { blackName: '黑]\\棋手', whiteName: '白', date: '2026-12-01' }
  const comments = { 0: '初始', 1: '第一手 ] \\' }
  const sgf = exportSgf(game, metadata, comments)
  expect(sgf).toContain('FF[4]')
  const [line] = importSgf(sgf)
  expect(line.game).toEqual(game)
  expect(line.metadata).toEqual(metadata)
  expect(line.comments).toEqual(comments)
})

it('读取棋谱集合、变化、压缩摆子、清除、PL、旧式虚手与多行注释', () => {
  const lines = importSgf('(;FF[4]SZ[9]AB[cc:dc]PL[W]C[首行\\\n续行];W[aa](;B[tt];AE[cc]PL[W];W[cc])(;B[bb]))(;SZ[13];B[dd])')
  expect(lines).toHaveLength(3)
  expect(lines[0].comments[0]).toBe('首行续行')
  expect(lines[0].game.setup).toEqual({ black: [20, 21], white: [], toPlay: WHITE })
  expect(lines[0].game.position.board[20]).toBe(WHITE)
  expect(lines[0].game.moves[1].point).toBeNull()
  expect(lines[1].game.moves[1].color).toBe(BLACK)
  expect(lines[2].game.config.size).toBe(13)
  expect(importSgf(exportSgf(lines[0].game))[0].game).toEqual(lines[0].game)
})

it('明确拒绝损坏、棋种不符、超出棋盘和非法落子的 SGF', () => {
  for (const text of ['(;SZ[9];B[aa', '(;GM[2])', '(;SZ[9];B[jj])', '(;SZ[9];B[aa];W[aa])']) {
    expect(() => importSgf(text)).toThrow()
  }
})

it('计时先消耗主时间，再逐段消耗读秒；完成一手刷新尚存读秒', () => {
  const control = { mainMs: 1000, periods: 3, periodMs: 250 }
  const clocks = newClocks(control)
  expect(advanceClocks(clocks, BLACK, 1050, control).black).toEqual({ mainMs: 0, periods: 3, remainingMs: 200 })
  expect(advanceClocks(clocks, BLACK, 1250, control, true).black).toEqual({ mainMs: 0, periods: 2, remainingMs: 250 })
  expect(advanceClocks(clocks, BLACK, 1750, control).black).toEqual({ mainMs: 0, periods: 0, remainingMs: 0 })
  expect(advanceClocks(clocks, BLACK, 1250, control).white).toEqual(clocks.white)
})
