# Docs

## Cycle 8 reference

Detailed reference for the Cycle 8 world contracts. Each page names the world-contracts snapshot it describes, the one the [examples](../examples/) run against. For the ideas behind them, start with the builder documentation's [Cycle 8 pages](https://docs.evefrontier.com/cycle/8).

- [Architecture](architecture.md): the core types, how an action runs, owner and admin actions, a worked example, and calling actions from a client
- [Writing Your Own Rules](writing-rules.md): your own requirement types, with the trading post's allowlist and payment as worked examples
- [Items, Fuel and Units](items-fuel-and-units.md): base units, variants, fuel and inventory rules, events, and the world SDK's helpers
- [Events](events.md): every event the world contracts emit, with its fields, and how to query them

## Current game

Flow guides for the current game's world contracts, with the examples in `move-contracts/` and `ts-scripts/`:

- [Builder flow](builder-flow.md), with the [Docker](builder-flow-docker.md) and [Host](builder-flow-host.md) paths
- [Building on an existing world](building-on-existing-world.md)
