#!/usr/bin/env npx tsx
/**
 * End-to-end signaling test.
 *
 * Tests the full flow: CLI (offerer) creates a session, mock mobile (answerer)
 * joins via link, WebRTC data channel is established, AgentInstallRequest is
 * sent, and a mock AgentInstallResponse is received.
 *
 * Requires a local signal server on localhost:3000 (from the repository root):
 *   pnpm signal-server
 *
 * Usage:
 *   npx tsx test/e2e-signaling.ts
 */

import { createSignalSession } from '../src/signal.js'
import { io } from 'socket.io-client'
import wrtc from '@roamhq/wrtc'
const { RTCPeerConnection, RTCSessionDescription, RTCIceCandidate } = wrtc
import {
  authenticateConnectMessage,
  createNonceTracker,
  verifyConnectMessage,
  type AgentInstallRequest,
  type AgentInstallResponse,
  type AuthenticatedConnectEnvelope,
} from '@akita-protocol/sdk/connect'

const SERVER = 'http://localhost:3000'

async function runTest() {
  console.log('=== E2E Signaling Test ===\n')

  // -----------------------------------------------------------------------
  // Step 1: CLI creates a session (offerer)
  // -----------------------------------------------------------------------
  console.log('[CLI] Creating signal session...')
  const session = await createSignalSession(SERVER)
  console.log(`[CLI] Session created. requestId: ${session.requestId}`)

  // -----------------------------------------------------------------------
  // Step 2: Start listening for response (non-blocking)
  // -----------------------------------------------------------------------
  const responsePromise = session.waitForResponse(30_000)

  // -----------------------------------------------------------------------
  // Step 3: Mock mobile joins the session (answerer)
  // -----------------------------------------------------------------------
  console.log('[Mobile] Connecting to signal server...')
  const mobileSocket = io(SERVER, { transports: ['websocket'] })

  await new Promise<void>((resolve) => mobileSocket.on('connect', resolve))
  console.log('[Mobile] Connected')

  const mobilePc = new RTCPeerConnection({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  })

  // Mobile ICE candidates
  mobilePc.onicecandidate = (event: { candidate: RTCIceCandidate | null }) => {
    if (event.candidate) {
      mobileSocket.emit('answer-candidate', {
        candidate: event.candidate.candidate,
        sdpMid: event.candidate.sdpMid,
        sdpMLineIndex: event.candidate.sdpMLineIndex,
      })
    }
  }

  // Buffer ICE candidates
  let mobileRemoteDescSet = false
  const mobileCandidateBuffer: Array<{
    candidate: string
    sdpMid: string | null
    sdpMLineIndex: number | null
  }> = []

  mobileSocket.on('offer-candidate', async (c: { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null }) => {
    if (mobileRemoteDescSet) {
      await mobilePc.addIceCandidate(new RTCIceCandidate(c))
    } else {
      mobileCandidateBuffer.push(c)
    }
  })

  const consumeNonce = createNonceTracker()

  // Handle incoming data channel
  mobilePc.ondatachannel = (event: { channel: ReturnType<typeof mobilePc.createDataChannel> }) => {
    const dc = event.channel
    console.log(`[Mobile] Data channel "${dc.label}" received`)

    dc.onopen = () => {
      console.log('[Mobile] Data channel open')
    }

    dc.onmessage = (msgEvent: { data: string }) => {
      // The app reads the secret from the QR code and refuses anything that fails the MAC.
      const request = verifyConnectMessage({
        envelope: JSON.parse(msgEvent.data) as AuthenticatedConnectEnvelope<AgentInstallRequest>,
        requestId: session.requestId,
        secret: session.secret,
        consumeNonce,
      })
      console.log(`[Mobile] Received install request for agent "${request.agent.name}"`)
      console.log(`[Mobile]   Network: ${request.network}`)
      console.log(`[Mobile]   Plugins: ${request.plugins.map(p => p.id).join(', ')}`)

      // Send mock response
      const response: AgentInstallResponse = {
        type: 'agent-install',
        success: true,
        walletAppId: '12345',
        escrowAddress: 'TEST_ESCROW_ADDR',
        network: request.network,
      }
      dc.send(JSON.stringify(authenticateConnectMessage({
        requestId: session.requestId,
        secret: session.secret,
        payload: response,
      })))
      console.log('[Mobile] Sent mock response')
    }
  }

  // Listen for offer, create answer
  mobileSocket.on('offer-description', async (sdp: string) => {
    console.log('[Mobile] Received SDP offer, creating answer...')
    await mobilePc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp }))
    mobileRemoteDescSet = true

    for (const c of mobileCandidateBuffer) {
      await mobilePc.addIceCandidate(new RTCIceCandidate(c))
    }
    mobileCandidateBuffer.length = 0

    const answer = await mobilePc.createAnswer()
    await mobilePc.setLocalDescription(answer)
    mobileSocket.emit('answer-description', answer.sdp)
    console.log('[Mobile] SDP answer sent')
  })

  // Join the session via link
  console.log(`[Mobile] Joining session ${session.requestId}...`)
  mobileSocket.emit('link', { requestId: session.requestId }, (resp: unknown) => {
    console.log('[Mobile] Link acknowledged')
  })

  // -----------------------------------------------------------------------
  // Step 4: Wait for data channel to open, send request
  // -----------------------------------------------------------------------
  // The CLI's waitForResponse waits for the data channel to open first,
  // so we poll sendRequest until it succeeds
  const sendInterval = setInterval(() => {
    try {
      const request: AgentInstallRequest = {
        type: 'agent-install',
        v: 2,
        agent: { name: 'Test Agent', address: 'TESTADDR123' },
        network: 'testnet',
        escrowName: 'agent',
        newAgentAccount: true,
        plugins: [
          { id: 'payPlugin', coverFees: true },
          { id: 'optinPlugin', coverFees: true },
        ],
        allowances: [
          { asset: '0', type: 'window', amount: '10000000', interval: '86400' },
        ],
      }
      session.sendRequest(request)
      console.log('[CLI] Sent install request')
      clearInterval(sendInterval)
    } catch {
      // Channel not open yet
    }
  }, 200)

  // -----------------------------------------------------------------------
  // Step 5: Wait for response
  // -----------------------------------------------------------------------
  const response = await responsePromise
  clearInterval(sendInterval)

  console.log('\n=== Result ===')
  console.log(`Success: ${response.success}`)
  if (response.success && response.type === 'agent-install') {
    console.log(`Wallet App ID: ${response.walletAppId}`)
    console.log(`Escrow Address: ${response.escrowAddress}`)
    console.log(`Network: ${response.network}`)
  }

  // Cleanup
  session.close()
  mobilePc.close()
  mobileSocket.disconnect()

  console.log('\nTest PASSED!')
  process.exit(0)
}

runTest().catch((err) => {
  console.error('\nTest FAILED:', err.message)
  process.exit(1)
})
