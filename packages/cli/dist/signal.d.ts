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
import type { ConnectRequest, ConnectResponse } from '@akita-protocol/sdk/connect';
export interface SignalSession {
    /** The requestId that identifies this session on the signaling server. */
    requestId: string;
    /** Send a connect request to the peer over the data channel. */
    sendRequest(request: ConnectRequest): void;
    /** Wait for the data channel to open, send the request, and wait for a response. */
    waitForResponse(timeoutMs?: number): Promise<ConnectResponse>;
    /** Tear down the connection. */
    close(): void;
}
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
export declare function createSignalSession(origin: string): Promise<SignalSession>;
//# sourceMappingURL=signal.d.ts.map