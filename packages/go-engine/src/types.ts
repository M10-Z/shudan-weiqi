export const EMPTY = 0
export const BLACK = 1
export const WHITE = 2
export type Color = typeof BLACK | typeof WHITE
export type BoardSize = 9 | 13 | 19
export type Rules = 'chinese' | 'japanese'
export type Phase = 'play' | 'scoring' | 'finished'
export type TimePreset = 'none' | 'fast' | 'standard' | 'slow'
export type TimeControl = { mainMs: number; periods: number; periodMs: number }
export const TIME_CONTROLS: Readonly<Record<TimePreset, TimeControl | null>> = {
  none: null,
  fast: { mainMs: 300_000, periods: 3, periodMs: 20_000 },
  standard: { mainMs: 900_000, periods: 3, periodMs: 30_000 },
  slow: { mainMs: 1_800_000, periods: 5, periodMs: 30_000 },
}
export const BOARD_SIZES = [9, 13, 19] as const
export const other = (color: Color): Color => color === BLACK ? WHITE : BLACK
export const defaultKomi = (rules: Rules) => rules === 'chinese' ? 7.5 : 6.5

export interface GameConfig {
  size: BoardSize
  rules: Rules
  komi: number
  handicap: number
}
export const DEFAULT_CONFIG: GameConfig = { size: 19, rules: 'chinese', komi: 7.5, handicap: 0 }
export function isGameConfig(value: unknown): value is GameConfig {
  if (!value || typeof value !== 'object') return false
  const { size, rules, komi, handicap } = value as GameConfig
  return BOARD_SIZES.includes(size) && (rules === 'chinese' || rules === 'japanese')
    && Number.isFinite(komi)
    && (handicap === 0 || Number.isInteger(handicap) && handicap >= 2 && handicap <= 9)
}

export interface Setup {
  black: number[]
  white: number[]
  toPlay: Color
}
export type Move = { point: number | null; color: Color; captures: number[] }
export type PositionEdit = { black: number[]; white: number[]; clear: number[]; toPlay?: Color }
export type ReplayStep = { point: number | null; color?: Color }
  | { edit: PositionEdit }
export interface Position {
  board: Uint8Array
  hash: bigint
  ko: number | null
  toPlay: Color
  prisoners: [number, number, number]
  passes: number
}
export type Outcome = { winner: Color | null; reason: 'score' | 'resign' | 'timeout' | 'record'; margin?: number }
export interface Score {
  black: number
  white: number
  blackStones: number
  whiteStones: number
  blackTerritory: number
  whiteTerritory: number
  blackPrisoners: number
  whitePrisoners: number
  neutral: number
  komi: number
  margin: number
  winner: Color | null
}
export type MoveError = 'phase' | 'turn' | 'point' | 'occupied' | 'ko' | 'superko' | 'suicide'
