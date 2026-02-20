import { SignedTransaction, encodeMsgpack, type TransactionSigner } from 'algosdk'
import type { IntermezzoConfig } from '../types.js'
import type { WalletProvider } from './types.js'

interface AuthState {
  vaultToken: string
  accessToken: string
  expiresAt: number
}

export class IntermezzoWalletProvider implements WalletProvider {
  readonly name = 'intermezzo'

  private config: IntermezzoConfig
  private auth: AuthState | null = null
  private cachedAddress: string | null = null

  constructor(config: IntermezzoConfig) {
    this.config = config
  }

  /**
   * Two-step authentication:
   * 1. POST {vaultUrl}/v1/auth/approle/login → vault_token
   * 2. POST {apiUrl}/v1/auth/sign-in with { vault_token } → access_token (JWT)
   */
  private async authenticate(): Promise<AuthState> {
    // Return cached tokens if still valid (with 60s buffer)
    if (this.auth && Date.now() < this.auth.expiresAt - 60_000) {
      return this.auth
    }

    // Step 1: Vault AppRole login
    const vaultRes = await fetch(`${this.config.vaultUrl}/v1/auth/approle/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role_id: this.config.roleId,
        secret_id: this.config.secretId,
      }),
    })

    if (!vaultRes.ok) {
      throw new Error(`Vault auth failed: ${vaultRes.status} ${vaultRes.statusText}`)
    }

    const vaultData = (await vaultRes.json()) as {
      auth: { client_token: string; lease_duration: number }
    }
    const vaultToken = vaultData.auth.client_token

    // Step 2: Exchange vault_token for Pawn JWT
    const pawnRes = await fetch(`${this.config.apiUrl}/v1/auth/sign-in`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vault_token: vaultToken }),
    })

    if (!pawnRes.ok) {
      throw new Error(`Pawn sign-in failed: ${pawnRes.status} ${pawnRes.statusText}`)
    }

    const pawnData = (await pawnRes.json()) as { access_token: string }

    this.auth = {
      vaultToken,
      accessToken: pawnData.access_token,
      expiresAt: Date.now() + vaultData.auth.lease_duration * 1000,
    }

    return this.auth
  }

  async getAddress(): Promise<string> {
    if (this.cachedAddress) return this.cachedAddress

    const { accessToken } = await this.authenticate()

    const res = await fetch(
      `${this.config.apiUrl}/v1/wallet/users/${this.config.keyName}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    )

    if (!res.ok) {
      throw new Error(`Failed to get address: ${res.status} ${res.statusText}`)
    }

    const data = (await res.json()) as { public_address: string }
    this.cachedAddress = data.public_address
    return data.public_address
  }

  getSigner(): TransactionSigner {
    return async (txnGroup, indexesToSign) => {
      const { vaultToken } = await this.authenticate()

      const result = new Array<Uint8Array>(txnGroup.length)

      for (const i of indexesToSign) {
        const txn = txnGroup[i]
        const bytesToSign = txn.bytesToSign()

        // Sign via Vault transit engine
        const res = await fetch(
          `${this.config.vaultUrl}/v1/pawn/users/sign/${this.config.keyName}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Vault-Token': vaultToken,
            },
            body: JSON.stringify({
              input: Buffer.from(bytesToSign).toString('base64'),
            }),
          },
        )

        if (!res.ok) {
          throw new Error(`Vault sign failed: ${res.status} ${res.statusText}`)
        }

        const data = (await res.json()) as {
          data: { signature: string }
        }

        // Vault returns "vault:v1:<base64-sig>" — extract the ed25519 signature
        const sigParts = data.data.signature.split(':')
        const sigBytes = new Uint8Array(Buffer.from(sigParts[sigParts.length - 1], 'base64'))

        const signedTxn = new SignedTransaction({ txn, sig: sigBytes })
        result[i] = encodeMsgpack(signedTxn)
      }

      return result
    }
  }
}
