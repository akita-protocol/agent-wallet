#!/usr/bin/env npx tsx
/**
 * Minimal signaling relay server for testing the agent-install flow.
 *
 * Speaks the same Socket.IO event protocol as liquid-auth:
 *   link, offer-description, answer-description, offer-candidate, answer-candidate
 *
 * But uses requestId-based rooms instead of FIDO-authenticated sessions.
 * This lets us test the full WebRTC data channel flow without FIDO.
 *
 * Usage:
 *   npx tsx test/signal-server.ts
 *   # Server starts on http://localhost:3000
 */

import { createServer } from 'node:http'
import { Server } from 'socket.io'

const PORT = Number(process.env.PORT) || 3000
const httpServer = createServer()
const io = new Server(httpServer, {
  cors: { origin: '*' },
  transports: ['websocket', 'polling'],
})

io.on('connection', (socket) => {
  console.log(`[+] Client connected: ${socket.id}`)

  // link: join a room keyed by requestId, notify existing peers
  socket.on('link', (data: { requestId: string }, ack?: (resp: unknown) => void) => {
    const { requestId } = data
    if (!requestId) {
      ack?.({ error: 'Missing requestId' })
      return
    }

    socket.join(requestId)
    console.log(`[link] ${socket.id} joined room ${requestId}`)

    // Notify other clients in the room that a peer linked
    socket.to(requestId).emit('link', { requestId })

    // ACK back to the caller
    ack?.({ data: { requestId, wallet: 'test-wallet' } })
  })

  // Helper: relay an event to all OTHER clients in the same room(s)
  function relay(event: string) {
    socket.on(event, (data: unknown) => {
      // Broadcast to all rooms this socket is in (except its own socket ID room)
      for (const room of socket.rooms) {
        if (room === socket.id) continue
        console.log(`[${event}] ${socket.id} → room ${room}`)
        socket.to(room).emit(event, data)
      }
    })
  }

  relay('offer-description')
  relay('answer-description')
  relay('offer-candidate')
  relay('answer-candidate')

  socket.on('disconnect', () => {
    console.log(`[-] Client disconnected: ${socket.id}`)
  })
})

httpServer.listen(PORT, () => {
  console.log(`Signal relay server running on http://localhost:${PORT}`)
})
