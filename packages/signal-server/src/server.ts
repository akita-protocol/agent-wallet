/**
 * Akita signal server.
 *
 * A Socket.IO relay that pairs the two sides of an Akita connect session (connect protocol v3):
 * the offerer (agent-wallet CLI, desktop, use-wallet-akita) and the answerer (the Akita app that
 * scans the QR code). It speaks the liquid-auth event names:
 *
 *   link, offer-description, answer-description, offer-candidate, answer-candidate
 *
 * Each side emits `link` with the session's `requestId`. The server puts both sockets in a room
 * named by that id, tells the peer already there that someone linked, and from then on forwards
 * the SDP and ICE events to the other socket in the room. After that the two sides talk over a
 * WebRTC data channel, and every message on it is authenticated with a secret that only travels
 * in the QR code, so this server never sees the secret and cannot read or forge the exchange.
 *
 * What the server enforces, so a public deployment can't be used as a general message bus:
 * - a room holds at most two sockets, and a socket links to one room only
 * - requestIds are short opaque tokens ([A-Za-z0-9_-], 8 to 128 chars)
 * - events are relayed only after `link`, only inside the socket's own room
 * - messages are size-capped, events are rate-limited per socket
 * - a socket that never links is dropped, and every socket has a maximum lifetime
 * - connections are capped in total and per client address
 *
 * Rooms live in memory, so run a single replica (or add a shared Socket.IO adapter first).
 */

import { createServer, type IncomingMessage, type Server as HttpServer } from 'node:http'
import { Server, type Socket } from 'socket.io'

export const RELAYED_EVENTS = [
  'offer-description',
  'answer-description',
  'offer-candidate',
  'answer-candidate',
] as const

const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,128}$/

export interface SignalServerOptions {
  /** Largest Socket.IO message accepted, in bytes. */
  maxPayloadBytes?: number
  /** A socket that hasn't linked within this time is disconnected. */
  linkTimeoutMs?: number
  /** Every socket is disconnected after this long, linked or not. */
  sessionTtlMs?: number
  /** Events a socket may send per rate window. */
  maxEventsPerWindow?: number
  /** Length of the rate window. */
  rateWindowMs?: number
  /** Open connections allowed in total. */
  maxConnections?: number
  /** Open connections allowed from one client address. */
  maxConnectionsPerAddress?: number
  /** Read the client address from CF-Connecting-IP or X-Forwarded-For (set when running behind a proxy). */
  trustProxy?: boolean
  /** Logger; defaults to console. */
  logger?: Pick<Console, 'log' | 'warn' | 'error'>
}

export const DEFAULT_OPTIONS: Required<Omit<SignalServerOptions, 'logger'>> = {
  maxPayloadBytes: 64 * 1024,
  linkTimeoutMs: 60_000,
  sessionTtlMs: 15 * 60_000,
  maxEventsPerWindow: 200,
  rateWindowMs: 10_000,
  maxConnections: 10_000,
  maxConnectionsPerAddress: 50,
  trustProxy: false,
}

export interface SignalServer {
  httpServer: HttpServer
  io: Server
  /** Number of rooms (sessions) that currently have at least one socket. */
  sessionCount(): number
  close(): Promise<void>
}

type LinkAck = (response: { data?: { requestId: string }; error?: string }) => void

export function clientAddress(req: IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    // Cloudflare's header first: behind Cloudflare and ingress-nginx, X-Forwarded-For can hold the
    // Cloudflare edge address, which many clients share.
    const cloudflare = req.headers['cf-connecting-ip']
    if (typeof cloudflare === 'string' && cloudflare.trim()) return cloudflare.trim()
    const forwarded = req.headers['x-forwarded-for']
    const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim()
    if (first) return first
  }
  return req.socket.remoteAddress ?? 'unknown'
}

export function createSignalServer(options: SignalServerOptions = {}): SignalServer {
  const config = { ...DEFAULT_OPTIONS, ...options }
  const logger = options.logger ?? console

  const httpServer = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0]
    if (req.method === 'GET' && (path === '/' || path === '/healthz' || path === '/livez' || path === '/readyz')) {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
      res.end(JSON.stringify({ ok: true, service: 'akita-signal' }))
      return
    }
    res.writeHead(404, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: 'Not found' }))
  })

  const connectionsByAddress = new Map<string, number>()

  const io = new Server(httpServer, {
    cors: { origin: '*' },
    transports: ['websocket', 'polling'],
    maxHttpBufferSize: config.maxPayloadBytes,
    serveClient: false,
    pingInterval: 20_000,
    pingTimeout: 20_000,
    allowRequest: (req, callback) => {
      if (io.engine.clientsCount >= config.maxConnections) {
        callback('Server is busy', false)
        return
      }
      const address = clientAddress(req, config.trustProxy)
      if ((connectionsByAddress.get(address) ?? 0) >= config.maxConnectionsPerAddress) {
        callback('Too many connections', false)
        return
      }
      callback(null, true)
    },
  })

  const sessionRooms = new Set<string>()

  io.on('connection', (socket: Socket) => {
    const address = clientAddress(socket.request, config.trustProxy)
    connectionsByAddress.set(address, (connectionsByAddress.get(address) ?? 0) + 1)

    let linkedRoom: string | null = null
    let windowStart = Date.now()
    let eventsInWindow = 0

    const linkTimer = setTimeout(() => {
      if (!linkedRoom) socket.disconnect(true)
    }, config.linkTimeoutMs)
    const ttlTimer = setTimeout(() => socket.disconnect(true), config.sessionTtlMs)

    // Rate limit every incoming event, linked or not.
    socket.use((_packet, next) => {
      const now = Date.now()
      if (now - windowStart >= config.rateWindowMs) {
        windowStart = now
        eventsInWindow = 0
      }
      eventsInWindow += 1
      if (eventsInWindow > config.maxEventsPerWindow) {
        logger.warn('[signal] rate limit hit, disconnecting a socket')
        socket.disconnect(true)
        return
      }
      next()
    })

    socket.on('link', (data: unknown, maybeAck?: unknown) => {
      const ack: LinkAck = typeof maybeAck === 'function' ? (maybeAck as LinkAck) : () => {}
      const requestId =
        data && typeof data === 'object' && typeof (data as { requestId?: unknown }).requestId === 'string'
          ? (data as { requestId: string }).requestId
          : null

      if (!requestId || !REQUEST_ID_PATTERN.test(requestId)) {
        ack({ error: 'Missing or invalid requestId' })
        return
      }
      if (linkedRoom) {
        if (linkedRoom === requestId) ack({ data: { requestId } })
        else ack({ error: 'Already linked to another session' })
        return
      }
      const occupants = io.sockets.adapter.rooms.get(requestId)?.size ?? 0
      if (occupants >= 2) {
        ack({ error: 'Session is full' })
        return
      }

      void socket.join(requestId)
      linkedRoom = requestId
      sessionRooms.add(requestId)
      clearTimeout(linkTimer)

      socket.to(requestId).emit('link', { requestId })
      ack({ data: { requestId } })
    })

    for (const event of RELAYED_EVENTS) {
      socket.on(event, (data: unknown) => {
        if (!linkedRoom) return
        socket.to(linkedRoom).emit(event, data)
      })
    }

    socket.on('disconnect', () => {
      clearTimeout(linkTimer)
      clearTimeout(ttlTimer)
      const remaining = (connectionsByAddress.get(address) ?? 1) - 1
      if (remaining <= 0) connectionsByAddress.delete(address)
      else connectionsByAddress.set(address, remaining)
      if (linkedRoom && !io.sockets.adapter.rooms.has(linkedRoom)) sessionRooms.delete(linkedRoom)
    })
  })

  return {
    httpServer,
    io,
    sessionCount: () => {
      for (const room of sessionRooms) {
        if (!io.sockets.adapter.rooms.has(room)) sessionRooms.delete(room)
      }
      return sessionRooms.size
    },
    close: () =>
      new Promise<void>((resolve) => {
        io.close(() => resolve())
      }),
  }
}
