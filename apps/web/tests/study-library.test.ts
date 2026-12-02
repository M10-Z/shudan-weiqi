import { describe, expect, test } from 'vitest'
import { createGame, groupAt, importSgf, neighborsFor, play, scoreBoard } from '@shudan/go-engine'
import type { Game, Setup } from '@shudan/go-engine'
import type { BoardMark } from '../src/components/GoBoard'
import { ACADEMY_CURRICULUM, ACADEMY_STAGES, academyFrameGame } from '../src/data/academyCurriculum'
import { GLOSSARY, GLOSSARY_CATEGORIES } from '../src/data/glossary'
import { KIFU_LIBRARY } from '../src/data/kifuLibrary'
import { LESSONS, STUDY_CONFIG, point } from '../src/data/lessons'
import type { LessonStep } from '../src/data/lessons'
import { PUZZLE_LEVELS, TSUMEGO } from '../src/data/tsumego'
import type { PuzzleNode } from '../src/data/tsumego'

const CHINESE = /\p{Script=Han}/u

function checkSetup(game: Game) {
  const { size } = game.config
  const board = game.frames[0].board
  const neighbors = neighborsFor(size)
  for (const stone of [...game.setup.black, ...game.setup.white]) {
    expect(groupAt(board, stone, neighbors).liberties, '初始棋块必须有气').not.toHaveLength(0)
  }
}

function initial(setup: Setup) {
  const game = createGame(STUDY_CONFIG, setup)
  checkSetup(game)
  return game
}

function advance(game: Game, point: number | null, color = game.position.toPlay) {
  const result = play(game, point, color)
  if (!result.ok) throw new Error(`第 ${game.moves.length + 1} 手（${point}）不合法：${result.error}`)
  return result.game
}

function checkMarks(marks: BoardMark[], size: number) {
  for (const mark of marks) {
    expect(Number.isInteger(mark.point)).toBe(true)
    expect(mark.point).toBeGreaterThanOrEqual(0)
    expect(mark.point).toBeLessThan(size ** 2)
  }
}

function checkPractice(step: LessonStep) {
  const game = (step.prelude ?? []).reduce((game, point) => advance(game, point), initial(step.setup))
  expect(step.expectedPoints).toContain(step.hintPoint)
  expect(new Set(step.expectedPoints).size).toBe(step.expectedPoints.length)
  checkMarks(step.marks ?? [], game.config.size)
  if (step.illegal) expect(play(game, step.illegal.point)).toEqual({ ok: false, error: step.illegal.error })
  return step.expectedPoints.map(answer => (step.reply ?? [])
    .reduce((game, point) => advance(game, point), advance(game, answer)))
}

const kifuLines = new Map(KIFU_LIBRARY.map(entry => [entry.id, importSgf(entry.sgf)] as const))

describe('内置棋谱', () => {
  test('收录十四份，含六份名局布局、五份定式、三份实战', () => {
    expect(KIFU_LIBRARY).toHaveLength(14)
    expect(kifuLines.size).toBe(14)
    expect(KIFU_LIBRARY.filter(entry => entry.category === 'classic')).toHaveLength(6)
    expect(KIFU_LIBRARY.filter(entry => entry.category === 'joseki')).toHaveLength(5)
    expect(KIFU_LIBRARY.filter(entry => entry.category === 'game').map(entry => entry.size).sort((a, b) => a - b)).toEqual([9, 9, 13])
    for (const id of ['ear-reddening-opening', 'sanrensei-opening', 'joseki-star-double-approach',
      'joseki-komoku-enclosure', 'thirteen-middle-game', 'endgame-yose-drill']) {
      expect(kifuLines.get(id)?.length, id).toBeGreaterThanOrEqual(2)
    }
  })

  test.each(KIFU_LIBRARY)('$title 的每条分支都能合法打谱', entry => {
    const lines = kifuLines.get(entry.id)!
    expect(entry.summary).toMatch(CHINESE)
    if (entry.source) expect(entry.source).toMatch(/^https:\/\//)
    expect(lines.length).toBeGreaterThanOrEqual(entry.category === 'joseki' ? 3 : entry.category === 'classic' ? 2 : 1)
    expect(new Set(lines.map(({ game }) => game.moves.map(move => move.point).join(','))).size).toBe(lines.length)
    for (const { game, comments } of lines) {
      expect(game.config.size).toBe(entry.size)
      expect(game.moves.length).toBeGreaterThan(0)
      expect(game.steps).toHaveLength(game.moves.length)
      expect(game.frames).toHaveLength(game.moves.length + 1)
      const start = createGame(game.config, game.setup)
      checkSetup(start)
      const replayed = game.moves.reduce((position, move) => advance(position, move.point, move.color), start)
      expect(replayed.position.board).toEqual(game.position.board)
      expect(comments[0]).toMatch(CHINESE)
      expect(Object.entries(comments).filter(([index, comment]) => Number(index) > 0 && CHINESE.test(comment)).length)
        .toBeGreaterThanOrEqual(2)
      if (entry.category === 'game') {
        expect(replayed.phase).toBe('scoring')
        const { winner, margin } = scoreBoard(game)
        expect(game.outcome).toEqual({ reason: 'score', winner, margin })
      }
    }
  })
})

describe('互动教学', () => {
  test('收录六节', () => expect(LESSONS).toHaveLength(6))
  test.each(LESSONS)('$title 的提示、正解与应手全部合法', lesson => {
    expect(lesson.steps.length).toBeGreaterThanOrEqual(2)
    expect(lesson.steps.length).toBeLessThanOrEqual(3)
    for (const step of lesson.steps) {
      for (const solved of checkPractice(step)) {
        if (lesson.id === 'liberties') expect(solved.moves.at(-1)?.captures.length).toBeGreaterThan(0)
      }
    }
  })
})

describe('手谈学堂', () => {
  test('五阶各四讲，共二十讲且讲次唯一、顺序连续', () => {
    expect(ACADEMY_STAGES).toHaveLength(5)
    expect(ACADEMY_CURRICULUM).toHaveLength(20)
    expect(new Set(ACADEMY_CURRICULUM.map(lecture => lecture.id)).size).toBe(20)
    expect(ACADEMY_CURRICULUM.map(lecture => lecture.stage))
      .toEqual(ACADEMY_STAGES.flatMap((_, stage) => [stage, stage, stage, stage]))
  })

  test.each(ACADEMY_CURRICULUM)('$title 的研习链接、演示、标注与实操合法', lecture => {
    const library = lecture.link.kind === 'kifu' ? KIFU_LIBRARY : TSUMEGO
    expect(library.filter(item => item.id === lecture.link.id), lecture.link.id).toHaveLength(1)
    expect(lecture.linkLabel).toMatch(CHINESE)
    expect(lecture.goal).toMatch(CHINESE)
    expect(lecture.mnemonic).toMatch(CHINESE)
    expect(lecture.mistake).toMatch(CHINESE)
    expect(lecture.frames.length).toBeGreaterThanOrEqual(2)
    expect(lecture.frames.length).toBeLessThanOrEqual(4)
    expect(lecture.sections.length).toBeGreaterThanOrEqual(2)
    expect(lecture.practice.length).toBeGreaterThan(0)
    for (const section of lecture.sections) {
      expect(section.title).toMatch(CHINESE)
      expect(section.paragraphs.length).toBeGreaterThan(0)
      for (const paragraph of section.paragraphs) expect(paragraph).toMatch(CHINESE)
    }
    for (const frame of lecture.frames) {
      const position = frame.position
      if ('kifu' in position) {
        const line = kifuLines.get(position.kifu)?.[position.variant]
        expect(line, `${position.kifu} 分支 ${position.variant}`).toBeDefined()
        expect(Number.isInteger(position.cursor)).toBe(true)
        expect(position.cursor).toBeGreaterThanOrEqual(0)
        expect(position.cursor).toBeLessThanOrEqual(line!.game.steps.length)
      }
      const game = academyFrameGame(frame)
      expect(game.steps.length, frame.title).toBe('kifu' in position ? position.cursor : position.moves.length)
      expect(frame.explanation).toMatch(CHINESE)
      expect(frame.marks.length, frame.title).toBeGreaterThan(0)
      checkMarks(frame.marks, game.config.size)
      checkSetup(game)
    }
    for (const step of lecture.practice) checkPractice(step)
  })
})

describe('死活与手筋', () => {
  test('收录二十八道分级题，按三个难度分布', () => {
    expect(TSUMEGO).toHaveLength(28)
    expect(new Set(TSUMEGO.map(entry => entry.id)).size).toBe(28)
    expect(Object.keys(PUZZLE_LEVELS).map(level => TSUMEGO.filter(entry => entry.level === level).length))
      .toEqual([9, 10, 9])
  })

  function walk(game: Game, tree: PuzzleNode[]): Game[] {
    expect(tree.length).toBeGreaterThan(0)
    expect(new Set(tree.map(node => node.point)).size).toBe(tree.length)
    return tree.flatMap(node => {
      const correct = advance(game, node.point)
      expect(new Set(node.replies.map(reply => reply.point)).size).toBe(node.replies.length)
      if (!node.replies.length) return [correct]
      return node.replies.flatMap(reply => {
        const answered = advance(correct, reply.point)
        return reply.next.length ? walk(answered, reply.next) : [answered]
      })
    })
  }

  test.each(TSUMEGO)('$title 的提示与所有应手合法', puzzle => {
    const game = initial(puzzle.setup)
    for (const text of [puzzle.prompt, puzzle.hint, puzzle.wrong, puzzle.solution]) expect(text).toMatch(CHINESE)
    checkMarks(puzzle.marks ?? [], game.config.size)
    expect(puzzle.tree.some(node => node.point === puzzle.hintPoint)).toBe(true)
    expect(play(game, puzzle.hintPoint).ok).toBe(true)
    const solutions = walk(game, puzzle.tree)
    if (puzzle.id === 'three-in-a-row') {
      expect(solutions).toHaveLength(2)
      for (const solution of solutions) expect(solution.moves.at(-1)?.captures).toHaveLength(6)
    }
    if (puzzle.id === 'blocked-connection') {
      const threatened = advance(game, point('bb'))
      expect(play(threatened, point('cc'))).toEqual({ ok: false, error: 'suicide' })
      for (const solution of solutions) expect(solution.moves.at(-1)?.captures).toHaveLength(5)
    }
    if (puzzle.id === 'golden-rooster') {
      const threatened = advance(game, point('ba'))
      for (const at of ['ac', 'ea']) expect(play(threatened, point(at))).toEqual({ ok: false, error: 'suicide' })
      for (const solution of solutions) expect(solution.moves.filter(move => move.captures.length === 2)).toHaveLength(2)
    }
    if (puzzle.id === 'snapback') expect(solutions[0].moves.map(move => move.captures.length)).toEqual([0, 1, 4])
    if (puzzle.id === 'connect-and-die') expect(solutions[0].position.board[point('fg')]).toBe(0)
    if (puzzle.id === 'crane-nest') {
      expect(solutions).toHaveLength(2)
      for (const solution of solutions) expect(solution.moves.at(-1)?.captures).toHaveLength(5)
    }
  })
})

describe('术语与谚语速查', () => {
  test('四类各八条，共三十二条且 ID 唯一', () => {
    expect(GLOSSARY_CATEGORIES).toEqual(['规则基础', '棋形步法', '战术手筋', '布局官子'])
    expect(GLOSSARY).toHaveLength(32)
    expect(new Set(GLOSSARY.map(entry => entry.id)).size).toBe(32)
    expect(GLOSSARY_CATEGORIES.map(category => GLOSSARY.filter(entry => entry.category === category).length))
      .toEqual([8, 8, 8, 8])
  })

  test.each(GLOSSARY)('$term 的七个字段完整', entry => {
    expect(entry.id).toMatch(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/)
    expect(GLOSSARY_CATEGORIES).toContain(entry.category)
    for (const text of [entry.term, entry.summary, entry.tip]) expect(text).toMatch(CHINESE)
    expect(entry.pinyin.trim()).toMatch(/\p{Script=Latin}/u)
    expect(entry.english.trim()).toMatch(/[a-z]/i)
  })
})
