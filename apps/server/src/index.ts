import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { Server } from 'socket.io'
import type { ClientEvents, ServerEvents } from '@shudan/go-engine'
import { RoomManager } from './roomManager.js'
import { registerSockets } from './socketHandler.js'

export function createShudanServer(options: { now?: () => number; webDist?: string } = {}) {
  const app = express()
  app.disable('x-powered-by')
  const server = createServer(app)
  const io = new Server<ClientEvents, ServerEvents>(server, { maxHttpBufferSize: 32_768 })
  const rooms = new RoomManager(options.now)
  const stopTimer = registerSockets(io, rooms)
  app.get('/api/health', (_request, response) => { response.json({ ok: true, service: 'shudan' }) })
  app.get('/api/rooms', (_request, response) => { response.json(rooms.lobby()) })
  app.use('/api', (_request, response) => { response.status(404).json({ error: '接口不存在' }) })

  const dist = options.webDist ?? fileURLToPath(new URL('../../web/dist/', import.meta.url))
  const index = resolve(dist, 'index.html')
  if (existsSync(index)) {
    app.use(express.static(dist))
    app.get(['/', '/room/:code'], (_request, response) => { response.sendFile(index) })
  }

  return { server, io, rooms, close: async () => {
    stopTimer()
    await io.close()
  } }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { server, close } = createShudanServer()
  const host = process.env.HOST ?? '0.0.0.0'
  const port = Number(process.env.PORT ?? 3001)
  server.listen(port, host, () => console.log('Shudan listening on http://' + host + ':' + port))
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void close() })
}
