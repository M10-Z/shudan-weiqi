import type { Server } from 'socket.io'
import {
  MOVE_ERRORS, endGame, finishScoring, play, resumePlay, startScoring, toggleDead, toggleNeutral, undo,
} from '@shudan/go-engine'
import type { Ack, ClientEvents, Color, RoomAction, RoomSnapshot, ServerEvents } from '@shudan/go-engine'
import { cleanName, isOther, isRoomSettings, ROOM_CODE_PATTERN, RoomManager } from './roomManager.js'
import type { Room } from './roomManager.js'

type GoServer = Server<ClientEvents, ServerEvents>
const PLAYER_ID = /^[a-f0-9]{32}$|^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const CHATS_PER_WINDOW = 5
const CHAT_WINDOW_MS = 5000

function expire(room: Room, at = room.now()) {
  const loser = room.clock?.expired(at)
  if (!loser || room.game.phase !== 'play') return false
  room.clock?.pause(at)
  room.game = endGame(room.game, loser, 'timeout')
  room.proposal = null
  room.revision++
  return true
}

function act(room: Room, color: Color, action: RoomAction, at: number) {
  const game = room.game
  switch (action.kind) {
    case 'play': {
      const result = play(game, action.point, color)
      if (!result.ok) throw new Error(MOVE_ERRORS[result.error])
      room.game = result.game
      room.proposal = null
      room.clock?.pause(at, true)
      if (result.game.phase === 'play') room.clock?.start(result.game.position.toPlay, at)
      break
    }
    case 'propose': {
      if (room.proposal) throw new Error('已有协商等待回应')
      const valid = (action.proposal === 'undo' && game.phase === 'play' && game.moves.length > 0)
        || (action.proposal === 'scoring' && game.phase === 'play')
        || (action.proposal === 'resume' && game.phase === 'scoring')
        || (action.proposal === 'rematch' && game.phase === 'finished')
      if (!valid) throw new Error('当前阶段无法发起此协商')
      room.proposal = { kind: action.proposal, from: color, swap: action.swap === true }
      break
    }
    case 'answer': {
      if (!isOther(room, color) || typeof action.accept !== 'boolean') throw new Error('没有可回应的请求')
      const proposal = room.proposal!
      room.proposal = null
      if (!action.accept) break
      if (proposal.kind === 'rematch') room.rematch(Boolean(proposal.swap))
      if (proposal.kind === 'undo') {
        room.clock?.pause(at)
        room.game = undo(game)
        room.clock?.start(room.game.position.toPlay, at)
      }
      if (proposal.kind === 'scoring') {
        room.clock?.pause(at)
        room.game = startScoring(game)
      }
      if (proposal.kind === 'resume') {
        room.confirmed.clear()
        room.game = resumePlay(game)
        room.clock?.start(room.game.position.toPlay, at)
      }
      break
    }
    case 'dead':
    case 'neutral': {
      if (game.phase !== 'scoring') throw new Error('请先进入点目')
      const next = action.kind === 'dead' ? toggleDead(game, action.point) : toggleNeutral(game, action.point)
      if (next === game) throw new Error('请选择可标记的位置')
      room.confirmed.clear()
      room.game = next
      break
    }
    case 'confirm': {
      if (game.phase !== 'scoring') throw new Error('请先进入点目')
      room.confirmed.add(color)
      if (room.confirmed.size === 2) {
        room.game = finishScoring(game)
        room.proposal = null
      }
      break
    }
    case 'resign': {
      if (game.phase === 'finished') throw new Error('对局已经结束')
      room.clock?.pause(at)
      room.game = endGame(game, color, 'resign')
      room.proposal = null
      break
    }
    default: throw new Error('未知的对局操作')
  }
}

export function registerSockets(io: GoServer, rooms: RoomManager) {
  let messageId = 0
  function broadcast(room?: Room) {
    if (!room) return
    for (const id of room.connections.keys()) io.sockets.sockets.get(id)?.emit('room:state', room.snapshot(id))
  }
  const lobby = () => io.emit('room:lobby', rooms.lobby())
  function reply<T>(ack: Ack<T>, operation: () => T) {
    if (typeof ack !== 'function') return
    try { ack({ ok: true, data: operation() }) }
    catch (error) { ack({ ok: false, error: error instanceof Error ? error.message : '操作失败' }) }
  }

  io.use((socket, next) => {
    const { playerId } = socket.handshake.auth
    if (typeof playerId !== 'string' || !PLAYER_ID.test(playerId)) return next(new Error('棋手身份无效'))
    next()
  })

  io.on('connection', socket => {
    const player = { playerId: socket.handshake.auth.playerId as string, name: cleanName(socket.handshake.auth.name) }
    let chatTimes: number[] = []
    function join(room: Room, spectate = false): RoomSnapshot {
      const previous = rooms.join(room, socket.id, player, spectate)
      broadcast(previous)
      broadcast(room)
      lobby()
      return room.snapshot(socket.id)
    }
    socket.on('room:list', ack => reply(ack, () => rooms.lobby()))
    socket.on('room:create', (settings, ack) => reply(ack, () => {
      if (!isRoomSettings(settings)) throw new Error('房间设置无效')
      return join(rooms.create(settings))
    }))
    socket.on('room:match', (settings, ack) => reply(ack, () => {
      if (!isRoomSettings(settings)) throw new Error('匹配设置无效')
      const current = rooms.memberships.get(socket.id)
      if (current?.matching && current.status === 'waiting' && current.settings.config.size === settings.config.size) {
        return current.snapshot(socket.id)
      }
      return join(rooms.match(settings.config.size, settings, player.playerId))
    }))
    socket.on('room:join', (options, ack) => reply(ack, () => {
      const code = typeof options?.code === 'string' ? options.code.trim().toUpperCase() : ''
      const room = ROOM_CODE_PATTERN.test(code) ? rooms.rooms.get(code) : undefined
      if (!room) throw new Error('找不到这个房间')
      return join(room, options.spectate === true)
    }))
    socket.on('room:leave', ack => reply(ack, () => {
      broadcast(rooms.leave(socket.id, true))
      lobby()
    }))
    socket.on('room:action', (message, ack) => reply(ack, () => {
      const room = rooms.memberships.get(socket.id)
      const color = room?.colorOf(player.playerId)
      if (!room || !color) throw new Error('只有对局双方可以进行此操作')
      if (!room.ready) throw new Error('等待另一位棋手加入')
      const at = room.now()
      if (expire(room, at)) { broadcast(room); lobby() }
      if (!message || message.revision !== room.revision || typeof message.action?.kind !== 'string') {
        throw new Error('局面已更新，请重试')
      }
      act(room, color, message.action, at)
      room.revision++
      room.touched = Date.now()
      broadcast(room)
      lobby()
    }))
    socket.on('room:chat', (message, ack) => reply(ack, () => {
      const room = rooms.memberships.get(socket.id)
      if (!room) throw new Error('请先加入房间')
      const content = typeof message?.text === 'string' ? message.text.trim().replace(/\s+/g, ' ') : ''
      if (!content || [...content].length > 240) throw new Error('消息应为 1–240 字')
      const now = Date.now()
      chatTimes = chatTimes.filter(time => now - time < CHAT_WINDOW_MS)
      if (chatTimes.length >= CHATS_PER_WINDOW) throw new Error('消息发送过快，请稍后重试')
      chatTimes.push(now)
      room.chat = [...room.chat.slice(-99), { id: ++messageId, name: player.name, text: content, time: now }]
      broadcast(room)
    }))
    socket.on('disconnect', () => {
      broadcast(rooms.leave(socket.id, false))
      lobby()
    })
  })

  const timer = setInterval(() => {
    let changed = false
    for (const room of rooms.rooms.values()) {
      if (expire(room)) {
        broadcast(room)
        changed = true
      }
    }
    rooms.prune()
    if (changed) lobby()
  }, 100)
  timer.unref()
  return () => clearInterval(timer)
}
