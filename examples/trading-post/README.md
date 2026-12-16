# Trading Post (Cycle 8)

An example for building on EVE Frontier's **Cycle 8 world contracts** ([world-contracts](https://github.com/evefrontier/world-contracts)). It runs on a local Sui network that you start with one command, and every step checks its own result, so you can confirm it works before you change anything.

> **Early.** Cycle 8's world contracts are still in development, and this example runs on a local network only. It is pinned to one world-contracts snapshot image (see [`examples/world.env`](../world.env)) and tested against it.

Everything in this README runs from this folder:

```bash
cd examples/trading-post
```

The full walkthrough is **[Tutorial: Trade at a Trading Post](TUTORIAL.md)**. This README is the short version.

## What you build

A **trading post**: a player's storage structure that other players trade with when they dock. Four examples, each building on the last:

| #   | Example                                | What it adds                                                 | Move code                                             |
| --- | -------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------- |
| 1   | Barter: 10 ore for 2 kg of fuel        | An owner action built from the game's inventory requirements | None                                                  |
| 2   | Barter for allowlisted characters only | Your own requirement type: an allowlist                      | [`allowlist.move`](move/trade/sources/allowlist.move) |
| 3   | Barter with a 5 EVE fee                | Your own requirement type: a payment                         | [`payment.move`](move/trade/sources/payment.move)     |
| 4   | Shop: 2 kg of fuel for 20 EVE          | A payment instead of an item                                 | Same as 3                                             |

Then a **dApp** in [`dapp/`](dapp/) shows the trading post's stock, finds your docked ship, and runs any of the four trades from the browser.

## Requirements

- [Docker](https://docs.docker.com/get-docker/)
- the latest [Node.js](https://nodejs.org/) 26 release, and [pnpm](https://pnpm.io/installation) 12 or later

You don't need the Sui CLI. On localnet, the Sui commands run inside the local network's container.

The commands work the same on macOS, Linux and Windows. On Windows, use either [WSL 2](https://learn.microsoft.com/windows/wsl/install) with this repository in your WSL home folder (not under `/mnt/c`), or a native checkout on an NTFS drive. FAT32 and exFAT drives don't work, because pnpm needs links that they don't support. In PowerShell, if `pnpm` fails with "running scripts is disabled on this system", allow it with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` (no administrator rights needed).

## Run it

```bash
pnpm localnet:start
pnpm install
pnpm all
```

The first `localnet:start` downloads the image, about 2 GB. `pnpm all` runs every step below, in order, and stops at the first failure.

Or one step at a time:

| Step                           | Who                      | What it does                                                                                                 |
| ------------------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `pnpm game:setup`              | The game (localnet only) | Creates the trading post and two ships, powers them, loads items, docks the ships, and gives the players EVE |
| `pnpm publish:trade`           | Seller                   | Publishes [`move/trade`](move/trade)                                                                         |
| `pnpm 1:setup`, `pnpm 1:trade` | Seller, then buyer       | Example 1                                                                                                    |
| `pnpm 2:setup`, `pnpm 2:trade` | Seller, then buyer       | Example 2                                                                                                    |
| `pnpm 3:setup`, `pnpm 3:trade` | Seller, then buyer       | Example 3                                                                                                    |
| `pnpm 4:setup`, `pnpm 4:trade` | Seller, then buyer       | Example 4                                                                                                    |
| `pnpm balances`                | Anyone                   | Prints the item and EVE balances                                                                             |
| `pnpm dapp`                    | Buyer                    | Starts the dApp at http://localhost:5173                                                                     |

Each `trade` step prints balances before and after, checks that they moved by exactly what the action says, and then checks that a bad trade is refused (asking for too much, a player who isn't on the allowlist, or the wrong payment).

`pnpm move:test` runs the Move unit tests, with the Sui CLI inside the local network's container, so the network must be running. `pnpm localnet:stop` removes the local network and all its state.

## The local network

`pnpm localnet:start` runs a world-contracts **snapshot image**: a local Sui network with the world contracts already deployed, plus the Postgres database its indexer uses. All the examples share this network, so it is set up one level up, in `examples/`: the image is set in [`examples/world.env`](../world.env), the commands are in [`examples/localnet/`](../localnet/), and it copies the deployment details into `examples/vendor/localnet/`, where the scripts read them. You can run `pnpm localnet:start` and `pnpm localnet:stop` from `examples/` or from any example's folder.

To run against another image, such as one built from your own world-contracts changes, create `examples/world.local.env` next to `examples/world.env` (it is not committed) and set `WORLD_IMAGE` to your image's tag. The commands then run against your contracts, so `pnpm all` checks whether your changes break the example.

```
WORLD_IMAGE=world-contracts:my-change-snapshot
WORLD_CONTRACTS_SOURCES=../../world-contracts
```

The example also needs the world's Move sources from the same commit as the image. The snapshot images don't include them yet, so `localnet:start` fetches them for the image's commit. An image you built yourself has no commit label, so also set `WORLD_CONTRACTS_SOURCES` to the world-contracts checkout you built it from, relative to `examples/`. That checkout is only read, never changed.

The world SDK comes from npm, at the snapshot's version. If your changes touch the SDK too, build it in your checkout (`pnpm --filter @evefrontier/world-sdk build`) and point the examples at it with an override at the end of `examples/pnpm-workspace.yaml`, then run `pnpm install`. Remove the override when you're done.

```yaml
overrides:
  '@evefrontier/world-sdk': link:../../world-contracts/sdk/world-sdk
```

How snapshot images are run and built is in world-contracts' [Docker README](https://github.com/evefrontier/world-contracts/blob/main/docker/README.md#snapshot-image). Building one locally is not yet documented there: see `scripts/bake-snapshot-image.sh` and the `snapshot` mode of `docker/entrypoint-integration.sh` for how it is done.

## The players

The local network has public test accounts. Their keys are in `examples/vendor/localnet/accounts.json`. **Never use them anywhere else.**

| Account                        | Role                                                            |
| ------------------------------ | --------------------------------------------------------------- |
| `PLAYER_A`                     | Seller: owns the trading post                                   |
| `PLAYER_B`                     | Buyer: owns a ship docked at the trading post, on the allowlist |
| `PLAYER_C`                     | Outsider: owns a docked ship, not on the allowlist              |
| `ADMIN`, `SPONSOR`, `EXCHANGE` | The game, used only by `game:setup`                             |

## Layout

```
TUTORIAL.md        the full walkthrough
move/trade/        Move package: allowlist and payment requirements, with unit tests
scripts/src/
  lib/world.ts     transaction builders shared by the scripts and the dApp
  lib/context.ts   network, keys, and IDs
  lib/steps.ts     enable, trade, and check
  game/setup.ts    the game stand-in for localnet
  examples/        rules.ts, and setup.ts and trade.ts for each example
dapp/              React dApp (Vite, @mysten/dapp-kit-react)
```

Shared by all the examples, in `examples/`:

```
world.env          the snapshot image the examples run against
localnet/          localnet.ts (start, stop, move-test) and compose.yaml for the local network
vendor/            created by localnet:start: deployment details and Move sources
```

## Reading events

The local network runs Sui's GraphQL service. Open <http://127.0.0.1:9125/graphql> in a browser for a query editor (GraphiQL). Each sale emits a `Paid` event from the trade package. After `pnpm all`, its package ID is `tradePackage` in `scripts/.state/localnet.json`:

```graphql
{
  events(last: 10, filter: { type: "<trade package ID>::payment::Paid" }) {
    nodes {
      timestamp
      contents {
        json
      }
    }
  }
}
```

Swap the type for `<inventory original ID>::item::ItemDeposited` to see items arriving in each inventory. The original ID is in `examples/vendor/localnet/world.json` under `packages.inventory.originalId`. Numbers come back as strings. [Events](../../docs/events.md) lists every world event and its fields, and the [dashboard](../dashboard/README.md) reads them in code.

## Public servers

Cycle 8's contracts are live on Stillness, but this example has only been tested on localnet. The scripts already take `--network testnet` (for example `pnpm publish:trade --network testnet`) and read [`scripts/testnet.example.json`](scripts/testnet.example.json) for a server on Sui testnet, but that path is not yet verified. With `--network testnet`, `publish:trade` uses your own Sui CLI and stops unless its active environment is `testnet`. On a real server, the game does everything `game:setup` does, so you skip that step and fill in your own object IDs. To build calls for Stillness with the world SDK at the version pinned here, see [Pointing the SDK at Stillness](https://docs.evefrontier.com/cycle/8/tools/interfacing-with-the-eve-frontier-world): `getWorldConfig('live')` doesn't work in that version yet.

## Wallets

The dApp signs with a connected wallet such as [EVE Vault](https://docs.evefrontier.com/eve-vault/introduction-to-eve-vault). On localnet it also offers the test accounts, so you can try it without a wallet. To use EVE Vault on localnet, turn on its dev mode and load a test account's key (see [Developer & Localnet](https://docs.evefrontier.com/eve-vault/developer-and-localnet)).

## Known gaps

- The world SDK imports Node modules, so the dApp swaps them for stubs ([`dapp/src/node-stubs.ts`](dapp/src/node-stubs.ts)).
- On chain, a ship and a structure are the same kind of object: an assembly, made of the modules fitted to it. There is no separate ship type or ship module. On localnet the game stand-in builds each ship as a plain storage unit (an entity with a power grid and one inventory), as world-contracts' own tests do, because that is all a trade needs.
- On localnet every inventory's component ID is `1` (`LOCAL_INVENTORY` in [`scripts/src/lib/context.ts`](scripts/src/lib/context.ts)). On a real server the game chooses each inventory's component ID, so don't assume `1`.
- Players enable two owner actions on their own ship (`ship_withdraw`, `ship_deposit`) before trading. The trade steps and the dApp do this for you the first time.
