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
 */
import { randomUUID } from 'node:crypto';
import { io } from 'socket.io-client';
import wrtc from '@roamhq/wrtc';
const { RTCPeerConnection, RTCSessionDescription, RTCIceCandidate } = wrtc;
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
export async function createSignalSession(origin) {
    const serverUrl = origin.startsWith('http') ? origin : `http://${origin}`;
    const socket = io(serverUrl, {
        transports: ['websocket'],
        autoConnect: false,
    });
    // Connect socket
    await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            socket.disconnect();
            reject(new Error(`Timed out connecting to signaling server at ${serverUrl}`));
        }, 15_000);
        socket.on('connect', () => {
            clearTimeout(timeout);
            resolve();
        });
        socket.on('connect_error', (err) => {
            clearTimeout(timeout);
            reject(new Error(`Failed to connect to signaling server: ${err.message}`));
        });
        socket.connect();
    });
    // Generate requestId client-side (liquid-auth convention)
    const requestId = randomUUID();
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
    });
    // Create data channel (CLI is the offerer, channel name = 'liquid')
    const dc = pc.createDataChannel('liquid', { ordered: true });
    // Track when data channel is open
    let dcOpen = false;
    const dcOpenPromise = new Promise((resolve) => {
        dc.onopen = () => {
            dcOpen = true;
            resolve();
        };
    });
    // Response handling
    let responseResolve = null;
    dc.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            if (responseResolve) {
                responseResolve(data);
                responseResolve = null;
            }
        }
        catch {
            // Ignore non-JSON messages
        }
    };
    // ICE candidate exchange — CLI sends as "offer-candidate"
    pc.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit('offer-candidate', {
                candidate: event.candidate.candidate,
                sdpMid: event.candidate.sdpMid,
                sdpMLineIndex: event.candidate.sdpMLineIndex,
            });
        }
    };
    // Buffer incoming ICE candidates until remote description is set
    let remoteDescriptionSet = false;
    const candidateBuffer = [];
    // Listen for the answerer's ICE candidates
    socket.on('answer-candidate', async (candidate) => {
        if (remoteDescriptionSet) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
        }
        else {
            candidateBuffer.push(candidate);
        }
    });
    // Listen for the answerer's SDP answer
    socket.on('answer-description', async (sdp) => {
        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp }));
        remoteDescriptionSet = true;
        // Flush buffered ICE candidates
        for (const candidate of candidateBuffer) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
        }
        candidateBuffer.length = 0;
    });
    // When the mobile app calls link(), the server relays the event to us.
    // At that point we create and send the offer.
    socket.on('link', async () => {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('offer-description', offer.sdp);
    });
    // Join the room ourselves so we receive events from peers
    socket.emit('link', { requestId }, () => {
        // ACK — we're in the room now, waiting for a peer
    });
    return {
        requestId,
        sendRequest(request) {
            if (!dcOpen) {
                throw new Error('Data channel is not open yet');
            }
            dc.send(JSON.stringify(request));
        },
        async waitForResponse(timeoutMs = 120_000) {
            // Wait for data channel to open first
            await dcOpenPromise;
            return new Promise((resolve, reject) => {
                const timeout = setTimeout(() => {
                    responseResolve = null;
                    reject(new Error('Timed out waiting for response from mobile app'));
                }, timeoutMs);
                responseResolve = (response) => {
                    clearTimeout(timeout);
                    resolve(response);
                };
            });
        },
        close() {
            dc.close();
            pc.close();
            socket.disconnect();
        },
    };
}
//# sourceMappingURL=signal.js.map