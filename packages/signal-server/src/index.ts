#!/usr/bin/env node
/**
 * Starts the Akita signal server.
 *
 * Environment:
 *   PORT                          listen port (default 5000)
 *   HOST                          listen address (default 0.0.0.0)
 *   TRUST_PROXY                   "true" behind an ingress, to count connections per real client
 *   MAX_CONNECTIONS               open connections allowed in total (default 10000)
 *   MAX_CONNECTIONS_PER_ADDRESS   open connections allowed per client address (default 50)
 *   SESSION_TTL_MS                longest a socket may stay connected (default 900000)
 *   LINK_TIMEOUT_MS               time a socket has to link before it is dropped (default 60000)
 */

import { createSignalServer, DEFAULT_OPTIONS } from './server.js'

function intFromEnv(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw.trim() === '') return fallback
  const value = Number(raw)
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer, got "${raw}"`)
  }
  return value
}

const port = intFromEnv('PORT', 5000)
const host = process.env.HOST || '0.0.0.0'

const server = createSignalServer({
  trustProxy: process.env.TRUST_PROXY === 'true',
  maxConnections: intFromEnv('MAX_CONNECTIONS', DEFAULT_OPTIONS.maxConnections),
  maxConnectionsPerAddress: intFromEnv('MAX_CONNECTIONS_PER_ADDRESS', DEFAULT_OPTIONS.maxConnectionsPerAddress),
  sessionTtlMs: intFromEnv('SESSION_TTL_MS', DEFAULT_OPTIONS.sessionTtlMs),
  linkTimeoutMs: intFromEnv('LINK_TIMEOUT_MS', DEFAULT_OPTIONS.linkTimeoutMs),
})

server.httpServer.listen(port, host, () => {
  console.log(`[signal] listening on ${host}:${port}`)
})

let shuttingDown = false
function shutdown(signal: string): void {
  if (shuttingDown) return
  shuttingDown = true
  console.log(`[signal] ${signal} received, closing`)
  const force = setTimeout(() => process.exit(0), 10_000)
  force.unref()
  void server.close().then(() => process.exit(0))
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
