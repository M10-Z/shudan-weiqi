import { expect, it } from 'vitest'
import { BLACK, createGame, DEFAULT_CONFIG, play } from '@shudan/go-engine'
import { pickMove, SEARCH_BUDGET } from '../src/ai/search'
import type { Difficulty } from '../src/ai/search'
import type { BoardSize } from '@shudan/go-engine'

it.each(['easy', 'medium', 'hard'] as Difficulty[])('%s 优先提掉两块打吃棋', difficulty => {
  const game = createGame({ ...DEFAULT_CONFIG, size: 9 }, { black: [2, 10, 18], white: [1, 9], toPlay: BLACK })
  expect(pickMove({ ...game, difficulty }, () => 0.4)).toBe(0)
})

it('终局没有可取的落子时虚手', () => {
  const game = createGame({ ...DEFAULT_CONFIG, size: 9 }, {
    black: Array.from({ length: 80 }, (_, index) => index).filter(index => index !== 70),
    white: [], toPlay: BLACK,
  })
  expect(pickMove({ ...game, difficulty: 'hard' }, () => 0.4)).toBeNull()
})

it.each([9, 13, 19] as BoardSize[])('%i 路 UCT 搜索在预算附近返回合法着法', size => {
  const game = createGame({ ...DEFAULT_CONFIG, size })
  let seed = 74
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  const start = performance.now()
  const point = pickMove({ ...game, difficulty: 'hard' }, random)
  const elapsed = performance.now() - start
  expect(point).not.toBeNull()
  expect(play(game, point).ok).toBe(true)
  expect(elapsed).toBeLessThan(SEARCH_BUDGET[size] + 250)
})
