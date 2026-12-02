import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { io } from 'socket.io-client'
import type { Socket } from 'socket.io-client'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { BLACK, DEFAULT_CONFIG, WHITE } from '@shudan/go-engine'
import type { ClientEvents, RoomAction, RoomSettings, RoomSnapshot, ServerEvents } from '@shudan/go-engine'
import { createShudanServer } from '../src/index.js'

type Client = Socket<ServerEvents, ClientEvents> & { state: RoomSnapshot }
const options: RoomSettings = { config: { ...DEFAULT_CONFIG, size: 9 }, time: 'none', color: 'black', public: true }
let service: ReturnType<typeof createShudanServer>
let clients: Client[]
let base: string
let now: number

beforeEach(async () => {
  now = 0
  clients = []
  service = createShudanServer({ now: () => now })
  service.server.listen(0, '127.0.0.1')
  await once(service.server, 'listening')
  const address = service.server.address()
  if (!address || typeof address === 'string') throw new Error('Missing test port')
  base = 'http://127.0.0.1:' + address.port
})
afterEach(async () => {
  for (const socket of clients) socket.disconnect()
  await service.close()
})

async function connect(name: string, playerId = randomUUID()) {
  const socket = io(base, { transports: ['websocket'], auth: { name, playerId }, reconnection: false }) as Client
  clients.push(socket)
  socket.on('room:state', state => { socket.state = state })
  await new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject) })
  return socket
}
async function pair(time: RoomSettings['time'] = 'none') {
  const [black, white] = await Promise.all([connect('黑'), connect('白')])
  const created = await black.emitWithAck('room:create', { ...options, time })
  if (!created.ok) throw new Error(created.error)
  const code = created.data.code
  const joined = await white.emitWithAck('room:join', { code })
  if (!joined.ok) throw new Error(joined.error)
  return { black, white, code }
}
async function waitFor(socket: Client, predicate: (state: RoomSnapshot) => boolean) {
  if (socket.state && predicate(socket.state)) return socket.state
  return new Promise<RoomSnapshot>((resolve, reject) => {
    function listener(state: RoomSnapshot) {
      if (!predicate(state)) return
      clearTimeout(timer)
      socket.off('room:state', listener)
      resolve(state)
    }
    const timer = setTimeout(() => {
      socket.off('room:state', listener)
      reject(new Error('Timed out waiting for room state'))
    }, 2000)
    socket.on('room:state', listener)
  })
}
const action = (socket: Client, move: RoomAction, revision = socket.state.revision) =>
  socket.timeout(2000).emitWithAck('room:action', { revision, action: move })
async function sync(from: Client, to: Client, operation: RoomAction) {
  expect(await action(from, operation)).toMatchObject({ ok: true })
  await waitFor(to, state => state.revision === from.state.revision)
}

it('提供健康检查、创建/加入、公开大厅、观战和服务端权威落子', async () => {
  const health = await fetch(base + '/api/health')
  expect(await health.json()).toEqual({ ok: true, service: 'shudan' })
  const { black, white, code } = await pair()
  expect(code).toMatch(/^[A-Z2-9]{6}$/)
  expect(white.state.role).toBe(WHITE)
  expect(await white.emitWithAck('room:list')).toMatchObject({ data: [{ code, status: 'play' }] })
  const visitor = await connect('观战')
  await visitor.emitWithAck('room:join', { code, spectate: true })
  expect(visitor.state.role).toBe('spectator')
  expect(await action(visitor, { kind: 'play', point: 0 })).toMatchObject({ ok: false })
  expect(await action(white, { kind: 'play', point: 0 })).toMatchObject({ ok: false, error: '还未轮到这一方' })
  await sync(black, white, { kind: 'play', point: 0 })
  expect(await action(white, { kind: 'play', point: 0 })).toMatchObject({ ok: false, error: '此处已有棋子' })
  expect(await action(white, { kind: 'play', point: 1 }, 0)).toMatchObject({ ok: false })
  expect(white.state.moves).toMatchObject([{ point: 0, color: BLACK }])
})

it('处理悔棋拒绝及同意、双虚手、死子同步、双方确认和互换黑白再战', async () => {
  const { black, white } = await pair()
  await sync(black, white, { kind: 'play', point: 0 })
  await sync(black, white, { kind: 'propose', proposal: 'undo' })
  await sync(white, black, { kind: 'answer', accept: false })
  expect(black.state.moves).toHaveLength(1)
  await sync(black, white, { kind: 'propose', proposal: 'undo' })
  await sync(white, black, { kind: 'answer', accept: true })
  expect(black.state.moves).toHaveLength(0)
  await sync(black, white, { kind: 'play', point: 0 })
  await sync(white, black, { kind: 'play', point: null })
  await sync(black, white, { kind: 'play', point: null })
  expect(white.state.phase).toBe('scoring')
  await sync(white, black, { kind: 'confirm' })
  await sync(black, white, { kind: 'dead', point: 0 })
  expect(white.state.confirmed).toEqual([])
  expect(white.state.dead).toEqual([0])
  await sync(white, black, { kind: 'confirm' })
  await sync(black, white, { kind: 'confirm' })
  expect(white.state.outcome).toMatchObject({ winner: WHITE, reason: 'score' })
  const gameId = white.state.gameId
  await sync(black, white, { kind: 'propose', proposal: 'rematch', swap: true })
  await sync(white, black, { kind: 'answer', accept: true })
  expect(white.state.gameId).not.toBe(gameId)
  expect(white.state.role).toBe(BLACK)
  expect(white.state.moves).toEqual([])
})

it('仅凭同一身份重连恢复原座位，私房不公开，聊天同步', async () => {
  const id = randomUUID()
  const black = await connect('原棋手', id)
  const created = await black.emitWithAck('room:create', { ...options, public: false })
  if (!created.ok) throw new Error(created.error)
  const { code } = created.data
  const white = await connect('对手')
  await white.emitWithAck('room:join', { code })
  await sync(black, white, { kind: 'play', point: 0 })
  black.disconnect()
  await waitFor(white, state => state.black?.online === false)
  const visitor = await connect('旁观')
  await visitor.emitWithAck('room:join', { code })
  expect(visitor.state.role).toBe('spectator')
  const restored = await connect('原棋手', id)
  const reply = await restored.emitWithAck('room:join', { code })
  expect(reply).toMatchObject({ data: { role: BLACK, moves: [{ point: 0 }] } })
  expect(await restored.emitWithAck('room:list')).toEqual({ ok: true, data: [] })
  await restored.emitWithAck('room:chat', { text: '请多指教' })
  expect((await waitFor(white, state => state.chat.length > 0)).chat[0]).toMatchObject({ text: '请多指教', name: '原棋手' })
})

it('按棋盘大小匹配；超时由服务端裁定并拒绝过期落子', async () => {
  const [first, otherSize, second] = await Promise.all([connect('一'), connect('另一尺寸'), connect('二')])
  const matched = await first.emitWithAck('room:match', { ...options, time: 'fast' })
  const separate = await otherSize.emitWithAck('room:match', { ...options, config: { ...options.config, size: 13 } })
  const joined = await second.emitWithAck('room:match', { ...options, time: 'fast' })
  if (!matched.ok || !separate.ok || !joined.ok) throw new Error('Match failed')
  expect(matched.data.code).toBe(joined.data.code)
  expect(matched.data.code).not.toBe(separate.data.code)
  const black = joined.data.role === BLACK ? second : first
  const white = black === second ? first : second
  await waitFor(black, state => state.black !== null && state.white !== null)
  now = 360_000
  expect(await action(black, { kind: 'play', point: 0 })).toMatchObject({ ok: false })
  const state = await waitFor(white, position => position.phase === 'finished')
  expect(state.outcome).toEqual({ winner: WHITE, reason: 'timeout' })
  expect(state.clock?.clocks.black.periods).toBe(0)
})

it('点目协商可恢复实战，并可认输', async () => {
  const { black, white } = await pair()
  await sync(black, white, { kind: 'propose', proposal: 'scoring' })
  await sync(white, black, { kind: 'answer', accept: true })
  expect(black.state.phase).toBe('scoring')
  await sync(white, black, { kind: 'propose', proposal: 'resume' })
  await sync(black, white, { kind: 'answer', accept: true })
  expect(white.state.phase).toBe('play')
  await sync(black, white, { kind: 'resign' })
  expect(white.state.outcome).toEqual({ winner: WHITE, reason: 'resign' })
})

