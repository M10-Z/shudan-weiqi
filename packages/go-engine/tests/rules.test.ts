import { describe, expect, it } from 'vitest'
import {
  BLACK, WHITE, boardHash, createGame, endGame, estimateInfluence, finishScoring, groupAt,
  handicapPoints, neighborsFor, play, resumePlay, scoreBoard, startScoring, toggleDead, toggleNeutral, undo,
} from '../src/index.js'
import type { BoardSize, Game, Rules } from '../src/index.js'

const config = { size: 9 as const, rules: 'chinese' as Rules, komi: 7.5, handicap: 0 }
const setup = (black: number[], white: number[], rules: Rules = 'chinese') =>
  createGame({ ...config, rules }, { black, white, toPlay: BLACK })
function move(game: Game, point: number | null) {
  const played = play(game, point)
  if (!played.ok) throw Error(played.error)
  return played.game
}

describe('落子与禁手', () => {
  it.each([9, 13, 19] as BoardSize[])('在 %i 路建盘、行棋和计算边角气', size => {
    const base = createGame({ ...config, size })
    const game = move(base, 0)
    expect(game.position.board).toBeInstanceOf(Uint8Array)
    expect(game.position.board.length).toBe(size ** 2)
    expect(groupAt(game.position.board, 0, neighborsFor(size)).liberties).toEqual([size, 1])
    expect(game.position.hash).toBe(boardHash(game.position.board, size))
    expect(play(game, 0)).toEqual({ ok: false, error: 'occupied' })
    expect(play(game, 1, BLACK)).toEqual({ ok: false, error: 'turn' })
    expect(play(game, size ** 2)).toEqual({ ok: false, error: 'point' })
    expect(base.position.board[0]).toBe(0)
  })
  it('提掉角部与边路相连整块棋', () => {
    const game = move(setup([2, 10], [0, 1]), 9)
    expect(game.moves[0].captures.toSorted()).toEqual([0, 1])
    expect(game.position.prisoners[BLACK]).toBe(2)
  })
  it('能同时提两块；先提子再判断自杀', () => {
    const game = move(setup([2, 10, 18], [1, 9]), 0)
    expect(game.moves[0].captures.toSorted((a, b) => a - b)).toEqual([1, 9])
    expect(game.position.board[0]).toBe(BLACK)
    expect(game.position.hash).toBe(boardHash(game.position.board, 9))
    expect(play(setup([], [1, 9]), 0)).toEqual({ ok: false, error: 'suicide' })
  })
  it('区分立即回提和非连续的全局同形', () => {
    const start = setup([1, 9, 19], [2, 10, 12, 20])
    const capture = move(start, 11)
    expect(capture.position.ko).toBe(10)
    expect(play(capture, 10)).toEqual({ ok: false, error: 'ko' })
    const away = move(move(capture, 80), 79)
    expect(play(away, 10).ok).toBe(true)
    const doublePass = move(move(capture, null), null)
    expect(doublePass.phase).toBe('scoring')
    expect(play(resumePlay(doublePass), 10)).toEqual({ ok: false, error: 'superko' })
    expect(undo(capture).seen).toEqual(start.seen)
    expect(undo(capture).position).toEqual(start.position)
  })
  it.each([9, 13, 19] as BoardSize[])('在 %i 路上摆齐 2–9 颗标准让子并白先', size => {
    for (let amount = 2; amount <= 9; amount++) {
      const positions = handicapPoints(size, amount)
      expect(new Set(positions).size).toBe(amount)
      const game = createGame({ ...config, size, handicap: amount })
      expect(game.setup.black).toEqual(positions)
      expect(game.position.toPlay).toBe(WHITE)
      expect(undo(move(game, 0)).position).toEqual(game.position)
    }
  })
  it('悔棋恢复提子、虚手、轮次与哈希，分支不继承未来同形', () => {
    const start = setup([2, 10, 18], [1, 9])
    const advanced = move(move(start, 0), null)
    const back = undo(advanced, 2)
    expect(back.position).toEqual(start.position)
    expect(back.moves).toEqual([])
    expect(back.seen).toEqual(start.seen)
    expect(play(back, 0).ok).toBe(true)
  })
})

describe('点目与形势', () => {
  const column = (col: number) => Array.from({ length: 9 }, (_, row) => row * 9 + col)
  it.each([['chinese', 27, 34.5], ['japanese', 20, 25.5]] as const)(
    '%s 规则区分活子、领地、死子、提子和贴目', (rules, black, white) => {
      let game = startScoring(setup(column(2), [...column(6), 0, 9], rules))
      game = toggleDead(game, 0)
      expect([...game.dead].toSorted((a, b) => a - b)).toEqual([0, 9])
      expect(scoreBoard(game)).toMatchObject({ black, white, blackPrisoners: 2, neutral: 27, winner: WHITE })
      expect(finishScoring(game).outcome).toMatchObject({ winner: WHITE, margin: white - black })
      expect(toggleDead(game, 9).dead.size).toBe(0)
    })
  it('数目计入已提棋子并支持共活空中立、和棋、恢复行棋', () => {
    const base = move(setup([2, 10, 18], [1, 9], 'japanese'), 0)
    const scoring = startScoring(base)
    expect(scoreBoard(scoring).blackPrisoners).toBe(2)
    const empty = createGame({ ...config, komi: 0 })
    const game = toggleNeutral(startScoring(empty), 1)
    expect(game.neutral.size).toBe(81)
    expect(finishScoring(game).outcome?.winner).toBeNull()
    expect(resumePlay(game).phase).toBe('play')
    expect(endGame(base, WHITE, 'resign').outcome).toEqual({ winner: BLACK, reason: 'resign' })
  })
  it('估算占据与相邻地区，保持空局贴目基线', () => {
    expect(estimateInfluence(createGame(config).position, config).lead).toBe(-7.5)
    const game = setup([0], [80])
    const influence = estimateInfluence(game.position, config)
    expect(influence.values[1]).toBeGreaterThan(0)
    expect(influence.values[79]).toBeLessThan(0)
    expect(influence.lead).toBeCloseTo(-7.5)
  })
})
