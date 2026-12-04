/**
 * The wallet connection. dApp Kit uses our client, so wallets sign
 * transactions built against the same network and package names as the rest
 * of the dApp. Wallets that follow the Sui wallet standard, such as EVE Vault,
 * are detected in the browser.
 */
import { createDAppKit } from '@mysten/dapp-kit-react'
import { client, config } from './config'

export const dAppKit = createDAppKit({
  networks: [config.network],
  defaultNetwork: config.network,
  createClient: () => client,
  // Slush, Mysten's web wallet, doesn't hold Frontier characters.
  slushWalletConfig: null,
})

// Lets the dApp Kit hooks know this instance's types.
declare module '@mysten/dapp-kit-react' {
  interface Register {
    dAppKit: typeof dAppKit
  }
}
