# AGENTS.md

Guidance for AI coding agents working in this repository. People are welcome to read it too.

## What this repository is

Templates, examples and reference docs for building on EVE Frontier: Move contracts that extend the game's structures, scripts that call them, and dApps.

This is the scaffold for Cycle 8. Cycle 8's world contracts are deployed, and can be used on a server where Cycle 8 is live. They are still in development, so details may still change. The Cycle 7 code is at the [`cycle-7` tag](https://github.com/evefrontier/builder-scaffold/tree/cycle-7).

In Cycle 8, builders can program **storage** (inventories) and **power** (power grids, generators and fuel). Gates, turrets and network nodes are not part of the Cycle 8 contracts, so don't write code for them. Extensions are replaced by **actions and requirements**: see [`examples/trading-post`](examples/trading-post/README.md) and [Writing Your Own Rules](docs/writing-rules.md).

Work in `examples/` and use the docs in `docs/`. `dapps/` is a dApp template on the Cycle 8 dapp-kit (0.2.1); with `VITE_EVE_WORLD_TIER` left empty it reads Stillness.

## Where things are

- **Examples:** each folder in [`examples/`](examples/) is one example, with a `README.md` (the short version) and a `TUTORIAL.md` (the full walkthrough). Start with [`examples/trading-post/`](examples/trading-post/README.md).
- **Reference:** [`docs/`](docs/README.md) has the detailed Cycle 8 reference, such as [items, fuel and units](docs/items-fuel-and-units.md). Each page names the world-contracts snapshot it describes.
- **The world-contracts version:** [`examples/world.env`](examples/world.env) sets the snapshot image all the examples run against, and they share one local network ([`examples/localnet/`](examples/localnet/)). Once it has started, `examples/vendor/` holds the world's Move sources for that snapshot. The world SDK is the npm package `@evefrontier/world-sdk`, at the version pinned in each example's `package.json`, which matches the snapshot. Read those, not a newer world-contracts checkout, when you need the exact code.
- **High-level docs:** the builder documentation at https://docs.evefrontier.com/cycle/8 explains the ideas, such as entities, components, actions and requirements, and links back here for detail. To read the docs site:
  - Every page is also served as Markdown: add `.md` to its URL.
  - https://docs.evefrontier.com/llms.txt lists every page.
  - Its MCP server, at https://docs.evefrontier.com/~gitbook/mcp, searches and reads the docs.
  - Stick to the pages under `/cycle-8/`, as `llms.txt` lists them. The pages under `/cycle-7-historic/` describe Cycle 7, whose code is at the `cycle-7` tag. Links that start with `/cycle/8/` redirect to the same pages.
  - [Building with an AI Agent](https://docs.evefrontier.com/cycle/8/building-with-an-ai-agent) covers setting up an agent for EVE Frontier.

## Running an example

From the example's folder, for example `examples/trading-post`:

| Command               | What it does                                                   |
| --------------------- | -------------------------------------------------------------- |
| `pnpm localnet:start` | Starts a local Sui network with the world deployed, in Docker  |
| `pnpm install`        | Installs the examples' packages                                |
| `pnpm all`            | Runs every step, each checking its own result                  |
| `pnpm move:test`      | Runs the Move unit tests, inside the local network's container |
| `pnpm typecheck`      | Typechecks the TypeScript                                      |
| `pnpm lint`           | Biome's lint and format check (`pnpm lint:fix` fixes)          |
| `pnpm localnet:stop`  | Removes the network and all its state                          |

You need Docker, the latest Node.js 26 release and pnpm 12 or later. You don't need the Sui CLI: on localnet the Sui commands run inside the container. The commands work the same on macOS, Linux and Windows.

The examples run against the world-contracts release in `examples/world.env`, the one Stillness runs. To try a newer release, put its image in `examples/world.local.env` (not committed) and restart the network: see the README's "Trying a newer world-contracts release". Don't change `world.env` for that. When Stillness moves to a new world-contracts release, these move together to that release: `WORLD_IMAGE` in `examples/world.env`, the world-contracts links, the examples' `@evefrontier/world-sdk` pins, and the world SDK override in `dapps/pnpm-workspace.yaml`. If that release has no world SDK on npm, use the next one whose SDK code is the same: Stillness runs `v1.1.31`, and the SDK pins are 1.1.32.

To check a change, run `pnpm typecheck`, `pnpm lint`, `pnpm move:test` and `pnpm all`. Biome formats and lints the code with the settings in the root `biome.json`; `pnpm lint:fix` applies its fixes. If an example has a `TUTORIAL.md`, its code blocks quote the code: when you change quoted code, update the tutorial to match.

## Safety

- **Localnet first.** Build and test on the local network. Its test accounts' private keys are public: never use them on any other network.
- **Never put a private key or seed phrase in chat,** in a file you commit, or in a command line. If the user pastes one, tell them to treat it as exposed.
- **Check what you sign.** Before publishing a package or sending a transaction on a public network, say which network, which address signs, and what the transaction does, and wait for the user to confirm. `publish:trade` prints the network first; on testnet it stops unless the Sui CLI's active environment is `testnet`.
- Cycle 8 is live on Stillness, but the examples are tested on localnet only. The trading post's testnet path is not yet verified.

## Conventions

- Reader-facing text says "Cycle 8". Name a world-contracts version (such as `v1.1.31`) only in technical detail.
- Things that are not settled yet say "currently" or "not yet".
- Keep pull requests small, one change each. See [CONTRIBUTING.md](CONTRIBUTING.md).
