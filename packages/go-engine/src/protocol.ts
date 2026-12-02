import type { ClockState } from './clock.js'
import type { Color, GameConfig, Move, Outcome, Phase, Setup, TimePreset } from './types.js'

export type ColorChoice = 'black' | 'white' | 'random'
export interface RoomSettings {
  config: GameConfig
  time: TimePreset
  color: ColorChoice
  public: boolean
}
export interface RoomSummary {
  code: string
  size: GameConfig['size']
  rules: GameConfig['rules']
  time: TimePreset
  names: string[]
  status: 'waiting' | Phase
  spectators: number
}
export interface RoomPlayer { name: string; online: boolean }
export interface RoomChat { id: number; name: string; text: string; time: number }
export type Proposal = { kind: 'undo' | 'scoring' | 'resume' | 'rematch'; from: Color; swap?: boolean }
export interface ClockView { clocks: ClockState; running: Color | null }
export interface RoomSnapshot {
  code: string
  gameId: string
  revision: number
  public: boolean
  config: GameConfig
  time: TimePreset
  setup: Setup
  moves: Move[]
  phase: Phase
  outcome: Outcome | null
  dead: number[]
  neutral: number[]
  black: RoomPlayer | null
  white: RoomPlayer | null
  role: Color | 'spectator'
  spectators: number
  proposal: Proposal | null
  confirmed: Color[]
  clock: ClockView | null
  chat: RoomChat[]
}
export type RoomAction = { kind: 'play'; point: number | null }
  | { kind: 'dead' | 'neutral'; point: number }
  | { kind: 'propose'; proposal: Proposal['kind']; swap?: boolean }
  | { kind: 'answer'; accept: boolean }
  | { kind: 'confirm' | 'resign' }
export type Reply<T = void> = { ok: true; data: T } | { ok: false; error: string }
export type Ack<T = void> = (reply: Reply<T>) => void
export interface ClientEvents {
  'room:create': (options: RoomSettings, ack: Ack<RoomSnapshot>) => void
  'room:join': (options: { code: string; spectate?: boolean }, ack: Ack<RoomSnapshot>) => void
  'room:leave': (ack: Ack) => void
  'room:match': (options: RoomSettings, ack: Ack<RoomSnapshot>) => void
  'room:list': (ack: Ack<RoomSummary[]>) => void
  'room:action': (message: { revision: number; action: RoomAction }, ack: Ack) => void
  'room:chat': (message: { text: string }, ack: Ack) => void
}
export interface ServerEvents {
  'room:state': (state: RoomSnapshot) => void
  'room:lobby': (rooms: RoomSummary[]) => void
}
export const MOVE_ERRORS = {
  phase: '当前阶段不能落子', turn: '还未轮到这一方', point: '落点超出棋盘',
  occupied: '此处已有棋子', ko: '打劫须先在别处应手', superko: '全局同形禁手', suicide: '这一手会自杀',
} as const

