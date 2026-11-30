# AGENTS.md

Guidance for AI coding agents working in this repository. People are welcome to read it too.

## What this repository is

Templates, examples and reference docs for building on EVE Frontier: Move contracts that extend the game's structures, scripts that call them, and dApps.

This is the `cycle-8` branch. It merges into `main` when Cycle 8 goes live. It has two generations of code side by side:

| Area | For | World contracts |
| --- | --- | --- |
| [`examples/`](examples/) and the reference in [`docs/`](docs/README.md) | Cycle 8 | v1, run locally from a world-contracts snapshot image |
| `move-contracts/`, `ts-scripts/`, `setup-world/`, `dapps/` and the flow guides in `docs/` | The current game | The Cycle 7 `world` package |

Cycle 8 code doesn't work with the Cycle 7 parts, and the other way round. Unless the user says otherwise, work in `examples/` and use the Cycle 8 docs.

## Where things are

- **Examples:** each folder in [`examples/`](examples/) is one example, with a `README.md` (the short version) and a `TUTORIAL.md` (the full walkthrough). Start with [`examples/trading-post/`](examples/trading-post/README.md).
- **Reference:** [`docs/`](docs/README.md) has the detailed Cycle 8 reference, such as [items, fuel and units](docs/items-fuel-and-units.md). Each page names the world-contracts snapshot it describes.
- **The world-contracts version:** [`examples/world.env`](examples/world.env) sets the snapshot image all the examples run against, and they share one local network ([`examples/localnet/`](examples/localnet/)). Once it has started, `examples/vendor/` holds the world's Move sources and SDK for that snapshot. Read those, not a newer world-contracts checkout, when you need the exact code.
- **High-level docs:** the builder documentation at https://docs.evefrontier.com/cycle/8 explains the ideas, such as entities, components, actions and requirements, and links back here for detail. (It goes live when Cycle 8's docs are published.)

## Running an example

From the example's folder, for example `examples/trading-post`:

```bash
pnpm localnet:start   # a local Sui network with the world deployed, in Docker
pnpm install          # after localnet:start, which provides the world SDK
pnpm all              # every step, each checking its own result
pnpm move:test        # Move unit tests, inside the local network's container
pnpm typecheck
pnpm localnet:stop    # removes the network and all its state
```

You need Docker, Node.js 24 or later and pnpm. You don't need the Sui CLI: on localnet the Sui commands run inside the container. The commands work the same on macOS, Linux and Windows.

To check a change, run `pnpm typecheck`, `pnpm move:test` and `pnpm all`. If an example has a `TUTORIAL.md`, its code blocks quote the code: when you change quoted code, update the tutorial to match.

## Safety

- **Localnet first.** Build and test on the local network. Its test accounts' private keys are public: never use them on any other network.
- **Never put a private key or seed phrase in chat,** in a file you commit, or in a command line. If the user pastes one, tell them to treat it as exposed.
- **Check what you sign.** Before publishing a package or sending a transaction on a public network, say which network, which address signs, and what the transaction does, and wait for the user to confirm. `publish:trade` prints the network first; on testnet it stops unless the Sui CLI's active environment is `testnet`.
- Cycle 8's contracts are not yet on a public server, so the examples currently run on localnet only.

## Conventions

- Reader-facing text says "Cycle 8". Name a world-contracts version (such as `dev-v1.1.19`) only in technical detail.
- Things that are not settled yet say "currently" or "not yet".
- Keep pull requests small, one change each. See [CONTRIBUTING.md](CONTRIBUTING.md).
