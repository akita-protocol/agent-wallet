import { makeBasicAccountTransactionSigner, type Account, type TransactionSigner } from 'algosdk'
import type { WalletProvider } from './types.js'

export class LocalWalletProvider implements WalletProvider {
  readonly name = 'local'

  private account: Account
  private signer: TransactionSigner

  constructor(account: Account) {
    this.account = account
    this.signer = makeBasicAccountTransactionSigner(account)
  }

  async getAddress(): Promise<string> {
    return this.account.addr.toString()
  }

  getSigner(): TransactionSigner {
    return this.signer
  }
}
