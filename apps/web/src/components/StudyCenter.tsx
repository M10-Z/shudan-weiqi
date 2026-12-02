import { ArrowDownToLine, ArrowUpFromLine, ChevronLeft, ChevronRight, ClipboardPaste, Copy, ImageDown, Pause, Play, Sparkles } from 'lucide-react'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import {
  BLACK, WHITE, editPosition, estimateInfluence, exportSgf, importSgf, MOVE_ERRORS, play, pointName, positionAt, resumePlay,
} from '@shudan/go-engine'
import type { Game, PositionEdit, SgfLine } from '@shudan/go-engine'
import { playSound, unlockAudio } from '../audio/sounds'
import { KIFU_CATEGORIES, KIFU_LIBRARY } from '../data/kifuLibrary'
import type { KifuCategory } from '../data/kifuLibrary'
import type { StudyProgress } from '../data/studyProgress'
import { PUZZLE_LEVELS, TSUMEGO } from '../data/tsumego'
import type { PuzzleLevel } from '../data/tsumego'
import { downloadSgf } from '../gameSession'
import { useAi } from '../hooks/useAi'
import { Timeline, usePlayback } from './BoardControls'
import type { BoardMark, GoBoardHandle } from './GoBoard'
import { LeadGraph } from './LeadGraph'
import { StudyBoard, useStudyKeys } from './StudyBoard'
import type { StudyBoardSettings } from './StudyBoard'
import { StudyExercise } from './StudyExercise'

const TOOLS = { replay: '精解打谱', guess: '猜招练习', sandbox: '自由推演沙盘' } as const
type Workspace = keyof typeof TOOLS
type GuessSide = 'black' | 'white' | 'both'
export type StudyTarget =
  | { kind: 'kifu'; id: string; workspace?: 'replay' | 'guess' }
  | { kind: 'puzzle'; id: string }
export interface ImportedStudy { id: number; lines: SgfLine[]; source: string; title: string }

interface StudyProps {
  board: StudyBoardSettings
  progress: StudyProgress
  updateProgress: (update: (state: StudyProgress) => StudyProgress) => void
  target: StudyTarget | null
  imported: ImportedStudy | null
  importFile: () => void
  paste: () => void
  copy: (source: string) => void
  notify: (text: string) => void
  continueGame: (mode: 'ai' | 'local', line: SgfLine) => void
}

export function StudyCenter(props: StudyProps) {
  const { target, imported, progress, board, updateProgress } = props
  const [part, setPart] = useState<'kifu' | 'puzzle'>(target?.kind ?? 'kifu')
  const [category, setCategory] = useState<KifuCategory | 'all'>(() =>
    target?.kind === 'kifu' ? KIFU_LIBRARY.find(item => item.id === target.id)?.category ?? 'all' : 'all')
  const [titleId, setTitleId] = useState(target?.kind === 'kifu' ? target.id : imported ? 'imported' : KIFU_LIBRARY[0].id)
  const [level, setLevel] = useState<PuzzleLevel | 'all'>(() =>
    target?.kind === 'puzzle' ? TSUMEGO.find(item => item.id === target.id)?.level ?? 'all' : 'all')
  const [puzzleId, setPuzzleId] = useState(target?.kind === 'puzzle' ? target.id : TSUMEGO[0].id)
  const [reload, setReload] = useState(0)
  const shownKifu = KIFU_LIBRARY.filter(item => category === 'all' || category === item.category)
  const entry = KIFU_LIBRARY.find(item => item.id === titleId)
  const activeImport = titleId === 'imported' ? imported : null
  const lines = useMemo(() => activeImport?.lines ?? importSgf((entry ?? KIFU_LIBRARY[0]).sgf), [activeImport, entry])
  const puzzles = TSUMEGO.filter(item => level === 'all' || item.level === level)
  const puzzle = puzzles.find(item => item.id === puzzleId) ?? puzzles[0]
  const puzzleIndex = puzzles.indexOf(puzzle)

  return <main className="stage study-stage" aria-label="棋谱研习">
    <header className="study-heading">
      <h1>棋谱研习</h1>
      <div className="segmented" role="group" aria-label="研习板块">
        <button aria-pressed={part === 'kifu'} onClick={() => setPart('kifu')}>棋谱与推演</button>
        <button aria-pressed={part === 'puzzle'} onClick={() => setPart('puzzle')}>死活题库</button>
      </div>
    </header>
    {part === 'kifu' ? <>
      <KifuWorkspace key={titleId + ':' + (activeImport?.id ?? '')} {...props} lines={lines}
        title={activeImport?.title ?? entry?.title ?? KIFU_LIBRARY[0].title} source={activeImport?.source ?? entry?.sgf ?? KIFU_LIBRARY[0].sgf}
        initialWorkspace={target?.kind === 'kifu' && target.id === titleId ? target.workspace : undefined} />
      <section className="panel study-catalog" aria-label="内置棋谱库">
        <div className="section-line"><h2>内置棋谱库</h2><span className="muted">{shownKifu.length} / {KIFU_LIBRARY.length} 份</span></div>
        <div className="segmented" role="group" aria-label="棋谱分类">
          {(['all', 'classic', 'joseki', 'game'] as const).map(value =>
            <button key={value} aria-pressed={category === value} onClick={() => {
              setCategory(value)
              if (value !== 'all' && (!entry || entry.category !== value)) {
                setTitleId(KIFU_LIBRARY.find(item => item.category === value)!.id)
              }
            }}>{value === 'all' ? '全部' : KIFU_CATEGORIES[value]}</button>)}
        </div>
        <div className="catalog-list">
          {imported && category === 'all' && <button aria-pressed={titleId === 'imported'} onClick={() => setTitleId('imported')}>
            <strong>{imported.title}</strong><small>导入棋谱 · {imported.lines[0].game.config.size} 路</small>
          </button>}
          {shownKifu.map(item => <button key={item.id} aria-pressed={titleId === item.id} onClick={() => setTitleId(item.id)}>
            <strong>{item.title}</strong><small>{item.size} 路 · {KIFU_CATEGORIES[item.category]}</small>
          </button>)}
        </div>
        {entry && <p className="catalog-note">{entry.summary} {entry.source && <a href={entry.source} target="_blank" rel="noreferrer">参考棋谱</a>}</p>}
      </section>
    </> : <>
      <StudyExercise key={puzzle.id + ':' + reload} drill={{ puzzle }} board={board}
        detail={PUZZLE_LEVELS[puzzle.level] + ' · ' + (puzzleIndex + 1) + ' / ' + puzzles.length}
        previous={puzzleIndex > 0 ? () => setPuzzleId(puzzles[puzzleIndex - 1].id) : undefined}
        next={puzzleIndex + 1 < puzzles.length ? () => setPuzzleId(puzzles[puzzleIndex + 1].id) : undefined}
        resetLabel="重置本题" complete={() => updateProgress(state => state.puzzles.includes(puzzle.id)
          ? state : { ...state, puzzles: [...state.puzzles, puzzle.id] })} />
      <section className="panel study-catalog" aria-label="分级死活题库">
        <div className="section-line"><h2>分级死活题库</h2><span className="muted">已解 {progress.puzzles.length} / {TSUMEGO.length}</span></div>
        <label className="variant-control">难度<select value={level} onChange={event => setLevel(event.target.value as PuzzleLevel | 'all')}>
          <option value="all">全部难度</option>
          {(Object.keys(PUZZLE_LEVELS) as PuzzleLevel[]).map(value => <option key={value} value={value}>{PUZZLE_LEVELS[value]}</option>)}
        </select></label>
        <div className="catalog-list">
          {puzzles.map(item => <button key={item.id} aria-pressed={puzzle.id === item.id}
            onClick={() => { setPuzzleId(item.id); setReload(value => value + 1) }}>
            <strong>{item.title}</strong><small>{progress.puzzles.includes(item.id) ? '已通关' : PUZZLE_LEVELS[item.level]}</small>
          </button>)}
        </div>
        {puzzleIndex + 1 < puzzles.length && <button className="next-puzzle" onClick={() => setPuzzleId(puzzles[puzzleIndex + 1].id)}>
          下一题 <ChevronRight size={16} /></button>}
        {puzzle.source && <p className="catalog-note"><a href={puzzle.source} target="_blank" rel="noreferrer">参考棋形</a></p>}
      </section>
    </>}
  </main>
}

const SANDBOX_TOOLS = {
  play: '交替落子', black: '摆黑子', white: '摆白子', erase: '擦除',
  triangle: '▲', circle: '○', cross: '×', A: 'A', B: 'B', C: 'C', D: 'D', E: 'E', F: 'F',
} as const
type SandboxTool = keyof typeof SANDBOX_TOOLS
const MARK_TYPES = { triangle: 'TR', circle: 'CR', cross: 'MA', square: 'SQ' } as const

function annotatedSgf(sgf: string, game: Game, marks: BoardMark[]) {
  const coordinate = (point: number) => String.fromCharCode(97 + point % game.config.size, 97 + Math.floor(point / game.config.size))
  const groups = new Map<string, string[]>()
  for (const mark of marks) {
    const key = mark.label ? 'LB' : MARK_TYPES[mark.kind as keyof typeof MARK_TYPES]
    if (!key) continue
    const values = groups.get(key) ?? []
    values.push('[' + coordinate(mark.point) + (mark.label ? ':' + mark.label : '') + ']')
    groups.set(key, values)
  }
  return sgf.replace(/\)\s*$/, [...groups].map(([key, values]) => key + values.join('')).join('') + ')\n')
}

function KifuWorkspace({ lines, title, source, initialWorkspace, board, progress, updateProgress,
  importFile, paste, copy, notify, continueGame }: StudyProps & {
  lines: SgfLine[]; title: string; source: string; initialWorkspace?: Workspace
}) {
  const [workspace, setWorkspace] = useState<Workspace>(initialWorkspace ?? 'replay')
  const [variant, setVariant] = useState(0)
  const [cursor, setCursor] = useState(0)
  const [side, setSide] = useState<GuessSide>('both')
  const [streak, setStreak] = useState(0)
  const [feedback, setFeedback] = useState<{ text: string; tone?: 'good' | 'wrong' }>()
  const [wrong, setWrong] = useState<number | null>(null)
  const [hintRegion, setHintRegion] = useState(false)
  const [sandbox, setSandbox] = useState<Game | null>(null)
  const [tool, setTool] = useState<SandboxTool>('play')
  const [annotations, setAnnotations] = useState<BoardMark[]>([])
  const [pending, setPending] = useState<{ game: Game; point: number } | null>(null)
  const [heat, setHeat] = useState(false)
  const [recommendation, setRecommendation] = useState<{ game: Game; point: number | null } | null>(null)
  const [asking, setAsking] = useState(false)
  const boardRef = useRef<GoBoardHandle>(null)
  const wrongTimer = useRef<number>(0)
  const { search, cancel } = useAi()

  const line = lines[variant]
  const total = line.game.steps.length
  const view = useMemo(() => cursor === total ? line.game : positionAt(line.game, cursor), [line, cursor, total])
  const game = workspace === 'sandbox' && sandbox ? sandbox : view
  const currentPending = pending?.game === game ? pending.point : null
  const influence = useMemo(() => workspace === 'sandbox' && heat ? estimateInfluence(game.position, game.config) : null, [game, heat, workspace])
  const playback = usePlayback({ cursor, total, select: setCursor, locked: workspace !== 'replay', muted: board.prefs.muted })
  const expected = line.game.steps[cursor]
  const canGuess = workspace === 'guess' && expected !== undefined && 'point' in expected
    && (side === 'both' || expected.color === (side === 'black' ? BLACK : WHITE))

  useEffect(() => () => { cancel() }, [game, workspace, cancel])
  useEffect(() => () => window.clearTimeout(wrongTimer.current), [])
  const nextReply = useEffectEvent(() => {
    if (!board.prefs.muted && expected && 'point' in expected) playSound(expected.point === null ? 'pass' : 'stone')
    setCursor(value => value + 1)
  })
  useEffect(() => {
    if (workspace !== 'guess' || canGuess || cursor >= total) return
    const timer = window.setTimeout(nextReply, 380)
    return () => window.clearTimeout(timer)
  }, [workspace, canGuess, cursor, total])

  function clearGuessFeedback() {
    setFeedback(undefined); setWrong(null); setHintRegion(false); setPending(null)
  }
  function jump(index: number) {
    playback.pause()
    setCursor(Math.min(total, Math.max(0, index)))
    clearGuessFeedback()
  }
  function chooseVariant(next: number) {
    let index = 0
    if (JSON.stringify(line.game.setup) === JSON.stringify(lines[next].game.setup)) {
      while (index < cursor && index < lines[next].game.steps.length
        && JSON.stringify(line.game.steps[index]) === JSON.stringify(lines[next].game.steps[index])) index++
    }
    setVariant(next)
    jump(index)
    setStreak(0)
  }
  function changeWorkspace(next: Workspace) {
    if (next === workspace) return
    playback.pause(); clearGuessFeedback()
    if (next === 'sandbox') {
      setSandbox(resumePlay(view)); setTool('play'); setAnnotations([]); setRecommendation(null); setHeat(false)
    }
    if (next === 'guess') {
      if (cursor >= total) setCursor(0)
      setStreak(0)
    }
    setWorkspace(next)
  }
  function guess(point: number | null, reveal = false) {
    if (!canGuess || !expected || !('point' in expected)) return
    setPending(null)
    unlockAudio()
    const correct = point === expected.point
    const nextStreak = correct && !reveal ? streak + 1 : 0
    setStreak(nextStreak)
    if (!reveal) updateProgress(state => ({ ...state, guess: {
      hits: state.guess.hits + (correct ? 1 : 0), total: state.guess.total + 1, best: Math.max(state.guess.best, nextStreak),
    } }))
    if (reveal || correct) {
      setWrong(null); setHintRegion(false); setCursor(cursor + 1)
      setFeedback({ text: (reveal ? '原谱：' : '猜中。原谱：') + pointName(expected.point, game.config.size), tone: correct && !reveal ? 'good' : undefined })
      if (!board.prefs.muted) playSound(reveal ? 'stone' : 'solve')
      return
    }
    const size = game.config.size
    const distance = point === null || expected.point === null ? Infinity
      : Math.abs(point % size - expected.point % size) + Math.abs(Math.floor(point / size) - Math.floor(expected.point / size))
    const message = distance <= 2 ? '很接近（1–2 路）' : distance <= Math.ceil(size / 3) ? '方向接近' : '偏差较远'
    setFeedback({ text: message + '，再试一手。', tone: 'wrong' })
    setWrong(point)
    window.clearTimeout(wrongTimer.current)
    wrongTimer.current = window.setTimeout(() => setWrong(null), 1000)
    if (!board.prefs.muted) playSound('wrong')
  }

  function sandboxMove(point: number) {
    if (tool === 'play') {
      const result = play(game, point)
      if (!result.ok) { setFeedback({ text: MOVE_ERRORS[result.error], tone: 'wrong' }); return }
      setSandbox(result.game); setPending(null); setFeedback(undefined)
      if (!board.prefs.muted) { unlockAudio(); playSound('stone'); if (result.move.captures.length) playSound('capture') }
    } else if (tool === 'black' || tool === 'white' || tool === 'erase') {
      const edit: PositionEdit = { black: [], white: [], clear: [] }
      if (tool === 'erase' ? !game.position.board[point] : game.position.board[point] === (tool === 'black' ? BLACK : WHITE)) return
      edit[tool === 'erase' ? 'clear' : tool].push(point)
      setSandbox(editPosition(game, edit))
    } else {
      const label = tool.length === 1 ? tool : undefined
      const kind = label ? 'circle' : tool as BoardMark['kind']
      const current = annotations.find(mark => mark.point === point)
      const rest = annotations.filter(mark => mark.point !== point)
      setAnnotations(current?.kind === kind && current.label === label ? rest : [...rest, { point, kind, label }])
    }
  }
  function commit(point: number) { if (workspace === 'guess') guess(point); else sandboxMove(point) }
  function onPoint(point: number) {
    if (board.prefs.confirmPlacement && (workspace === 'guess' || tool === 'play') && currentPending !== point
      && !game.position.board[point]) { setPending({ game, point }); return }
    commit(point)
  }
  async function recommend() {
    if (asking) return
    setAsking(true)
    try {
      const point = await search({ config: game.config, position: game.position, seen: game.seen, difficulty: 'medium' })
      setRecommendation({ game, point })
      notify(point === null ? 'AI 建议虚手' : 'AI 建议落在 ' + pointName(point, game.config.size))
    } catch (error) {
      if (error instanceof Error && error.name !== 'AbortError') notify(error.message)
    } finally { setAsking(false) }
  }
  const hintAction = workspace === 'guess' ? () => { if (canGuess) setHintRegion(true) }
    : workspace === 'sandbox' ? () => { void recommend() } : undefined
  useStudyKeys({
    ArrowLeft: workspace === 'replay' ? () => jump(cursor - 1) : undefined,
    ArrowRight: workspace === 'replay' ? () => jump(cursor + 1) : undefined,
    Home: workspace === 'replay' ? () => jump(0) : undefined,
    End: workspace === 'replay' ? () => jump(total) : undefined,
    ' ': workspace === 'replay' ? playback.toggle : undefined,
    h: hintAction, e: workspace === 'sandbox' ? () => setHeat(value => !value) : undefined,
  })

  const revealedPass = hintRegion && expected && 'point' in expected && expected.point === null
  const hintMarks: BoardMark[] = []
  if (hintRegion && expected && 'point' in expected && expected.point !== null) {
    const size = game.config.size
    const col = expected.point % size
    const row = Math.floor(expected.point / size)
    const left = Math.min(Math.floor(col / 3) * 3, size - 3)
    const top = Math.min(Math.floor(row / 3) * 3, size - 3)
    for (let y = top; y < top + 3; y++) {
      for (let x = left; x < left + 3; x++) hintMarks.push({ point: y * size + x, kind: 'target' })
    }
  }
  const note = line.comments[cursor]
  const leadText = influence && (Math.abs(influence.lead) < 0.05 ? '形势接近'
    : (influence.lead > 0 ? '黑方' : '白方') + '估计领先 ' + Math.abs(influence.lead).toFixed(1) + ' 目')
  const status = workspace === 'guess' ? revealedPass ? '区域提示：原谱选择虚手。'
    : cursor >= total ? '本线路已猜完。' : feedback?.text ?? (canGuess ? '请猜原谱下一手。' : '原谱应手演进中…')
    : workspace === 'sandbox' ? feedback?.text ?? leadText ?? '推演 · ' + SANDBOX_TOOLS[tool]
    : '第 ' + cursor + ' / ' + total + (line.game.moves.length === total ? ' 手' : ' 节点') + (board.fullscreen && note ? ' · ' + note : '')
  const resetWorkspace = () => {
    clearGuessFeedback()
    if (workspace === 'guess') { setCursor(0); setStreak(0) }
    else { setSandbox(resumePlay(view)); setAnnotations([]); setRecommendation(null) }
  }
  const immersive = workspace === 'replay' ? <>
    <button aria-label="上一手" disabled={!cursor} onClick={() => jump(cursor - 1)}><ChevronLeft size={16} /></button>
    <button aria-label={playback.playing ? '暂停打谱' : '自动播放'} disabled={!total} onClick={playback.toggle}>{playback.playing ? <Pause size={16} /> : <Play size={16} />}</button>
    <button aria-label="下一手" disabled={cursor >= total} onClick={() => jump(cursor + 1)}><ChevronRight size={16} /></button>
  </> : workspace === 'guess' ? <>
    <button disabled={!canGuess} onClick={hintAction}>提示区域</button>
    <button disabled={!canGuess} onClick={() => guess(null, true)}>揭晓正解</button>
    <button onClick={resetWorkspace}>重置</button>
  </> : <>
    <button aria-pressed={heat} onClick={() => setHeat(value => !value)}>形势判断</button>
    <button disabled={asking} onClick={hintAction}>AI 推荐</button>
    <button onClick={resetWorkspace}>重置推演</button>
  </>
  function currentSgf() {
    return workspace === 'sandbox'
      ? annotatedSgf(exportSgf(game, line.metadata, Object.fromEntries(Object.entries(line.comments).filter(([index]) => Number(index) <= cursor))), game, annotations)
      : source
  }
  return <>
    <StudyBoard {...board} boardRef={boardRef} game={game} status={status} controls={immersive}
      onPoint={canGuess || workspace === 'sandbox' ? onPoint : undefined} edit={workspace === 'sandbox' && tool !== 'play'}
      influence={influence} pending={currentPending} cancel={() => setPending(null)}
      confirm={() => currentPending !== null && commit(currentPending)}
      marks={workspace === 'sandbox' ? annotations : [...hintMarks, ...(wrong === null ? [] : [{ point: wrong, kind: 'wrong' as const }])]}
      hint={workspace === 'sandbox' && recommendation?.game === game ? recommendation.point : null} />
    <section className="panel kifu-workspace" aria-label="棋谱工作台">
      <h2>{title}</h2>
      <div className="segmented" role="group" aria-label="棋谱工作方式">
        {(Object.keys(TOOLS) as Workspace[]).map(item =>
          <button key={item} aria-pressed={workspace === item} onClick={() => changeWorkspace(item)}>{TOOLS[item]}</button>)}
      </div>
      {workspace !== 'sandbox' && lines.length > 1 && <label className="variant-control">棋谱变化
        <select value={variant} onChange={event => chooseVariant(+event.target.value)}>
          {lines.map((item, index) => <option key={index} value={index}>{item.name}</option>)}
        </select>
      </label>}
      {workspace === 'replay' && <>
        <Timeline cursor={cursor} total={total} select={jump} playback={playback} nodes={line.game.moves.length !== total} />
        <LeadGraph game={line.game} cursor={cursor} select={jump} />
        <p className="sgf-comment">{note ?? (cursor ? '此手无注释。可继续查看下一手或打开自由推演。' : '从首手开始研习。')}</p>
      </>}
      {workspace === 'guess' && <>
        <label className="variant-control">猜测方<select value={side} onChange={event => {
          setSide(event.target.value as GuessSide); setStreak(0); clearGuessFeedback()
        }}><option value="black">执黑</option><option value="white">执白</option><option value="both">双方</option></select></label>
        <dl className="guess-stats"><div><dt>命中 / 总猜</dt><dd>{progress.guess.hits} / {progress.guess.total}</dd></div>
          <div><dt>连击</dt><dd>{streak}</dd></div><div><dt>最高连击</dt><dd>{progress.guess.best}</dd></div></dl>
        <p className="feedback" role="status" data-tone={feedback?.tone}>{status}</p>
        {note && <p className="sgf-comment">{note}</p>}
        <div className="control-row">
          <button onClick={() => setHintRegion(true)} disabled={!canGuess}>提示区域</button>
          <button onClick={() => guess(null, true)} disabled={!canGuess}>揭晓正解</button>
          <button onClick={() => guess(null)} disabled={!canGuess}>猜虚手</button>
          <button onClick={resetWorkspace}>从头练习</button>
        </div>
      </>}
      {workspace === 'sandbox' && <>
        <div className="control-row" role="group" aria-label="推演工具">
          {(['play', 'black', 'white', 'erase'] as const).map(item => <button key={item} aria-pressed={tool === item}
            onClick={() => { setTool(item); setPending(null) }}>{SANDBOX_TOOLS[item]}</button>)}
        </div>
        <div className="control-row mark-tools" role="group" aria-label="棋盘标注">
          {(['triangle', 'circle', 'cross', 'A', 'B', 'C', 'D', 'E', 'F'] as const).map(item =>
            <button key={item} aria-pressed={tool === item} aria-label={'标注 ' + SANDBOX_TOOLS[item]}
              onClick={() => { setTool(item); setPending(null) }}>{SANDBOX_TOOLS[item]}</button>)}
        </div>
        <div className="control-row">
          <button aria-pressed={heat} onClick={() => setHeat(value => !value)}>形势判断</button>
          <button disabled={asking} onClick={() => { void recommend() }}><Sparkles size={15} />{asking ? '搜索中…' : 'AI 推荐落点'}</button>
          <button disabled={!annotations.length} onClick={() => setAnnotations([])}>清空标注</button>
          <button onClick={resetWorkspace}>重置推演</button>
        </div>
        {feedback && <p className="feedback" role="status" data-tone={feedback.tone}>{feedback.text}</p>}
        <div className="control-row">
          {(['ai', 'local'] as const).map(mode => <button key={mode}
            onClick={() => continueGame(mode, { ...line, game, comments: Object.fromEntries(Object.entries(line.comments).filter(([index]) => Number(index) <= cursor)) })}>
            {mode === 'ai' ? '人机续弈' : '本地续弈'}</button>)}
        </div>
      </>}
      <div className="file-actions">
        <button onClick={importFile}><ArrowUpFromLine size={14} /> 导入 SGF</button>
        <button onClick={paste}><ClipboardPaste size={14} /> 粘贴 SGF</button>
        <button onClick={() => copy(currentSgf())}><Copy size={14} /> 复制 SGF</button>
        <button onClick={() => downloadSgf(currentSgf(), workspace === 'sandbox' ? title + '-推演' : title)}>
          <ArrowDownToLine size={14} /> {workspace === 'sandbox' ? '导出推演 SGF' : '导出 SGF'}</button>
        <button onClick={() => boardRef.current?.exportPng(title)}><ImageDown size={14} /> 导出棋盘图</button>
      </div>
    </section>
  </>
}
