# Builder Scaffold (Cycle 8)

Templates, examples and reference docs for building on EVE Frontier.

> **This branch is the scaffold for Cycle 8.** Cycle 8's world contracts are still in development and not yet publicly deployed. This branch is in progress, and merges into `main` when they are deployed. For the current game, use the [`main` branch](https://github.com/evefrontier/builder-scaffold/tree/main).

In Cycle 8, builders can program **storage** (inventories) and **power** (power grids, generators and fuel). Gates, turrets and network nodes are not part of the Cycle 8 contracts. Extensions are replaced by **actions and requirements**: the [trading post](./examples/trading-post/README.md) shows how.

## Quickstart

You need [Docker](https://docs.docker.com/get-docker/), [Node.js](https://nodejs.org/) 26 or later, and [pnpm](https://pnpm.io/installation) 12 or later. You don't need the Sui CLI.

```bash
git clone -b cycle-8 https://github.com/evefrontier/builder-scaffold.git
cd builder-scaffold/examples/trading-post
pnpm localnet:start   # a local network with the world deployed; first run downloads about 2 GB
pnpm install
pnpm all              # every step, each checking its own result
```

Then follow the [trading post tutorial](./examples/trading-post/TUTORIAL.md).

## What's in this repo

| Area                                      | Purpose                                                                                                                               |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| [examples/](./examples/README.md)         | Runnable examples, each with a tutorial: a trading post, power automation, and a dashboard with alerts. They share one local network. |
| [docs/](./docs/README.md)                 | The Cycle 8 reference: architecture, writing your own rules, items, fuel and units, and events.                                       |
| [AGENTS.md](./AGENTS.md)                  | Guidance for AI coding agents working in this repository.                                                                             |
| [dapps/](./dapps/readme.md)               | A dApp template, on the Cycle 8 dapp-kit alpha.                                                                                         |
| [docker/](./docker/readme.md)             | A dev container with the Sui CLI, Node.js and pnpm.                                                                                   |
| [zklogin/](./zklogin/readme.md)           | zkLogin CLI for OAuth-based signing (optional).                                                                                       |
| [rust-scripts/](./rust-scripts/readme.md) | Rust examples using the Sui Rust SDK (planned).                                                                                       |

The builder documentation at [docs.evefrontier.com](https://docs.evefrontier.com/cycle/8) explains the ideas and links here for the detail.

## Contributing

Contributions welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and open an issue or feature request before submitting PRs.
