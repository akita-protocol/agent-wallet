/**
 * x402 protocol types for Algorand.
 *
 * Follows the x402 v2 spec for AVM chains.
 * Network identifiers use CAIP-2 format: "algorand:<base64-genesis-hash>"
 */

/** What the server demands in the 402 response body */
export interface PaymentRequirements {
  /** Payment scheme, e.g. "exact" */
  scheme: string
  /** CAIP-2 network identifier, e.g. "algorand:SGO1GKSzy..." */
  network: string
  /** ASA ID as a string (e.g. "31566704" for USDC) */
  asset: string
  /** Amount in atomic units as a string */
  amount: string
  /** Algorand address to pay */
  payTo: string
  /** Maximum seconds before payment expires */
  maxTimeoutSeconds: number
  /** Extra data (fee abstraction, decimals, etc.) */
  extra: {
    feePayer?: string
    decimals?: number
    [key: string]: unknown
  }
}

/** Resource info optionally included in the 402 response */
export interface ResourceInfo {
  url: string
  description?: string
  mimeType?: string
}

/** The full 402 response body */
export interface PaymentRequired {
  /** One or more accepted payment options */
  paymentRequirements: PaymentRequirements | PaymentRequirements[]
  /** Optional resource metadata */
  resource?: ResourceInfo
}

/** The inner payload sent in the X-PAYMENT header */
export interface ExactAvmPayload {
  /** Base64-encoded msgpack transactions in the atomic group */
  paymentGroup: string[]
  /** Index of the actual payment transaction within the group */
  paymentIndex: number
}

/** The full X-PAYMENT header value (JSON, then base64-encoded) */
export interface PaymentHeader {
  x402Version: 2
  scheme: string
  network: string
  payload: ExactAvmPayload
}

/** Builds a signed payment for the given x402 requirements */
export type PaymentBuilder = (
  requirements: PaymentRequirements,
) => Promise<PaymentHeader>

/** Result returned by x402Fetch when a payment was made */
export interface X402FetchResult {
  status: number
  headers: Record<string, string>
  body: string
  payment?: {
    network: string
    asset: string
    amount: string
    payTo: string
  }
}
