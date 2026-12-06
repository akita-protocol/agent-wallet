#!/usr/bin/env npx tsx
/**
 * Mock mobile app that acts as the WebRTC answerer for testing.
 *
 * Connects to the signaling server, joins a session by requestId,
 * completes the WebRTC handshake, receives the AgentInstallRequest,
 * and sends back a mock AgentInstallResponse.
 *
 * Usage:
 *   npx tsx test/mock-mobile.ts '<liquid:// URI>'
 *
 * The CLI prints the URI under the QR code. It carries the requestId and the
 * secret that authenticates every message.
 */

import { io } from 'socket.io-client'
import wrtc from '@roamhq/wrtc'
const { RTCPeerConnection, RTCSessionDescription, RTCIceCandidate } = wrtc
import {
  authenticateConnectMessage,
  createNonceTracker,
  decodeConnectUri,
  verifyConnectMessage,
  type AgentInstallRequest,
  type AgentInstallResponse,
  type AuthenticatedConnectEnvelope,
  type ConnectErrorResponse,
  type ConnectResponse,
} from '@akita-protocol/sdk/connect'

if (!process.argv[2]) {
  console.error("Usage: npx tsx test/mock-mobile.ts '<liquid:// URI>'")
  process.exit(1)
}
const { requestId, secret } = decodeConnectUri(process.argv[2])
if (!secret) {
  console.error('The URI has no secret; v3 connections need one')
  process.exit(1)
}
const consumeNonce = createNonceTracker()
const seal = (payload: ConnectResponse) => JSON.stringify(authenticateConnectMessage({ requestId, secret, payload }))

const SERVER = process.env.SIGNAL_SERVER || 'http://localhost:3000'
console.log(`Connecting to ${SERVER} with requestId: ${requestId}`)

const socket = io(SERVER, {
  transports: ['websocket'],
  autoConnect: false,
})

socket.on('connect', () => {
  console.log('[socket] Connected')
})

socket.on('connect_error', (err) => {
  console.error('[socket] Connection error:', err.message)
  process.exit(1)
})

socket.connect()

// Set up WebRTC peer connection (answerer side)
const pc = new RTCPeerConnection({
  iceServers: [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
      ],
    },
  ],
})

// Buffer ICE candidates until remote description is set
let remoteDescSet = false
const candidateBuffer: Array<{ candidate: string; sdpMid: string | null; sdpMLineIndex: number | null }> = []

// Send ICE candidates as answer-candidate
pc.onicecandidate = (event: { candidate: RTCIceCandidate | null }) => {
  if (event.candidate) {
    socket.emit('answer-candidate', {
      candidate: event.candidate.candidate,
      sdpMid: event.candidate.sdpMid,
      sdpMLineIndex: event.candidate.sdpMLineIndex,
    })
  }
}

// Receive ICE candidates from the offerer
socket.on('offer-candidate', async (candidate: { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null }) => {
  if (remoteDescSet) {
    await pc.addIceCandidate(new RTCIceCandidate(candidate))
  } else {
    candidateBuffer.push(candidate)
  }
})

// Handle incoming data channel from offerer
pc.ondatachannel = (event: { channel: ReturnType<typeof pc.createDataChannel> }) => {
  const dc = event.channel
  console.log(`[webrtc] Data channel "${dc.label}" received`)

  dc.onopen = () => {
    console.log('[webrtc] Data channel open')
  }

  dc.onmessage = (msgEvent: { data: string }) => {
    console.log('[data] Received message:', msgEvent.data)

    try {
      const request = verifyConnectMessage({
        envelope: JSON.parse(msgEvent.data) as AuthenticatedConnectEnvelope<AgentInstallRequest>,
        requestId,
        secret,
        consumeNonce,
      })

      if (request.type === 'agent-install') {
        console.log()
        console.log('=== Agent Install Request ===')
        console.log(`  Agent: ${request.agent.name} (${request.agent.address})`)
        console.log(`  Network: ${request.network}`)
        console.log(`  Escrow: ${request.escrowName}`)
        console.log(`  New account: ${request.newAgentAccount}`)
        console.log(`  Plugins: ${request.plugins.map(p => p.id).join(', ')}`)
        console.log()

        // Send mock success response
        const response: AgentInstallResponse = {
          type: 'agent-install',
          success: true,
          walletAppId: '1090',
          escrowAddress: 'MOCK_ESCROW_ADDRESS_FOR_TESTING',
          network: request.network,
        }
        console.log('[data] Sending mock response:', JSON.stringify(response))
        dc.send(seal(response))

        // Clean up after a short delay
        setTimeout(() => {
          console.log('[done] Test complete!')
          dc.close()
          pc.close()
          socket.disconnect()
          process.exit(0)
        }, 2000)
      }
    } catch {
      console.error('[data] Failed to parse message')
    }
  }
}

// Listen for the offerer's SDP offer
socket.on('offer-description', async (sdp: string) => {
  console.log('[webrtc] Received offer, creating answer...')
  await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp }))
  remoteDescSet = true

  // Flush buffered candidates
  for (const c of candidateBuffer) {
    await pc.addIceCandidate(new RTCIceCandidate(c))
  }
  candidateBuffer.length = 0

  const answer = await pc.createAnswer()
  await pc.setLocalDescription(answer)
  socket.emit('answer-description', answer.sdp)
  console.log('[webrtc] Answer sent')
})

// Join the session via link
socket.emit('link', { requestId }, (response: { data?: { requestId: string }; error?: string }) => {
  if (response?.error) {
    console.error('[link] Failed:', response.error)
    process.exit(1)
  }
  console.log('[link] Joined session:', response?.data?.requestId)
})

// Timeout after 60 seconds
setTimeout(() => {
  console.error('[timeout] No connection established after 60s')
  process.exit(1)
}, 60_000)
