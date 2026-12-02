import { useCallback, useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import type { Socket } from 'socket.io-client'
import type {
  ClientEvents, RoomAction, RoomSettings, RoomSnapshot, RoomSummary, ServerEvents,
} from '@shudan/go-engine'

type Connection = Socket<ServerEvents, ClientEvents>
const ID_KEY = 'shudan.player.v1'
function playerId() {
  let saved = localStorage.getItem(ID_KEY)
  if (!saved || !/^[a-f0-9]{32}$/.test(saved)) {
    saved = [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('')
    localStorage.setItem(ID_KEY, saved)
  }
  return saved
}
export function routeCode() {
  return /^\/room\/([a-z2-9]{6})\/?$/i.exec(location.pathname)?.[1].toUpperCase() ?? null
}

export function useOnline(enabled: boolean, name: string, onError: (message: string) => void) {
  const [state, setState] = useState<RoomSnapshot | null>(null)
  const [lobby, setLobby] = useState<RoomSummary[]>([])
  const [connected, setConnected] = useState(false)
  const [pending, setPending] = useState(false)
  const [code, setCode] = useState(routeCode)
  const socketRef = useRef<Connection | null>(null)
  const expected = useRef(code)
  const spectator = useRef(false)
  const active = useRef<RoomSnapshot | null>(null)
  const joining = useRef(false)

  const apply = useCallback((next: RoomSnapshot) => {
    if (active.current?.code === next.code && active.current.revision > next.revision) return
    active.current = next
    setState(next)
  }, [])
  const navigate = useCallback((next: string | null, reflect = true) => {
    expected.current = next
    setCode(next)
    if (reflect) {
      const path = next ? '/room/' + next : '/'
      if (location.pathname !== path) history.pushState({}, '', path)
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    const socket: Connection = io({ autoConnect: false, auth: { playerId: playerId(), name } })
    socketRef.current = socket
    socket.on('connect', () => {
      setConnected(true)
      void socket.timeout(5000).emitWithAck('room:list').then(reply => {
        if (reply.ok) setLobby(reply.data)
      }).catch(() => {})
      const target = expected.current
      if (target) {
        void socket.timeout(5000).emitWithAck('room:join', { code: target, spectate: spectator.current }).then(reply => {
          if (socketRef.current !== socket || target !== expected.current) return
          if (reply.ok) apply(reply.data)
          else { setState(null); active.current = null; onError(reply.error) }
        }).catch(() => onError('重新加入房间超时'))
      }
    })
    socket.on('disconnect', () => setConnected(false))
    socket.on('connect_error', () => setConnected(false))
    socket.on('room:state', next => { if (expected.current === next.code) apply(next) })
    socket.on('room:lobby', setLobby)
    socket.connect()
    return () => {
      socket.removeAllListeners()
      socket.disconnect()
      socketRef.current = null
      setConnected(false)
    }
  }, [enabled, name, apply, onError])

  const enter = useCallback(async (kind: 'join' | 'create' | 'match', value: RoomSettings | { code: string; spectate?: boolean }) => {
    const socket = socketRef.current
    if (joining.current) return false
    if (!socket?.connected) { onError('联机服务尚未连接'); return false }
    joining.current = true
    setPending(true)
    try {
      const connection = socket.timeout(6000)
      const reply = 'code' in value ? await connection.emitWithAck('room:join', value)
        : kind === 'create' ? await connection.emitWithAck('room:create', value)
          : await connection.emitWithAck('room:match', value)
      if (!reply.ok) { onError(reply.error); return false }
      if (socketRef.current !== socket) return false
      spectator.current = reply.data.role === 'spectator'
      navigate(reply.data.code)
      apply(reply.data)
      return true
    } catch {
      onError('联机请求超时，请重试')
      return false
    } finally {
      joining.current = false
      setPending(false)
    }
  }, [apply, navigate, onError])

  const leave = useCallback((reflect = true) => {
    const socket = socketRef.current
    if (socket?.connected) void socket.timeout(3000).emitWithAck('room:leave').catch(() => {})
    spectator.current = false
    navigate(null, reflect)
    active.current = null
    setState(null)
  }, [navigate])

  const action = useCallback(async (action: RoomAction) => {
    const socket = socketRef.current
    const snapshot = active.current
    if (!socket?.connected || !snapshot) { onError('房间暂未连接'); return false }
    try {
      const reply = await socket.timeout(5000).emitWithAck('room:action', { revision: snapshot.revision, action })
      if (!reply.ok) onError(reply.error)
      return reply.ok
    } catch {
      onError('操作超时，请检查房间状态')
      return false
    }
  }, [onError])

  const chat = useCallback(async (text: string) => {
    const socket = socketRef.current
    if (!socket?.connected) { onError('房间暂未连接'); return false }
    try {
      const reply = await socket.timeout(5000).emitWithAck('room:chat', { text })
      if (!reply.ok) onError(reply.error)
      return reply.ok
    } catch {
      onError('聊天发送超时')
      return false
    }
  }, [onError])

  const restoreRoute = useCallback((target: string | null) => {
    if (target === expected.current) return
    if (!target) { leave(false); return }
    navigate(target, false)
    active.current = null
    setState(null)
    spectator.current = false
    const socket = socketRef.current
    if (socket?.connected) {
      void socket.timeout(5000).emitWithAck('room:join', { code: target }).then(reply => {
        if (expected.current !== target) return
        if (reply.ok) apply(reply.data)
        else onError(reply.error)
      }).catch(() => onError('加入房间超时'))
    }
  }, [apply, leave, navigate, onError])

  return { state, lobby, connected, pending, code, enter, leave, action, chat, restoreRoute }
}
