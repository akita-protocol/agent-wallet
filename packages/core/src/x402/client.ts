import { bytesToBase64 } from 'algosdk'
import type {
  PaymentRequired,
  PaymentBuilder,
  X402FetchResult,
} from './types.js'

/**
 * Build the CAIP-2 network identifier for the connected Algorand network.
 * Format: "algorand:<base64-genesis-hash>"
 */
export function buildNetworkId(genesisHash: Uint8Array): string {
  return `algorand:${bytesToBase64(genesisHash)}`
}

/**
 * Fetch a URL with automatic x402 payment handling.
 *
 * 1. Makes the initial request
 * 2. If the server responds with 402, parses payment requirements
 * 3. Finds requirements matching our network
 * 4. Calls the paymentBuilder to construct and sign the payment
 * 5. Retries the request with the X-PAYMENT header
 *
 * @param ourNetwork  CAIP-2 network identifier for the connected chain
 * @param paymentBuilder  Async function that builds a signed payment from requirements
 * @param url  The URL to fetch
 * @param init  Optional fetch init (method, headers, body, etc.)
 */
export async function x402Fetch(
  ourNetwork: string,
  paymentBuilder: PaymentBuilder,
  url: string,
  init?: RequestInit,
): Promise<X402FetchResult> {
  // Initial request
  const initialResponse = await fetch(url, init)

  if (initialResponse.status !== 402) {
    return {
      status: initialResponse.status,
      headers: Object.fromEntries(initialResponse.headers.entries()),
      body: await initialResponse.text(),
    }
  }

  // Parse payment requirements from response body
  const responseBody = (await initialResponse.json()) as PaymentRequired

  const requirementsList = Array.isArray(responseBody.paymentRequirements)
    ? responseBody.paymentRequirements
    : [responseBody.paymentRequirements]

  const matchingRequirement = requirementsList.find(
    (r) => r.network === ourNetwork,
  )
  if (!matchingRequirement) {
    throw new Error(
      `No payment option for our network (${ourNetwork}). ` +
        `Available: ${requirementsList.map((r) => r.network).join(', ')}`,
    )
  }

  // Build and sign the payment via the provided builder
  const paymentHeader = await paymentBuilder(matchingRequirement)

  // Encode the payment header as base64 JSON
  const headerValue = btoa(JSON.stringify(paymentHeader))

  // Retry with payment header
  const retryResponse = await fetch(url, {
    ...init,
    headers: {
      ...(init?.headers instanceof Headers
        ? Object.fromEntries(init.headers.entries())
        : (init?.headers as Record<string, string> | undefined)),
      'X-PAYMENT': headerValue,
    },
  })

  return {
    status: retryResponse.status,
    headers: Object.fromEntries(retryResponse.headers.entries()),
    body: await retryResponse.text(),
    payment: {
      network: matchingRequirement.network,
      asset: matchingRequirement.asset,
      amount: matchingRequirement.amount,
      payTo: matchingRequirement.payTo,
    },
  }
}
