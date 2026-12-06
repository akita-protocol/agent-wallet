import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { io as connect, type Socket } from 'socket.io-client'
import { createSignalServer, type SignalServer, type SignalServerOptions } from '../src/server.js'

const quietLogger = { log() {}, warn() {}, error() {} }

async function startServer(options: SignalServerOptions = {}): Promise<{ server: SignalServer; url: string }> {
  const server = createSignalServer({ logger: quietLogger, ...options })
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve))
  const { port } = server.httpServer.address() as AddressInfo
  return { server, url: `http://127.0.0.1:${port}` }
}

const sockets: Socket[] = []

async function client(url: string): Promise<Socket> {
  const socket = connect(url, { transports: ['websocket'], reconnection: false, forceNew: true })
  sockets.push(socket)
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve())
    socket.once('connect_error', reject)
  })
  return socket
}

function link(socket: Socket, requestId: unknown): Promise<{ data?: { requestId: string }; error?: string }> {
  return new Promise((resolve) => socket.emit('link', { requestId }, resolve))
}

function next<T>(socket: Socket, event: string, timeoutMs = 2_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), timeoutMs)
    socket.once(event, (data: T) => {
      clearTimeout(timer)
      resolve(data)
    })
  })
}

function nothing(socket: Socket, event: string, waitMs = 200): Promise<void> {
  return new Promise((resolve, reject) => {
    const handler = () => reject(new Error(`unexpected ${event}`))
    socket.once(event, handler)
    setTimeout(() => {
      socket.off(event, handler)
      resolve()
    }, waitMs)
  })
}

function disconnected(socket: Socket, timeoutMs = 2_000): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!socket.connected) return resolve()
    const timer = setTimeout(() => reject(new Error('socket stayed connected')), timeoutMs)
    socket.once('disconnect', () => {
      clearTimeout(timer)
      resolve()
    })
  })
}

const ID = '3f1c9a52-6a4b-4d0e-9a3c-2b7d1e5f8a90'

describe('signal server', () => {
  let server: SignalServer
  let url: string

  before(async () => {
    ;({ server, url } = await startServer())
  })

  after(async () => {
    for (const s of sockets) s.disconnect()
    await server.close()
  })

  it('answers health checks over plain HTTP', async () => {
    for (const path of ['/', '/healthz']) {
      const res = await fetch(`${url}${path}`)
      assert.equal(res.status, 200)
      assert.deepEqual(await res.json(), { ok: true, service: 'akita-signal' })
    }
    assert.equal((await fetch(`${url}/nope`)).status, 404)
  })

  it('runs the offerer/answerer handshake the clients use', async () => {
    const offerer = await client(url)
    const answerer = await client(url)

    assert.deepEqual(await link(offerer, ID), { data: { requestId: ID } })

    const peerLinked = next<{ requestId: string }>(offerer, 'link')
    assert.deepEqual(await link(answerer, ID), { data: { requestId: ID } })
    assert.deepEqual(await peerLinked, { requestId: ID })

    const offer = next<string>(answerer, 'offer-description')
    offerer.emit('offer-description', 'v=0 offer')
    assert.equal(await offer, 'v=0 offer')

    const answer = next<string>(offerer, 'answer-description')
    answerer.emit('answer-description', 'v=0 answer')
    assert.equal(await answer, 'v=0 answer')

    const candidate = { candidate: 'candidate:1 1 udp 1 1.2.3.4 5 typ host', sdpMid: '0', sdpMLineIndex: 0 }
    const offerCandidate = next(answerer, 'offer-candidate')
    offerer.emit('offer-candidate', candidate)
    assert.deepEqual(await offerCandidate, candidate)

    const answerCandidate = next(offerer, 'answer-candidate')
    answerer.emit('answer-candidate', candidate)
    assert.deepEqual(await answerCandidate, candidate)

    // The sender doesn't get its own events back.
    const echo = nothing(offerer, 'offer-description')
    offerer.emit('offer-description', 'again')
    await echo
  })

  it('rejects a missing or malformed requestId', async () => {
    const socket = await client(url)
    for (const bad of [undefined, '', 'short', 'has space in it', 'x'.repeat(129), 42]) {
      assert.deepEqual(await link(socket, bad), { error: 'Missing or invalid requestId' })
    }
  })

  it('lets only two sockets into a session', async () => {
    const id = 'full-session-0001'
    const a = await client(url)
    const b = await client(url)
    const c = await client(url)
    await link(a, id)
    await link(b, id)
    assert.deepEqual(await link(c, id), { error: 'Session is full' })

    const leak = nothing(c, 'offer-description')
    a.emit('offer-description', 'secret-ish')
    await leak
  })

  it('keeps a socket in the one session it linked to', async () => {
    const socket = await client(url)
    await link(socket, 'session-one-0001')
    assert.deepEqual(await link(socket, 'session-one-0001'), { data: { requestId: 'session-one-0001' } })
    assert.deepEqual(await link(socket, 'session-two-0001'), { error: 'Already linked to another session' })
  })

  it('relays nothing for a socket that has not linked', async () => {
    const listener = await client(url)
    await link(listener, 'unlinked-sender-0001')
    const stranger = await client(url)
    const leak = nothing(listener, 'offer-description')
    stranger.emit('offer-description', 'hello')
    await leak
  })

  it('keeps sessions apart', async () => {
    const a1 = await client(url)
    const a2 = await client(url)
    const b1 = await client(url)
    const b2 = await client(url)
    await link(a1, 'session-a-00001')
    await link(a2, 'session-a-00001')
    await link(b1, 'session-b-00001')
    await link(b2, 'session-b-00001')

    const leak = nothing(b2, 'offer-description')
    const delivered = next<string>(a2, 'offer-description')
    a1.emit('offer-description', 'for a only')
    assert.equal(await delivered, 'for a only')
    await leak
  })
})

describe('signal server limits', () => {
  it('drops a socket that never links', async () => {
    const { server, url } = await startServer({ linkTimeoutMs: 100 })
    try {
      const socket = await client(url)
      await disconnected(socket)
    } finally {
      await server.close()
    }
  })

  it('drops a socket at the end of its lifetime', async () => {
    const { server, url } = await startServer({ sessionTtlMs: 150 })
    try {
      const socket = await client(url)
      await link(socket, 'ttl-session-0001')
      await disconnected(socket)
    } finally {
      await server.close()
    }
  })

  it('drops a socket that floods events', async () => {
    const { server, url } = await startServer({ maxEventsPerWindow: 5, rateWindowMs: 60_000 })
    try {
      const socket = await client(url)
      await link(socket, 'flood-session-01')
      for (let i = 0; i < 10; i++) socket.emit('offer-candidate', { i })
      await disconnected(socket)
    } finally {
      await server.close()
    }
  })

  it('drops a socket that sends an oversized message', async () => {
    const { server, url } = await startServer({ maxPayloadBytes: 1024 })
    try {
      const socket = await client(url)
      await link(socket, 'big-session-0001')
      socket.emit('offer-description', 'x'.repeat(4096))
      await disconnected(socket)
    } finally {
      await server.close()
    }
  })

  it('caps connections per client address', async () => {
    const { server, url } = await startServer({ maxConnectionsPerAddress: 2 })
    try {
      await client(url)
      await client(url)
      await assert.rejects(client(url))
    } finally {
      await server.close()
    }
  })

  it('counts the forwarded client address behind a trusted proxy', async () => {
    const { server, url } = await startServer({ maxConnectionsPerAddress: 1, trustProxy: true })
    try {
      const viaProxy = (ip: string) => {
        const socket = connect(url, {
          transports: ['websocket'],
          reconnection: false,
          forceNew: true,
          extraHeaders: { 'x-forwarded-for': `${ip}, 10.0.0.1` },
        })
        sockets.push(socket)
        return new Promise<Socket>((resolve, reject) => {
          socket.once('connect', () => resolve(socket))
          socket.once('connect_error', reject)
        })
      }
      await viaProxy('203.0.113.1')
      await viaProxy('203.0.113.2')
      await assert.rejects(viaProxy('203.0.113.1'))
    } finally {
      await server.close()
    }
  })

  it('prefers the Cloudflare client address over X-Forwarded-For', async () => {
    const { server, url } = await startServer({ maxConnectionsPerAddress: 1, trustProxy: true })
    try {
      // Both arrive through the same edge address in X-Forwarded-For, as ingress-nginx sends it.
      const viaCloudflare = (ip: string) => {
        const socket = connect(url, {
          transports: ['websocket'],
          reconnection: false,
          forceNew: true,
          extraHeaders: { 'cf-connecting-ip': ip, 'x-forwarded-for': '172.70.0.1' },
        })
        sockets.push(socket)
        return new Promise<Socket>((resolve, reject) => {
          socket.once('connect', () => resolve(socket))
          socket.once('connect_error', reject)
        })
      }
      await viaCloudflare('198.51.100.1')
      await viaCloudflare('198.51.100.2')
      await assert.rejects(viaCloudflare('198.51.100.1'))
    } finally {
      await server.close()
    }
  })
})
