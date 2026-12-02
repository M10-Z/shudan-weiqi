import { ArrowLeft, Check, ChevronLeft, ChevronRight, CircleDot, Flag, Focus, Hand, Link2, Map, Pause, Play, Plus, RotateCcw, ScanLine, Sparkles, X } from 'lucide-react'
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  BLACK, WHITE, MOVE_ERRORS, TIME_CONTROLS, endGame, estimateInfluence, exportSgf,
  finishScoring, importSgf, play, pointName, positionAt, remainingClockMs, replay, resumePlay,
  scoreBoard, sideKey, startScoring, toggleDead, toggleNeutral, tryPlacement, undo,
} from '@shudan/go-engine'
import type { Game, Proposal, RoomSnapshot, SgfLine, SgfMetadata } from '@shudan/go-engine'
import { DIFFICULTY } from './ai/search'
import { playSound, unlockAudio } from './audio/sounds'
import { GoBoard } from './components/GoBoard'
import type { GoBoardHandle } from './components/GoBoard'
import { AcademyView } from './components/AcademyView'
import { StudyCenter } from './components/StudyCenter'
import type { ImportedStudy, StudyTarget } from './components/StudyCenter'
import { FullscreenButton, usePlayback } from './components/BoardControls'
import { HelpDialog, HistoryDialog, Modal, NewGameDialog, PasteSgfDialog, ResultDialog } from './components/Dialogs'
import { Lobby } from './components/Lobby'
import { Navigation, MATERIAL_NAMES, getPreferences, PREFS_KEY, THEME_COLORS } from './components/Navigation'
import type { Preferences } from './components/Navigation'
import { PlayPanel, PlayerCard, StoneIcon } from './components/PlayPanel'
import type { PanelTab } from './components/PlayPanel'
import {
  INITIAL_SETTINGS, RULES, colorName, decodeSgfFile, deleteHistory, downloadSgf, getHistory, newSession, openHistory, resultLabel,
  saveHistory, updateSession,
} from './gameSession'
import type { HistoryEntry, Mode, NavMode, NewSettings, Session } from './gameSession'
import { getStudyProgress, saveStudyProgress } from './data/studyProgress'
import { useAi } from './hooks/useAi'
import { useBoardFullscreen } from './hooks/useBoardFullscreen'
import { routeCode, useOnline } from './hooks/useOnline'

type ModalState = { kind: 'new'; mode: Mode; source?: SgfLine }
  | { kind: 'history' | 'help' | 'resign' | 'rematch' }
  | { kind: 'invite'; link: string }
  | { kind: 'paste'; destination: 'local' | 'study' }
  | { kind: 'copy-sgf'; source: string }
type Study = { lines: SgfLine[]; index: number; original: string | Blob }
const OPTIONS: Record<Proposal['kind'], string> = { undo: '悔棋', scoring: '申请点目', resume: '恢复行棋', rematch: '再来一局' }
const NAME_KEY = 'shudan.name.v1'
const LEAD = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 })
const SCORE = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 8 })

function earlierComments(comments: Record<number, string>, end: number) {
  return Object.fromEntries(Object.entries(comments).filter(([index]) => Number(index) <= end))
}

function timedOut(session: Session, at: number) {
  const control = TIME_CONTROLS[session.time]
  const clock = session.clock
  return Boolean(control && clock?.running
    && at - clock.since >= remainingClockMs(clock.clocks[sideKey(clock.running)], control))
}
function fromRoom(snapshot: RoomSnapshot): Game {
  let game = replay(snapshot.config, snapshot.setup, snapshot.moves)
  if (snapshot.phase === 'play' && game.phase === 'scoring') game = resumePlay(game)
  return { ...game, phase: snapshot.phase, outcome: snapshot.outcome, dead: new Set(snapshot.dead), neutral: new Set(snapshot.neutral) }
}

export function App() {
  const [mode, setMode] = useState<NavMode>(() => routeCode() ? 'online' : 'ai')
  const [sessions, setSessions] = useState(() => ({ ai: newSession('ai'), local: newSession('local') }))
  const [settings, setSettings] = useState(INITIAL_SETTINGS)
  const [prefs, setPrefs] = useState(getPreferences)
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '弈友')
  const [modal, setModal] = useState<ModalState | null>(null)
  const [historyEntries, setHistoryEntries] = useState(getHistory)
  const [progress, updateProgress] = useState(getStudyProgress)
  const [imported, setImported] = useState<ImportedStudy | null>(null)
  const [studyTarget, setStudyTarget] = useState<StudyTarget | null>(null)
  const [studyVisit, setStudyVisit] = useState(0)
  const [resultSession, setResultSession] = useState<string | null>(null)
  const seenResults = useRef(new Set<string>())
  const board = useRef<GoBoardHandle>(null)
  const fullscreen = useBoardFullscreen()
  const [pending, setPending] = useState<{ game: Game; point: number } | null>(null)
  const [tab, setTab] = useState<PanelTab>('review')
  const [review, setReview] = useState<number | null>(null)
  const [branch, setBranch] = useState<Game | null>(null)
  const [study, setStudy] = useState<Study | null>(null)
  const [heat, setHeat] = useState(false)
  const [hint, setHint] = useState<{ game: Game; point: number | null } | null>(null)
  const [hintBusy, setHintBusy] = useState(false)
  const [aiPaused, setAiPaused] = useState(false)
  const [message, setMessage] = useState<{ text: string } | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const notify = useCallback((text: string) => setMessage({ text }), [])
  const online = useOnline(mode === 'online', name, notify)
  const room = mode === 'online' ? online.state : null
  const activeStudy = mode === 'local' ? study : null
  const learning = mode === 'study' || mode === 'academy'
  const hasBoard = mode !== 'online' || Boolean(room)
  const line = activeStudy?.lines[activeStudy.index]
  const session = mode === 'local' ? sessions.local : sessions.ai
  const roomKey = room ? room.gameId + ':' + room.revision : ''
  const roomPosition = useRef<RoomSnapshot | null>(null)
  roomPosition.current = room
  const onlineGame = useMemo(() => {
    const snapshot = roomPosition.current
    return snapshot && roomKey ? fromRoom(snapshot) : null
  }, [roomKey])
  const game = onlineGame ?? line?.game ?? session.game
  const sessionId = room?.gameId ?? (activeStudy ? 'study:' + activeStudy.index : session.id)
  const reviewIndex = review === null ? null : Math.min(review, game.steps.length)
  const live = reviewIndex === null && !branch
  const cursor = reviewIndex ?? game.steps.length
  const view = useMemo(() => branch ?? (reviewIndex === null ? game : positionAt(game, reviewIndex)), [branch, game, reviewIndex])
  const influence = useMemo(() => heat ? estimateInfluence(view.position, view.config) : null, [view, heat])
  const score = useMemo(() => game.phase === 'scoring' || game.outcome?.reason === 'score' ? scoreBoard(game) : null, [game])
  const time = room?.time ?? (activeStudy ? 'none' : session.time)
  const roomClock = useMemo(() => room?.clock ? { ...room.clock, since: performance.now() } : null, [room])
  const clock = room ? roomClock : activeStudy ? null : session.clock
  const ready = room ? Boolean(room.black && room.white) : !activeStudy && !learning && mode !== 'online'
  const viewer = room?.role
  const isAiTurn = mode === 'ai' && game.phase === 'play' && game.position.toPlay !== session.human
  const activeAi = isAiTurn && !aiPaused
  const turn = game.position.toPlay
  const canPlay = game.phase === 'play' && ready && (room ? online.connected && viewer === turn : !isAiTurn)
  const canAct = ready && (room ? online.connected && viewer !== 'spectator' : true)
  const canHint = !learning && mode !== 'online' && view.phase === 'play' && (branch || !live || !isAiTurn)
  const activePending = prefs.confirmPlacement && pending?.game === view && (branch || (live && canPlay)) ? pending.point : null
  const playback = usePlayback({ cursor, total: game.steps.length, locked: Boolean(branch) || learning || !hasBoard, select, muted: prefs.muted })
  const { search: aiSearch, cancel: cancelMove } = useAi()
  const { search: hintSearch, cancel: cancelHint } = useAi()
  const clearView = useCallback(() => { setReview(null); setBranch(null); setHint(null); setPending(null); setTab('review') }, [])
  function updatePrefs(patch: Partial<Preferences>) { setPrefs(previous => ({ ...previous, ...patch })) }

  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[prefs.theme])
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)) } catch { /* Preferences remain active for this visit. */ }
  }, [prefs])
  useEffect(() => { saveStudyProgress(progress) }, [progress])
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(null), 3400)
    return () => window.clearTimeout(timer)
  }, [message])

  const soundChanged = useEffectEvent((previous: { id: string; count: number; ready: boolean }) => {
    if (prefs.muted) return
    if (mode === 'online' && ready && !game.moves.length && (previous.id !== sessionId || !previous.ready)) playSound('start')
    else if (previous.id === sessionId && game.moves.length === previous.count + 1) {
      const move = game.moves.at(-1)!
      playSound(move.point === null ? 'pass' : 'stone')
      if (move.captures.length) playSound('capture')
    }
  })
  const soundPosition = useRef({ id: '', count: 0, ready: false })
  useEffect(() => {
    soundChanged(soundPosition.current)
    soundPosition.current = { id: sessionId, count: game.moves.length, ready }
  }, [game, sessionId, ready, mode])
  useEffect(() => {
    window.addEventListener('pointerdown', unlockAudio, { once: true })
    window.addEventListener('keydown', unlockAudio, { once: true })
    return () => { window.removeEventListener('pointerdown', unlockAudio); window.removeEventListener('keydown', unlockAudio) }
  }, [])

  const metadata: SgfMetadata = room ? { blackName: room.black?.name, whiteName: room.white?.name }
    : line?.metadata ?? {
      blackName: session.metadata.blackName ?? (mode === 'ai' ? session.human === BLACK ? '你' : '手谈 AI' : '黑方'),
      whiteName: session.metadata.whiteName ?? (mode === 'ai' ? session.human === WHITE ? '你' : '手谈 AI' : '白方'),
    }
  const storeResult = useEffectEvent(() => {
    if (!game.outcome || game.outcome.reason === 'record' || activeStudy || mode === 'study' || mode === 'academy' || (mode === 'online' && !room)) return
    if (seenResults.current.has(sessionId)) return
    seenResults.current.add(sessionId)
    playback.pause()
    clearView()
    setResultSession(sessionId)
    if (viewer === 'spectator') return
    const date = Date.now()
    const player = mode === 'ai' ? session.human : viewer
    try {
      saveHistory({ id: sessionId, date, mode, size: game.config.size, result: resultLabel(game.outcome),
        won: player && game.outcome.winner ? player === game.outcome.winner : null,
        sgf: exportSgf(game, { ...metadata, date: new Date(date).toLocaleDateString('sv-SE') }, room ? {} : session.comments) })
      setHistoryEntries(getHistory())
    } catch { notify('浏览器存储空间不足，可手动导出棋谱') }
  })
  useEffect(() => { if (game.outcome) storeResult() }, [game.outcome, sessionId])

  const changeSession = useCallback((id: string, key: Session['mode'], update: (current: Session) => Session) => {
    setSessions(previous => previous[key].id === id ? { ...previous, [key]: update(previous[key]) } : previous)
  }, [])
  const applyLocal = useCallback((current: Session, expected: Game, next: Game, completeTurn: boolean, at: number) => {
    if (current.game !== expected) return current
    const actor = current.clock?.running
    if (actor && timedOut(current, at)) return updateSession(current, endGame(expected, actor, 'timeout'), false, at)
    return updateSession(current, next, completeTurn, at)
  }, [])
  const clockExpired = useEffectEvent(() => {
    const at = performance.now()
    changeSession(session.id, session.mode, current => {
      if (!current.clock?.running || !timedOut(current, at)) return current
      return updateSession(current, endGame(current.game, current.clock.running, 'timeout'), false, at)
    })
  })
  useEffect(() => {
    if (mode === 'online' || mode === 'study' || mode === 'academy' || activeStudy || !session.clock?.running) return
    const control = TIME_CONTROLS[session.time]
    if (!control) return
    const remaining = remainingClockMs(session.clock.clocks[sideKey(session.clock.running)], control)
      - (performance.now() - session.clock.since)
    const timer = window.setTimeout(clockExpired, Math.max(0, Math.ceil(remaining)) + 4)
    return () => window.clearTimeout(timer)
  }, [mode, activeStudy, session.clock, session.time])

  useEffect(() => {
    if (!activeAi) return
    let valid = true
    const { id, game, difficulty } = session
    void aiSearch({ config: game.config, position: game.position, seen: game.seen, difficulty }).then(point => {
      if (!valid) return
      const next = play(game, point)
      if (!next.ok) { setAiPaused(true); notify(MOVE_ERRORS[next.error]); return }
      const at = performance.now()
      changeSession(id, 'ai', current => applyLocal(current, game, next.game, true, at))
    }).catch((error: Error) => {
      if (!valid || error.name === 'AbortError') return
      setAiPaused(true)
      notify(error.message)
    })
    return () => { valid = false; cancelMove() }
  }, [activeAi, session, aiSearch, cancelMove, notify, changeSession, applyLocal])
  useEffect(() => () => { cancelHint() }, [view, mode, cancelHint])


  const showHistory = () => { setHistoryEntries(getHistory()); setModal({ kind: 'history' }) }
  const closeModal = () => setModal(null)
  function changeMode(next: NavMode) {
    if (next === mode) return
    if (mode === 'online') online.leave()
    playback.pause()
    fullscreen.exit()
    setResultSession(null)
    setMode(next)
    clearView()
    setAiPaused(false)
  }
  const routeChanged = useEffectEvent(() => {
    const code = routeCode()
    online.restoreRoute(code)
    if (code) setMode('online')
    fullscreen.exit()
    playback.pause()
    clearView()
  })
  useEffect(() => {
    const listener = () => routeChanged()
    window.addEventListener('popstate', listener)
    return () => window.removeEventListener('popstate', listener)
  }, [])
  const lastRoomGame = useRef(room?.gameId)
  useEffect(() => {
    if (lastRoomGame.current !== room?.gameId) clearView()
    lastRoomGame.current = room?.gameId
  }, [room?.gameId, clearView])

  function select(index: number) {
    if (!branch) setReview(index >= game.steps.length ? null : Math.max(0, index))
  }
  const hotkey = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target
    if (modal || resultOpen || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return
    if (event.key === 'Escape' && fullscreen.active) { event.preventDefault(); fullscreen.exit(); return }
    if (target instanceof HTMLElement && (target.isContentEditable || target.matches('input,textarea,select')
      || target.closest('.appearance[open]') || event.key === ' ' && target.matches('button,summary,a'))) return
    const jump = (index: number) => { playback.pause(); select(index) }
    const actions: Record<string, (() => void) | undefined> = {
      f: hasBoard ? () => { void fullscreen.toggle() } : undefined,
      c: () => updatePrefs({ coordinates: !prefs.coordinates }), m: () => updatePrefs({ muted: !prefs.muted }),
      ...(!learning && hasBoard ? {
        ArrowLeft: () => jump(cursor - 1), ArrowRight: () => jump(cursor + 1), Home: () => jump(0), End: () => jump(game.steps.length),
        ' ': playback.toggle, h: () => { void requestHint() }, e: () => setHeat(previous => !previous),
      } : {}),
    }
    const action = actions[event.key] ?? actions[event.key.toLowerCase()]
    if (action) { event.preventDefault(); action() }
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => hotkey(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  const localChange = useCallback((next: Game, completeTurn = false) => {
    const at = performance.now()
    changeSession(session.id, session.mode, current => applyLocal(current, game, next, completeTurn, at))
  }, [changeSession, session.id, session.mode, game, applyLocal])
  const inRoom = Boolean(room)
  const { action: roomAction } = online
  const playPoint = useCallback((point: number | null) => {
    unlockAudio()
    if (branch) {
      const result = play(branch, point)
      if (!result.ok) { notify(MOVE_ERRORS[result.error]); return }
      setBranch(result.game)
      if (!prefs.muted) {
        playSound(point === null ? 'pass' : 'stone')
        if (result.move.captures.length) playSound('capture')
      }
      return
    }
    if (!canPlay || !live) return
    if (inRoom) { void roomAction({ kind: 'play', point }); return }
    const result = play(game, point)
    if (!result.ok) { notify(MOVE_ERRORS[result.error]); return }
    localChange(result.game, true)
  }, [branch, canPlay, live, inRoom, roomAction, game, localChange, notify, prefs.muted])

  const onPoint = useCallback((point: number) => {
    if (live && game.phase === 'scoring' && canAct && !activeStudy) {
      const deadStone = Boolean(game.position.board[point])
      if (inRoom) void roomAction({ kind: deadStone ? 'dead' : 'neutral', point })
      else localChange(deadStone ? toggleDead(game, point) : toggleNeutral(game, point))
    } else if (branch?.phase === 'play' || live && canPlay) {
      const result = tryPlacement(view.position, view.config.size, point, view.seen)
      if (typeof result === 'string') { notify(MOVE_ERRORS[result]); return }
      if (prefs.confirmPlacement && activePending !== point) { setPending({ game: view, point }); return }
      setPending(null)
      playPoint(point)
    }
  }, [live, game, canAct, activeStudy, inRoom, roomAction, localChange, playPoint, view, prefs.confirmPlacement, activePending, notify, branch, canPlay])
  const legal = useCallback((point: number) =>
    typeof tryPlacement(view.position, view.config.size, point, view.seen) !== 'string', [view])

  async function requestHint() {
    if (!canHint || hintBusy) return
    setHintBusy(true)
    try {
      const result = await hintSearch({ config: view.config, position: view.position, seen: view.seen,
        difficulty: mode === 'ai' ? session.difficulty : 'medium' })
      setHint({ game: view, point: result })
      notify(result === null ? 'AI 建议虚手' : 'AI 建议落在 ' + pointName(result, view.config.size))
    } catch (error) {
      if (error instanceof Error && error.name !== 'AbortError') notify(error.message)
    } finally { setHintBusy(false) }
  }
  function applyUndo() {
    if (branch) { setBranch(resumePlay(undo(branch))); return }
    if (room) { void roomAction({ kind: 'propose', proposal: 'undo' }); return }
    const count = mode === 'ai' && game.moves.length > 1 && game.moves.at(-1)?.color !== session.human ? 2 : 1
    setAiPaused(false)
    localChange(resumePlay(undo(game, count)))
  }
  function enterScoring() {
    if (room) void roomAction({ kind: 'propose', proposal: 'scoring' })
    else localChange(startScoring(game))
  }
  function scoringResume() {
    if (room) void roomAction({ kind: 'propose', proposal: 'resume' })
    else localChange(resumePlay(game))
  }
  function scoringConfirm() {
    if (room) void roomAction({ kind: 'confirm' })
    else localChange(finishScoring(game))
  }
  function fork() {
    if (!branch) { playback.pause(); setReview(cursor); setBranch(resumePlay(view)); setHint(null) }
  }

  function installStudy(lines: SgfLine[], original: string | Blob) {
    changeMode('local')
    playback.pause()
    setStudy({ lines, index: 0, original })
    clearView()
    setReview(lines[0].game.steps.length ? 0 : null)
    closeModal()
  }
  function openStudy(target: StudyTarget) {
    changeMode('study')
    setStudyTarget(target)
    setStudyVisit(value => value + 1)
  }
  function installImported(lines: SgfLine[], source: string, title: string) {
    changeMode('study')
    setStudyTarget(null)
    setImported({ id: Date.now(), lines, source, title })
    setStudyVisit(value => value + 1)
    closeModal()
  }
  function pasteSgf(source: string, destination: 'local' | 'study') {
    const lines = importSgf(source)
    if (destination === 'study') installImported(lines, source, lines[0].name.replace(/ · 主谱$/, ''))
    else installStudy(lines, source)
    notify('已导入棋谱')
  }
  async function readFile(selected?: File) {
    if (!selected) return
    try {
      const text = await decodeSgfFile(selected)
      const lines = importSgf(text)
      if (mode === 'study') installImported(lines, text, selected.name)
      else installStudy(lines, selected)
      notify('已导入 ' + selected.name)
    } catch (error) { notify(error instanceof Error ? error.message : '无法读取棋谱') }
  }
  function recordSgf() {
    const comments = earlierComments(line?.comments ?? (room ? {} : session.comments), branch ? cursor : game.steps.length)
    return activeStudy && !branch ? activeStudy.original : exportSgf(branch ?? game, metadata, comments)
  }
  function exportFile() {
    downloadSgf(recordSgf(), '手谈-' + game.config.size + '路' + (branch ? '-分支' : ''))
  }
  const exportPng = () => board.current?.exportPng('手谈-' + view.config.size + '路')
  async function copySgf(value: string | Blob) {
    const source = typeof value === 'string' ? value : await decodeSgfFile(new File([value], 'record.sgf'))
    try {
      await navigator.clipboard.writeText(source)
      notify('SGF 已复制')
    } catch { setModal({ kind: 'copy-sgf', source }) }
  }
  async function submitSettings(next: NewSettings) {
    if (modal?.kind !== 'new') return
    if (modal.mode === 'online') {
      if (await online.enter('create', next)) { setSettings(next); clearView(); closeModal() }
      return
    }
    const selected = modal.mode
    const source = modal.source ? { ...modal.source, game: resumePlay(modal.source.game), comments: earlierComments(modal.source.comments, modal.source.game.steps.length) } : undefined
    const created = newSession(selected, next, source)
    setSessions(previous => ({ ...previous, [selected]: created }))
    if (selected === 'local' || source) setStudy(null)
    setSettings(next)
    setMode(selected)
    playback.pause()
    setResultSession(null)
    setAiPaused(false)
    clearView()
    closeModal()
    unlockAudio()
    if (!prefs.muted) playSound('start')
  }

  async function shareRoom() {
    if (!room) return
    const link = new URL('/room/' + room.code, location.href).href
    try {
      if (!navigator.clipboard) throw new Error()
      await navigator.clipboard.writeText(link)
      notify('邀请链接已复制')
    } catch { setModal({ kind: 'invite', link }) }
  }

  const status = (() => {
    if (branch) return branch.phase === 'scoring' ? '分支已双虚手，可悔棋或返回实战' : '分支试下 · ' + colorName(view.position.toPlay) + '行棋'
    if (!live) return '复盘中 · 第 ' + cursor + (game.moves.length === game.steps.length ? ' 手' : ' 节点')
    if (room && !online.connected) return '联机断开，正在重新连接'
    if (room && !ready) return '等待另一位棋手加入'
    if (game.outcome) return resultLabel(game.outcome)
    if (activeStudy) return '棋谱预览 · 可分支试下或续弈'
    if (game.phase === 'scoring') return '点目中 · 点击棋块标记死活，空点可设为中立'
    if (isAiTurn) return aiPaused ? 'AI 思考已停止' : 'AI 正在思考'
    if (room && viewer !== 'spectator' && (viewer === BLACK ? room.white : room.black)?.online === false) {
      return '对手离线 · ' + colorName(turn) + '行棋'
    }
    return colorName(turn) + '行棋'
  })()
  const boardMode = branch?.phase === 'play' || (live && canPlay) ? 'play'
    : live && game.phase === 'scoring' && canAct && !activeStudy ? 'scoring' : 'look'
  const shownHint = hint?.game === view ? hint.point : null
  const players = ([BLACK, WHITE] as const).map(color => {
    const info = color === BLACK ? room?.black : room?.white
    const ai = mode === 'ai' && color !== session.human
    const localName = color === BLACK ? metadata.blackName : metadata.whiteName
    const display = room ? info?.name ?? '等待棋手' : localName ?? colorName(color)
    const detail = room ? !info ? '' : viewer === color ? '你' : info.online ? '在线' : '离线'
      : ai ? DIFFICULTY[session.difficulty] : ''
    return <PlayerCard key={color} color={color} name={display} detail={detail} muted={prefs.muted} captured={game.position.prisoners[color]}
      active={ready && game.phase === 'play' && turn === color} clock={clock} time={time} />
  })
  const proposal = room?.proposal
  const canAnswer = Boolean(proposal && viewer && viewer !== 'spectator' && proposal.from !== viewer && online.connected)
  const confirmed = room && viewer && viewer !== 'spectator' ? room.confirmed.includes(viewer) : false
  const allowNormalActions = live && !activeStudy && canAct && game.phase === 'play'
  const nextDialog = () => { if (mode !== 'study' && mode !== 'academy') setModal({ kind: 'new', mode }) }
  const resultOpen = modal === null && resultSession === sessionId && Boolean(game.outcome) && !learning && !activeStudy && hasBoard
  const boardSettings = { prefs, fullscreen: fullscreen.active, toggleFullscreen: () => { if (hasBoard) void fullscreen.toggle() } }
  const openFile = () => file.current?.click()
  function loadSaved(entry: HistoryEntry) {
    try { installStudy(openHistory(entry), entry.sgf) }
    catch (error) { notify(error instanceof Error ? error.message : '棋谱无法打开') }
  }


  return <div className="app-shell" ref={fullscreen.root} data-fullscreen={fullscreen.active}>
    <Navigation mode={mode} setMode={changeMode} prefs={prefs} update={updatePrefs}
      showHistory={showHistory} showHelp={() => setModal({ kind: 'help' })} hasBoard={hasBoard}
      fullscreen={fullscreen.active} toggleFullscreen={boardSettings.toggleFullscreen} />
    <input ref={file} className="sr-only" tabIndex={-1} type="file" accept=".sgf,application/x-go-sgf"
      aria-label="选择 SGF 文件" onChange={event => {
        const chosen = event.target.files?.[0]
        event.target.value = ''
        void readFile(chosen)
      }} />
    {mode === 'study' ? <StudyCenter key={studyVisit} board={boardSettings} progress={progress} updateProgress={updateProgress}
      target={studyTarget} imported={imported} importFile={openFile} paste={() => setModal({ kind: 'paste', destination: 'study' })}
      copy={source => { void copySgf(source) }} notify={notify}
      continueGame={(selected, source) => setModal({ kind: 'new', mode: selected, source })} />
      : mode === 'academy' ? <AcademyView board={boardSettings} progress={progress} updateProgress={updateProgress} openStudy={openStudy} />
      : mode === 'online' && !room ? <Lobby key={online.code} rooms={online.lobby} connected={online.connected} busy={online.pending}
      requested={online.code} name={name} rename={next => { setName(next); localStorage.setItem(NAME_KEY, next); notify('昵称已保存') }}
      create={nextDialog} join={(code, spectate) => { void online.enter('join', { code, spectate }).then(ok => { if (ok) clearView() }) }}
      match={size => { void online.enter('match', { ...settings, config: { ...settings.config, size } }).then(ok => { if (ok) clearView() }) }} />
      : <main className="stage">
        <section className="board-section" aria-label="围棋对局">
          {room && !fullscreen.active && <div className="room-bar">
            <button className="room-back" onClick={() => { online.leave(); playback.pause(); clearView() }}><ArrowLeft size={15} /> 返回大厅</button>
            <button className="room-code" aria-label={'复制房间码 ' + room.code} onClick={() => {
              void (async () => {
                try { await navigator.clipboard.writeText(room.code); notify('房间码已复制') }
                catch { setModal({ kind: 'invite', link: new URL('/room/' + room.code, location.href).href }) }
              })()
            }}><Link2 size={14} /> {room.code}</button>
            <span className="connection"><i data-online={online.connected} />{online.connected ? '联机已连接' : '重连中'}</span>
          </div>}
          {fullscreen.active && <div className="immersion-top immersion-players">{players}
            <span aria-label={'当前第 ' + view.moves.length + ' 手'}>{view.moves.length} 手</span></div>}
          <GoBoard ref={board} game={view} material={prefs.material} theme={prefs.theme} coordinates={prefs.coordinates}
            numbers={prefs.numbers} mode={boardMode} influence={influence} hint={shownHint} onPoint={onPoint} legal={legal}
            showAtari={prefs.showAtari} pendingPoint={activePending} />
          <div className="board-footer">
            <div className="stage-status" aria-live="polite"><i data-thinking={activeAi && live} /> <span>{status}</span></div>
            {activePending !== null && <div className="confirm-placement">
              <button onClick={() => setPending(null)}>取消</button>
              <button className="primary" onClick={() => { setPending(null); playPoint(activePending) }}>确认落子 {pointName(activePending, view.config.size)}</button>
            </div>}
            {!fullscreen.active && <div className="board-options"><span>{MATERIAL_NAMES[prefs.material]}</span>
              <button className="icon-button" title="切换棋盘坐标" aria-label="切换棋盘坐标" aria-pressed={prefs.coordinates}
                onClick={() => updatePrefs({ coordinates: !prefs.coordinates })}><Focus size={16} /></button>
              <FullscreenButton active={false} toggle={boardSettings.toggleFullscreen} /></div>}
          </div>
          {influence && <p className="influence-result" role="status">
            <Map size={15} /> 形势估计 · {Math.abs(influence.lead) < 0.05 ? '双方接近' : colorName(influence.lead > 0 ? BLACK : WHITE) + '约领先 ' + LEAD.format(Math.abs(influence.lead)) + ' 目'}
          </p>}
          {fullscreen.active && <div className="immersion-controls">
            <button disabled={branch ? branch.phase !== 'play' : !live || !canPlay} onClick={() => playPoint(null)}>虚手</button>
            <button disabled={branch ? branch.steps.length <= cursor : !allowNormalActions || !game.steps.length || Boolean(proposal)} onClick={applyUndo}>悔棋</button>
            <button aria-pressed={heat} onClick={() => setHeat(value => !value)}>形势判断</button>
            {mode !== 'online' && <button disabled={!canHint || hintBusy} onClick={() => { void requestHint() }}>AI 提示</button>}
            <button aria-label="上一手" title="上一手" disabled={!cursor || Boolean(branch)} onClick={() => { playback.pause(); select(cursor - 1) }}><ChevronLeft size={16} /></button>
            <button aria-label={playback.playing ? '暂停打谱' : '自动播放'} disabled={!game.steps.length || Boolean(branch)} onClick={playback.toggle}>{playback.playing ? <Pause size={16} /> : <Play size={16} />}</button>
            <button aria-label="下一手" title="下一手" disabled={cursor >= game.steps.length || Boolean(branch)} onClick={() => { playback.pause(); select(cursor + 1) }}><ChevronRight size={16} /></button>
            {branch && <button onClick={() => { setBranch(null); setReview(null) }}>返回实战</button>}
            {game.phase === 'scoring' && live && canAct && !activeStudy && <button disabled={confirmed} onClick={scoringConfirm}>确认点目</button>}
            <FullscreenButton active toggle={boardSettings.toggleFullscreen} label />
          </div>}
        </section>
        <aside className="rail" aria-label="对局操作与记录">
          <div className="rail-heading"><h2>{activeStudy ? '棋谱复盘' : mode === 'ai' ? '人机对弈' : mode === 'online' ? '双人联机' : '本地打谱'}</h2>
            <span className="status-label"><i /> {game.phase === 'finished' ? '已结束' : game.phase === 'scoring' ? '点目中' : activeStudy ? '复盘' : '对局'}</span></div>
          {!fullscreen.active && <div className="players">{players}</div>}
          {proposal && <div className="notice panel">
            <strong>{colorName(proposal.from)}{proposal.kind === 'undo' ? '申请悔棋' : '请求' + OPTIONS[proposal.kind]}{proposal.kind === 'rematch' && proposal.swap ? '（互换黑白）' : ''}</strong>
            {canAnswer ? <div className="notice-actions">
              <button onClick={() => { void roomAction({ kind: 'answer', accept: false }) }}>拒绝</button>
              <button className="primary" onClick={() => { void roomAction({ kind: 'answer', accept: true }) }}>同意</button>
            </div> : <small>等待对方回应</small>}
          </div>}
          {score && live && !activeStudy && <section className="notice panel score-box">
            <div className="score-values">
              <span><StoneIcon color={BLACK} /> 黑 <strong>{SCORE.format(score.black)}</strong></span>
              <span><StoneIcon color={WHITE} /> 白 <strong>{SCORE.format(score.white)}</strong></span>
            </div>
            {game.phase === 'scoring' ? <>
              <small>黑围空 {score.blackTerritory} · 白围空 {score.whiteTerritory} · 白贴 {score.komi}
                {room ? ' · 已确认 ' + room.confirmed.length + '/2' : ''}</small>
              {canAct && <div className="notice-actions">
                <button disabled={Boolean(proposal)} onClick={scoringResume}>恢复行棋</button>
                <button className="primary" disabled={confirmed} onClick={scoringConfirm}><Check size={15} /> {confirmed ? '等待对手确认' : '确认点目'}</button>
              </div>}
            </> : <small>{game.outcome && resultLabel(game.outcome)}</small>}
          </section>}
          <div className="actions">
            <div className="action-grid">
              <Action icon={<Hand size={16} />} disabled={branch ? branch.phase !== 'play' : !live || !canPlay} onClick={() => playPoint(null)}>虚手</Action>
              <Action icon={<RotateCcw size={16} />} disabled={branch ? branch.steps.length <= cursor : !allowNormalActions || !game.steps.length || Boolean(proposal)} onClick={applyUndo}>悔棋</Action>
              <Action icon={<Map size={16} />} active={heat} onClick={() => setHeat(previous => !previous)}>形势判断</Action>
              <Action icon={<ScanLine size={16} />} disabled={!allowNormalActions || Boolean(proposal)} onClick={enterScoring}>申请点目</Action>
              <Action icon={<Flag size={16} />} disabled={!live || !canAct || Boolean(activeStudy) || game.phase === 'finished'} onClick={() => setModal({ kind: 'resign' })}>认输</Action>
              {mode !== 'online' && <Action icon={<Sparkles size={16} />} disabled={!canHint || hintBusy} onClick={() => { void requestHint() }}>{hintBusy ? '搜索中…' : 'AI 提示'}</Action>}
              {mode === 'online' && <Action icon={<Link2 size={16} />} onClick={() => { void shareRoom() }}>邀请好友</Action>}
            </div>
            {mode !== 'online' ? <div className="new-actions">
              <button className="primary new-game" onClick={nextDialog}><Plus size={17} /> 新开一局</button>
              {isAiTurn && <button onClick={() => setAiPaused(previous => !previous)}>{aiPaused ? '继续思考' : '停止思考'}</button>}
            </div> : game.phase === 'finished' && viewer !== 'spectator' && <div className="new-actions">
              <button className="primary new-game" disabled={!canAct || Boolean(proposal)} onClick={() => setModal({ kind: 'rematch' })}><RotateCcw size={16} /> 再来一局</button>
            </div>}
          </div>
          <PlayPanel tab={tab} setTab={setTab} game={game} cursor={cursor} live={live} branch={Boolean(branch)}
            canBranch={game.steps.length > 0 || Boolean(activeStudy)} select={select} fork={fork} exit={() => { setBranch(null); setReview(null) }}
            metadata={`${RULES[game.config.rules]} · 贴目 ${game.config.komi} · ${game.config.size}×${game.config.size}${game.config.handicap ? ' · 让 ' + game.config.handicap + ' 子' : ''}`} playback={playback}
            comments={(line?.comments ?? (room ? {} : session.comments))[cursor]} variants={activeStudy && activeStudy.lines.length > 1 ? {
              label: '棋谱变化', value: activeStudy.index, options: activeStudy.lines.map(item => item.name),
              select: index => { playback.pause(); setStudy({ ...activeStudy, index }); clearView(); setReview(activeStudy.lines[index].game.steps.length ? 0 : null) },
            } : undefined}
            continueGame={line ? selected => setModal({ kind: 'new', mode: selected, source: { ...line, game: view } }) : undefined}
            importFile={openFile} exportFile={exportFile} exportPng={exportPng} paste={() => setModal({ kind: 'paste', destination: 'local' })}
            copy={() => { void copySgf(recordSgf()) }} share={room ? () => { void shareRoom() } : undefined}
            messages={room?.chat} send={room ? online.chat : undefined} />
        </aside>
      </main>}
    {modal?.kind === 'new' && <NewGameDialog mode={modal.mode} defaults={settings} locked={modal.source?.game.config}
      pending={online.pending} close={closeModal} submit={submitSettings} />}
    {modal?.kind === 'history' && <HistoryDialog entries={historyEntries} progress={progress} close={closeModal} open={loadSaved}
      remove={id => { try { setHistoryEntries(deleteHistory(id)) } catch { notify('无法删除历史记录') } }}
      save={entry => downloadSgf(entry.sgf, '手谈-' + entry.size + '路-' + entry.date)} importFile={openFile} />}
    {modal?.kind === 'paste' && <PasteSgfDialog close={closeModal} defaultDestination={modal.destination} submit={pasteSgf} />}
    {modal?.kind === 'copy-sgf' && <Modal title="复制 SGF" close={closeModal} wide>
      <label className="copy-sgf">选中文本后复制<textarea autoFocus aria-label="SGF 文本" rows={7} readOnly value={modal.source}
        onFocus={event => event.currentTarget.select()} /></label>
      <div className="modal-actions"><button className="primary" onClick={closeModal}>完成</button></div>
    </Modal>}
    {resultOpen && <ResultDialog game={game} score={score} online={inRoom} close={() => setResultSession(null)}
      review={() => { setResultSession(null); setTab('review'); if (game.steps.length > 0) select(game.steps.length - 1) }}
      save={exportFile} exportPng={exportPng} again={inRoom ? canAct && !proposal ? () => {
        setResultSession(null); setModal({ kind: 'rematch' })
      } : undefined : () => { setResultSession(null); nextDialog() }} />}
    {modal?.kind === 'help' && <HelpDialog close={closeModal} />}
    {modal?.kind === 'resign' && <Modal title="确认认输" close={closeModal}>
      <p className="dialog-copy">{room ? '你' : mode === 'ai' ? '你' : colorName(turn)}认输后，这盘棋将结束。</p>
      <div className="modal-actions"><button onClick={closeModal}>取消</button><button className="primary" onClick={() => {
        if (room) void roomAction({ kind: 'resign' })
        else localChange(endGame(game, mode === 'ai' ? session.human : turn, 'resign'))
        closeModal()
      }}>确认认输</button></div>
    </Modal>}
    {modal?.kind === 'rematch' && <Modal title="再来一局" close={closeModal}>
      <p className="dialog-copy">沿用当前房间的棋盘、规则和用时。对方同意后开始。</p>
      <div className="modal-actions">
        <button onClick={() => { void roomAction({ kind: 'propose', proposal: 'rematch', swap: true }); closeModal() }}>互换黑白</button>
        <button className="primary" onClick={() => { void roomAction({ kind: 'propose', proposal: 'rematch' }); closeModal() }}>原执色再战</button>
      </div>
    </Modal>}
    {modal?.kind === 'invite' && <Modal title="房间邀请链接" close={closeModal}>
      <p className="dialog-copy">复制链接发给弈友。</p>
      <input className="invite-input" aria-label="邀请链接" readOnly value={modal.link} onFocus={event => event.currentTarget.select()} />
      <div className="modal-actions"><button className="primary" onClick={closeModal}>完成</button></div>
    </Modal>}
    {message && <div className="toast" role="status"><CircleDot size={16} /><span>{message.text}</span>
      <button className="icon-button" aria-label="关闭提示" onClick={() => setMessage(null)}><X size={16} /></button>
    </div>}
  </div>
}

function Action({ icon, children, onClick, disabled, active }: {
  icon: ReactNode; children: ReactNode; onClick: () => void; disabled?: boolean; active?: boolean
}) {
  return <button className="game-action" onClick={onClick} disabled={disabled} aria-pressed={active}>{icon}<span>{children}</span></button>
}
