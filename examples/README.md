# Examples (Cycle 8)

Runnable examples for the Cycle 8 world contracts. Each folder is one example, with a `README.md` (the short version) and a `TUTORIAL.md` (the full walkthrough).

| Example                                        | What it shows                                                                                                                       |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [trading-post](trading-post/README.md)         | Players trade with a storage structure: barter, an allowlist, a fee and a shop, with your own Move rules and a dApp                 |
| [power-automation](power-automation/README.md) | A script keeps a structure's modules powered in the owner's order, recovers from a trip, and never trips the grid itself            |
| [dashboard](dashboard/README.md)               | A web page and an alerts script for a structure's stock, fuel and events, warning when fuel runs low or stock drops below a minimum |

## The shared local network

All the examples run on one local Sui network, set up in this folder:

- [`world.env`](world.env) sets the world-contracts snapshot image the examples are built and tested against.
- [`localnet/`](localnet/) starts and stops it: `pnpm localnet:start` and `pnpm localnet:stop`, from this folder or from any example's folder.
- `vendor/` is created by `localnet:start`. It holds the deployment details, the world's Move sources and the world SDK.
- One pnpm workspace covers all the examples, so `pnpm install` from any folder installs them all.

You need Docker, Node.js 26 or later and pnpm 12 or later. You don't need the Sui CLI.

```bash
pnpm localnet:start   # first run downloads the image: about 2 GB
pnpm install          # after localnet:start, which provides the world SDK
pnpm typecheck        # every example
```

To run against your own world-contracts changes, see [The local network](trading-post/README.md#the-local-network) in the trading post's README.
