import { advanceClocks, createGame, DEFAULT_CONFIG, importSgf, newClocks, TIME_CONTROLS } from '@shudan/go-engine'
import type { ClockView, Color, Game, GameConfig, Outcome, SgfLine, SgfMetadata, TimePreset } from '@shudan/go-engine'
import type { Difficulty } from './ai/search'

export type Mode = 'ai' | 'online' | 'local'
export type NavMode = Mode | 'study' | 'academy'
export type Choice = 'black' | 'white' | 'random'
export const MODES: Record<Mode, string> = { ai: '人机对弈', online: '双人联机', local: '本地打谱' }
export const NAV_MODES: Record<NavMode, string> = {
  ai: '人机对弈',
  online: '双人联机',
  local: '本地打谱',
  study: '棋谱研习',
  academy: '围棋教学',
}
export const RULES = { chinese: '中国规则', japanese: '日韩规则' } as const
export const TIME_NAMES: Record<TimePreset, string> = {
  none: '不限时',
  fast: '快棋 · 5m + 3×20s',
  standard: '标准 · 15m + 3×30s',
  slow: '慢棋 · 30m + 5×30s',
}
export const colorName = (color: Color) => color === 1 ? '黑棋' : '白棋'
export const resultLabel = (result: Outcome) => {
  if (!result.winner) return '和棋'
  const ending = result.reason === 'resign' ? '中盘胜' : result.reason === 'timeout' ? '超时胜'
    : result.margin !== undefined ? '胜 ' + new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 }).format(result.margin) + ' 目' : '胜'
  return colorName(result.winner) + ending
}
export const handicapKomi = (rules: GameConfig['rules'], handicap: number) =>
  handicap ? 0.5 : rules === 'chinese' ? 7.5 : 6.5

export interface NewSettings { config: GameConfig; time: TimePreset; color: Choice; difficulty: Difficulty; public: boolean }
export const INITIAL_SETTINGS: NewSettings = { config: DEFAULT_CONFIG, time: 'none', color: 'black', difficulty: 'easy', public: false }
export interface Session {
  id: string
  mode: 'ai' | 'local'
  game: Game
  human: Color
  difficulty: Difficulty
  time: TimePreset
  clock: (ClockView & { since: number }) | null
  metadata: SgfMetadata
  comments: Record<number, string>
}
export function newSession(mode: Session['mode'], settings = INITIAL_SETTINGS, record?: SgfLine): Session {
  const human = settings.color === 'black' ? 1 : settings.color === 'white' ? 2 : Math.random() < 0.5 ? 1 : 2
  const game = record?.game ?? createGame(settings.config)
  const control = TIME_CONTROLS[settings.time]
  return {
    id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
    mode,
    game,
    human,
    difficulty: settings.difficulty,
    time: settings.time,
    clock: control ? { clocks: newClocks(control), running: game.phase === 'play' ? game.position.toPlay : null, since: performance.now() } : null,
    metadata: record?.metadata ?? {},
    comments: record?.comments ?? {},
  }
}
export function updateSession(session: Session, game: Game, completeTurn = false, at = performance.now()): Session {
  const control = TIME_CONTROLS[session.time]
  const before = session.clock
  if (!control || !before) return { ...session, game }
  const clocks = before.running ? advanceClocks(before.clocks, before.running, at - before.since, control, completeTurn) : before.clocks
  return { ...session, game, clock: { clocks, running: game.phase === 'play' ? game.position.toPlay : null, since: at } }
}

export interface HistoryEntry {
  id: string
  date: number
  mode: Mode
  size: GameConfig['size']
  result: string
  sgf: string
  won?: boolean | null
}
const HISTORY_KEY = 'shudan.history.v1'
export function getHistory(): HistoryEntry[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]')
    if (!Array.isArray(data)) return []
    return data.filter((item): item is HistoryEntry => item && typeof item.id === 'string' && typeof item.sgf === 'string'
      && typeof item.date === 'number' && Object.hasOwn(MODES, item.mode) && typeof item.result === 'string')
  } catch { return [] }
}
export function saveHistory(entry: HistoryEntry) {
  const existing = getHistory()
  if (existing.some(old => old.id === entry.id)) return
  localStorage.setItem(HISTORY_KEY, JSON.stringify([entry, ...existing].slice(0, 60)))
}
export function deleteHistory(id: string): HistoryEntry[] {
  const next = getHistory().filter(entry => entry.id !== id)
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
  return next
}
export function computeStats(entries: HistoryEntry[]) {
  let decided = 0
  let wins = 0
  const byMode: Record<Mode, number> = { ai: 0, online: 0, local: 0 }
  for (const entry of entries) {
    byMode[entry.mode]++
    if (typeof entry.won === 'boolean') {
      decided++
      if (entry.won) wins++
    }
  }
  return {
    total: entries.length,
    decided,
    wins,
    winRate: decided ? Math.round((wins / decided) * 100) : null,
    byMode,
  }
}
export function openHistory(entry: HistoryEntry) { return importSgf(entry.sgf) }
export function downloadSgf(sgf: string | Blob, filename = '手谈棋谱') {
  const url = URL.createObjectURL(typeof sgf === 'string' ? new Blob([sgf], { type: 'application/x-go-sgf;charset=utf-8' }) : sgf)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename + '.sgf'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
export async function decodeSgfFile(selected: File): Promise<string> {
  if (selected.size > 4_000_000) throw new Error('SGF 文件过大')
  const buffer = await selected.arrayBuffer()
  const utf8 = new TextDecoder().decode(buffer)
  const declared = /CA\[([^\]]+)\]/i.exec(utf8)?.[1]
  return declared && /^(gb2312|gbk|gb18030|big5|shift_jis|euc-kr)$/i.test(declared)
    ? new TextDecoder(declared).decode(buffer) : utf8
}
