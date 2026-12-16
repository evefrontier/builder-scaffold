# Reference DApp Starter Template

> [!NOTE]
> **Cycle 8.** This template uses `@evefrontier/dapp-kit` 0.2.1, the Cycle 8 version that reads world entities. With `VITE_EVE_WORLD_TIER` left empty, it reads Stillness. Cycle 8 is still in development, so the API may still change. To try it, add a Stillness assembly's in-game ID to the address, such as `?itemId=1000000012345`. For a dApp that makes trades on a local network, see the [trading post's dApp](../examples/trading-post/dapp/).

This dApp was created using `@mysten/create-dapp` that sets up a basic React
Client dApp using the following tools:

- [React](https://react.dev/) as the UI framework
- [TypeScript](https://www.typescriptlang.org/) for type checking
- [Vite](https://vitejs.dev/) for build tooling
- [Radix UI](https://www.radix-ui.com/) for pre-built UI components
- [Biome](https://biomejs.dev/) for linting and formatting
- [`@evefrontier/dapp-kit`](https://sui-docs.evefrontier.com/) for connecting to
  wallets and loading Frontier data
- [`@mysten/dapp-kit-react`](https://sdk.mystenlabs.com/dapp-kit) for extended Sui React hooks
- [pnpm](https://pnpm.io/) 12 or later for package management

## Features and where to find them

| Step  | Feature                               | What to use                                                                                                                                                                                                                                                                                                                                | Where                                 |
| ----- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| **1** | **Provider setup**                    | `EveFrontierProvider(queryClient)` wraps the app. Composes: QueryClientProvider (React Query), DAppKitProvider (Mysten Sui client + wallet), VaultProvider (EVE wallet/connection), SmartObjectProvider (the selected world entity), NotificationProvider (toasts).                                                                        | `src/main.tsx`                        |
| **2** | **Wallet connection**                 | `useConnection()` (`@evefrontier/dapp-kit`) → handleConnect, handleDisconnect, isConnected, walletAddress, hasEveVault. `useCurrentAccount()` (`@mysten/dapp-kit-react`) → account for UI. `abbreviateAddress()` for display. Connect/disconnect and show abbreviated address in header.                                                   | `src/App.tsx`                         |
| **3** | **Wallet status**                     | Same hooks (useConnection, useCurrentAccount) drive both header and status block; state stays in sync. Reading state: connected vs not, address (full or abbreviated).                                                                                                                                                                     | `src/App.tsx`, `src/WalletStatus.tsx` |
| **4** | **World entity**                      | `useSmartObject()` (`@evefrontier/dapp-kit`) reads the entity chosen by `VITE_OBJECT_ID` or the `?itemId=` URL param. Returns entity (its parsed components: metadata, power grid, inventories, actions), entityOwner (who holds its AccessCap), loading, error and refetch. `refetch()` re-runs the query; same pattern after a mutation. | `src/EntityInfo.tsx`                  |
| **5** | **GraphQL helpers (optional)**        | When useSmartObject isn't enough: `fetchEntity()` and `parseEntity()`, `fetchEntityOwner()`, `getOwnedObjectsByType()`, `executeGraphQLQuery()`, `getObjectWithJson()`, etc. (`@evefrontier/dapp-kit`)                                                                                                                                     | `src/queries.ts`                      |
| **6** | **Sponsored transactions (optional)** | `useSponsoredTransaction()` (`@evefrontier/dapp-kit`). Supported only by wallets that implement the EVE Frontier feature (e.g. EVE Vault). Catch `WalletSponsoredTransactionNotSupportedError` and show "Use EVE Vault for sponsored tx".                                                                                                  | Not in template; add when needed      |
| **7** | **Mysten layer**                      | `useDAppKit()` (`@mysten/dapp-kit-react`) → signAndExecuteTransaction, signTransaction, signPersonalMessage. For raw RPC or network: `useCurrentClient()`, `useCurrentNetwork()`. Prefer `@evefrontier/dapp-kit` for connection and EVE data.                                                                                              | `src/WalletStatus.tsx`                |

## Starting your dApp

Copy `.envsample` to `.env` and set the entity and the world tier to read.

To install dependencies you can run:

```bash
pnpm install
```

To start your dApp in development mode run:

```bash
pnpm dev
```

## Building

To build your app for deployment, run:

```bash
pnpm build
```
