# Builder Scaffold (Cycle 8)

Templates, examples and reference docs for building on EVE Frontier.

> **This is the scaffold for Cycle 8.** Cycle 8's world contracts are deployed, and you can use them on a server where Cycle 8 is live. They are still in development, so details may still change. For the Cycle 7 examples, use the [`cycle-7` tag](https://github.com/evefrontier/builder-scaffold/tree/cycle-7).

In Cycle 8, builders can program **storage** (inventories) and **power** (power grids, generators and fuel). Gates, turrets and network nodes are not part of the Cycle 8 contracts. Extensions are replaced by **actions and requirements**: the [trading post](./examples/trading-post/README.md) shows how.

## Quickstart

You need [Docker](https://docs.docker.com/get-docker/), the latest [Node.js](https://nodejs.org/) 26 release, and [pnpm](https://pnpm.io/installation) 12 or later. You don't need the Sui CLI.

```bash
git clone https://github.com/evefrontier/builder-scaffold.git
cd builder-scaffold/examples/trading-post
pnpm localnet:start
pnpm install
pnpm all
```

`pnpm localnet:start` runs a local network with the world deployed. Its first run downloads about 2 GB. `pnpm all` runs every step, each checking its own result.

Then follow the [trading post tutorial](./examples/trading-post/TUTORIAL.md).

## Trying a newer world-contracts release

The examples run against the world-contracts release that Stillness runs, `v1.1.31`, set in [`examples/world.env`](./examples/world.env), with world SDK 1.1.32 (the same SDK code; 1.1.31 isn't on npm). Newer releases add features that a server gets when it is upgraded to them. To try one on your local network, create `examples/world.local.env` (it is not committed) with the release's snapshot image:

```bash
WORLD_IMAGE=ghcr.io/evefrontier/world-contracts:1.1.32-snapshot
```

Then restart the network, from any example's folder:

```bash
pnpm localnet:stop
pnpm localnet:start
```

The [releases](https://github.com/evefrontier/world-contracts/releases) say what each version changes, and the [image list](https://github.com/evefrontier/world-contracts/pkgs/container/world-contracts) has every snapshot. The examples are tested against `world.env`'s release, and the world SDK stays at the version they pin, so a newer release may need changes. Delete `world.local.env` and restart to go back.

## What's in this repo

| Area                                      | Purpose                                                                                                                               |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| [examples/](./examples/README.md)         | Runnable examples, each with a tutorial: a trading post, power automation, and a dashboard with alerts. They share one local network. |
| [docs/](./docs/README.md)                 | The Cycle 8 reference: architecture, writing your own rules, items, fuel and units, and events.                                       |
| [AGENTS.md](./AGENTS.md)                  | Guidance for AI coding agents working in this repository.                                                                             |
| [dapps/](./dapps/readme.md)               | A dApp template, on the Cycle 8 dapp-kit.                                                                                             |
| [docker/](./docker/readme.md)             | A dev container with the Sui CLI, Node.js and pnpm.                                                                                   |
| [zklogin/](./zklogin/readme.md)           | zkLogin CLI for OAuth-based signing (optional).                                                                                       |
| [rust-scripts/](./rust-scripts/readme.md) | Rust examples using the Sui Rust SDK (planned).                                                                                       |

The builder documentation at [docs.evefrontier.com](https://docs.evefrontier.com/cycle/8) explains the ideas and links here for the detail.

## Contributing

Contributions welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and open an issue or feature request before submitting PRs.
