import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import {
  BLACK, WHITE, DEFAULT_CONFIG, TIME_CONTROLS, createGame, isGameConfig, other,
} from '@shudan/go-engine'
import type {
  BoardSize, Color, Game, Proposal, RoomChat, RoomSettings, RoomSnapshot, RoomSummary,
} from '@shudan/go-engine'
import { ClockManager } from './clockManager.js'

interface Seat { playerId: string; name: string }
interface Visitor { playerId: string; name: string; spectator: boolean }
export function cleanName(value: unknown) {
  return (typeof value === 'string' ? [...value.trim()].slice(0, 18).join('') : '') || '弈友'
}
export function isRoomSettings(value: unknown): value is RoomSettings {
  if (!value || typeof value !== 'object') return false
  const options = value as RoomSettings
  return isGameConfig(options.config) && typeof options.time === 'string'
    && Object.hasOwn(TIME_CONTROLS, options.time) && ['black', 'white', 'random'].includes(options.color)
    && typeof options.public === 'boolean'
}
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const ROOM_CODE_PATTERN = /^[A-Z2-9]{6}$/

export class Room {
  game: Game
  gameId = randomUUID()
  revision = 0
  clock: ClockManager | null
  proposal: Proposal | null = null
  confirmed = new Set<Color>()
  seats: Record<Color, Seat | null> = { [BLACK]: null, [WHITE]: null }
  connections = new Map<string, Visitor>()
  chat: RoomChat[] = []
  touched = Date.now()

  constructor(
    readonly code: string, readonly settings: RoomSettings, readonly matching: boolean, readonly now: () => number,
  ) {
    this.game = createGame(settings.config)
    this.clock = this.newClock()
  }

  private newClock() {
    const control = TIME_CONTROLS[this.settings.time]
    return control ? new ClockManager(control, this.now) : null
  }

  get ready() { return Boolean(this.seats[BLACK] && this.seats[WHITE]) }
  get status() { return this.ready ? this.game.phase : 'waiting' as const }
  get spectators() { return new Set([...this.connections.values()].filter(v => v.spectator).map(v => v.playerId)).size }

  connect(socketId: string, seat: Seat, spectate: boolean) {
    const previouslyReady = this.ready
    let seatColor = this.colorOf(seat.playerId)
    const open = !this.seats[BLACK] ? BLACK : !this.seats[WHITE] ? WHITE : null
    if (!seatColor && !spectate && open) {
      const first = !this.seats[BLACK] && !this.seats[WHITE]
      const choice = this.settings.color
      seatColor = first ? (choice === 'black' ? BLACK : choice === 'white' ? WHITE : randomInt(2) ? BLACK : WHITE) : open
      this.seats[seatColor] = seat
    }
    if (!seatColor && !this.connections.has(socketId) && this.connections.size >= 100) throw new Error('房间观战人数已满')
    this.connections.set(socketId, { ...seat, spectator: seatColor === null })
    this.touched = Date.now()
    if (!previouslyReady && this.ready) this.clock?.start(this.game.position.toPlay)
  }

  disconnect(socketId: string, leave = false) {
    const visitor = this.connections.get(socketId)
    if (!visitor) return
    this.connections.delete(socketId)
    const color = this.colorOf(visitor.playerId)
    if (leave && !this.ready && color && !this.online(visitor.playerId)) this.seats[color] = null
    this.touched = Date.now()
  }

  colorOf(playerId: string): Color | null {
    if (this.seats[BLACK]?.playerId === playerId) return BLACK
    if (this.seats[WHITE]?.playerId === playerId) return WHITE
    return null
  }

  private online(id: string) { return [...this.connections.values()].some(v => v.playerId === id) }

  rematch(swap: boolean) {
    if (swap) [this.seats[BLACK], this.seats[WHITE]] = [this.seats[WHITE], this.seats[BLACK]]
    this.game = createGame(this.settings.config)
    this.gameId = randomUUID()
    this.clock = this.newClock()
    this.clock?.start(this.game.position.toPlay)
    this.proposal = null
    this.confirmed.clear()
  }

  summary(): RoomSummary {
    return {
      code: this.code, size: this.settings.config.size, rules: this.settings.config.rules, time: this.settings.time,
      names: [this.seats[BLACK]?.name, this.seats[WHITE]?.name].filter((name): name is string => Boolean(name)),
      status: this.status, spectators: this.spectators,
    }
  }

  snapshot(socketId: string): RoomSnapshot {
    const player = (color: Color) => {
      const seat = this.seats[color]
      return seat ? { name: seat.name, online: this.online(seat.playerId) } : null
    }
    const visitor = this.connections.get(socketId)
    return {
      code: this.code, gameId: this.gameId, revision: this.revision, public: this.settings.public,
      config: this.game.config, setup: this.game.setup, time: this.settings.time,
      moves: this.game.moves, phase: this.game.phase, outcome: this.game.outcome,
      dead: [...this.game.dead], neutral: [...this.game.neutral], black: player(BLACK), white: player(WHITE),
      role: visitor && !visitor.spectator ? this.colorOf(visitor.playerId) ?? 'spectator' : 'spectator',
      spectators: this.spectators, proposal: this.proposal, confirmed: [...this.confirmed],
      clock: this.clock?.view() ?? null, chat: this.chat,
    }
  }
}

export class RoomManager {
  rooms = new Map<string, Room>()
  memberships = new Map<string, Room>()

  constructor(readonly now: () => number = () => performance.now()) {}

  create(settings: RoomSettings, matching = false) {
    if (this.rooms.size >= 500) throw new Error('房间已满，请稍后再试')
    let code: string
    do { code = [...randomBytes(6)].map(byte => CODE_CHARS[byte % CODE_CHARS.length]).join('') }
    while (this.rooms.has(code))
    const room = new Room(code, settings, matching, this.now)
    this.rooms.set(code, room)
    return room
  }

  match(size: BoardSize, settings: RoomSettings, id: string) {
    const room = [...this.rooms.values()].find(candidate => candidate.matching && candidate.status === 'waiting'
      && candidate.settings.config.size === size && candidate.connections.size > 0 && !candidate.colorOf(id))
    return room ?? this.create({ ...settings, public: true,
      config: { ...DEFAULT_CONFIG, size }, color: 'random' }, true)
  }

  join(room: Room, socketId: string, player: Seat, spectate: boolean) {
    const former = this.memberships.get(socketId)
    room.connect(socketId, player, spectate)
    if (former && former !== room) former.disconnect(socketId, true)
    this.memberships.set(socketId, room)
    return former === room ? undefined : former
  }

  leave(socketId: string, explicit: boolean) {
    const room = this.memberships.get(socketId)
    room?.disconnect(socketId, explicit)
    this.memberships.delete(socketId)
    return room
  }

  lobby() {
    return [...this.rooms.values()].filter(room => room.settings.public && room.connections.size)
      .map(room => room.summary()).sort((a, b) => Number(b.status === 'waiting') - Number(a.status === 'waiting'))
  }

  prune() {
    for (const [key, room] of this.rooms) {
      if (!room.connections.size && Date.now() - room.touched > (room.ready ? 21_600_000 : 1_800_000)) {
        this.rooms.delete(key)
      }
    }
  }
}

export const isOther = (room: Room, color: Color) => room.proposal?.from === other(color)
