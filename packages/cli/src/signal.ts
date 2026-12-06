/**
 * Liquid-auth signaling client for establishing WebRTC data channels.
 *
 * Implements the liquid-auth Socket.IO signaling protocol:
 * - Event names: link, offer-description, answer-description,
 *   offer-candidate, answer-candidate
 * - RequestId is generated client-side (UUID)
 * - The CLI is the "offerer": creates the data channel and SDP offer
 * - The mobile app is the "answerer": calls link() to join, creates answer
 *
 * Uses @roamhq/wrtc to provide WebRTC in Node.js.
 *
 * Messages on the data channel are v3 authenticated envelopes: each carries an HMAC made with a
 * secret that only travels in the QR code, so the signaling server cannot read the secret or
 * forge or replay a message.
 */

import { randomUUID } from 'node:crypto'
import { io, type Socket } from 'socket.io-client'
import wrtc from '@roamhq/wrtc'
const { RTCPeerConnection, RTCSessionDescription, RTCIceCandidate } = wrtc
import {
  authenticateConnectMessage,
  createConnectSecret,
  createNonceTracker,
  verifyConnectMessage,
  type AuthenticatedConnectEnvelope,
  type ConnectRequest,
  type ConnectResponse,
} from '@akita-protocol/sdk/connect'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SignalSession {
  /** The requestId that identifies this session on the signaling server. */
  requestId: string
  /** The HMAC secret for this session. Put it in the QR code only, never on the signaling server. */
  secret: string
  /** Send a connect request to the peer over the data channel. */
  sendRequest(request: ConnectRequest): void
  /** Wait for the data channel to open, send the request, and wait for a response. */
  waitForResponse(timeoutMs?: number): Promise<ConnectResponse>
  /** Tear down the connection. */
  close(): void
}

// ---------------------------------------------------------------------------
// Implementation
// ---------------------------------------------------------------------------

/**
 * Connect to the liquid-auth signaling server and create a session.
 *
 * The CLI acts as the WebRTC offerer: it generates the requestId, creates
 * the data channel and SDP offer, then waits for the mobile app (answerer)
 * to join via `link` and respond with an SDP answer.
 *
 * @param origin - The signaling server host (e.g. "signal.akita.community")
 * @returns A SignalSession with a requestId and methods to exchange data.
 */
export async function createSignalSession(origin: string): Promise<SignalSession> {
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  const serverUrl = origin.startsWith('http') ? origin : `${local ? 'http' : 'https'}://${origin}`

  const socket: Socket = io(serverUrl, {
    transports: ['websocket'],
    autoConnect: false,
  })

  // Connect socket
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.disconnect()
      reject(new Error(`Timed out connecting to signaling server at ${serverUrl}`))
    }, 15_000)

    socket.on('connect', () => {
      clearTimeout(timeout)
      resolve()
    })
    socket.on('connect_error', (err) => {
      clearTimeout(timeout)
      reject(new Error(`Failed to connect to signaling server: ${err.message}`))
    })

    socket.connect()
  })

  // Generate requestId client-side (liquid-auth convention)
  const requestId = randomUUID()
  const secret = createConnectSecret()
  const consumeNonce = createNonceTracker()

  // Set up WebRTC peer connection
  const pc = new RTCPeerConnection({
    iceServers: [
      {
        urls: [
          'stun:stun.l.google.com:19302',
          'stun:stun1.l.google.com:19302',
          'stun:stun2.l.google.com:19302',
        ],
      },
    ],
  })

  // Create data channel (CLI is the offerer, channel name = 'liquid')
  const dc = pc.createDataChannel('liquid', { ordered: true })

  // Track when data channel is open
  let dcOpen = false
  const dcOpenPromise = new Promise<void>((resolve) => {
    dc.onopen = () => {
      dcOpen = true
      resolve()
    }
  })

  // Response handling
  let responseResolve: ((response: ConnectResponse) => void) | null = null

  dc.onmessage = (event: { data: string }) => {
    try {
      const envelope = JSON.parse(event.data) as AuthenticatedConnectEnvelope<ConnectResponse>
      const data = verifyConnectMessage({ envelope, requestId, secret, consumeNonce })
      if (responseResolve) {
        responseResolve(data)
        responseResolve = null
      }
    } catch {
      // Ignore messages that are not JSON or fail authentication
    }
  }

  // ICE candidate exchange — CLI sends as "offer-candidate"
  pc.onicecandidate = (event: { candidate: InstanceType<typeof RTCIceCandidate> | null }) => {
    if (event.candidate) {
      socket.emit('offer-candidate', {
        candidate: event.candidate.candidate,
        sdpMid: event.candidate.sdpMid,
        sdpMLineIndex: event.candidate.sdpMLineIndex,
      })
    }
  }

  // Buffer incoming ICE candidates until remote description is set
  let remoteDescriptionSet = false
  const candidateBuffer: Array<{ candidate: string; sdpMid: string | null; sdpMLineIndex: number | null }> = []

  // Listen for the answerer's ICE candidates
  socket.on('answer-candidate', async (candidate: { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null }) => {
    if (remoteDescriptionSet) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate))
    } else {
      candidateBuffer.push(candidate)
    }
  })

  // Listen for the answerer's SDP answer
  socket.on('answer-description', async (sdp: string) => {
    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp }))
    remoteDescriptionSet = true

    // Flush buffered ICE candidates
    for (const candidate of candidateBuffer) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate))
    }
    candidateBuffer.length = 0
  })

  // When the mobile app calls link(), the server relays the event to us.
  // At that point we create and send the offer.
  socket.on('link', async () => {
    const offer = await pc.createOffer()
    await pc.setLocalDescription(offer)
    socket.emit('offer-description', offer.sdp)
  })

  // Join the room ourselves so we receive events from peers
  socket.emit('link', { requestId }, () => {
    // ACK — we're in the room now, waiting for a peer
  })

  return {
    requestId,
    secret,

    sendRequest(request: ConnectRequest): void {
      if (!dcOpen) {
        throw new Error('Data channel is not open yet')
      }
      dc.send(JSON.stringify(authenticateConnectMessage({ requestId, secret, payload: request })))
    },

    async waitForResponse(timeoutMs = 120_000): Promise<ConnectResponse> {
      // Wait for data channel to open first
      await dcOpenPromise

      return new Promise<ConnectResponse>((resolve, reject) => {
        const timeout = setTimeout(() => {
          responseResolve = null
          reject(new Error('Timed out waiting for response from mobile app'))
        }, timeoutMs)

        responseResolve = (response) => {
          clearTimeout(timeout)
          resolve(response)
        }
      })
    },

    close(): void {
      dc.close()
      pc.close()
      socket.disconnect()
    },
  }
}
