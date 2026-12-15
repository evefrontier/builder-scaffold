# Power Automation (Cycle 8)

A script that watches a structure's power grid and keeps its modules powered in the owner's chosen order. When the station loses power, it switches off what no longer fits, starting from the end of the order, and switches the grid back on. When power comes back, it switches modules on again, one at a time, with a check that can't trip the grid.

> **Early.** Cycle 8's world contracts are still in development, and this example runs on a local network only. It is pinned to the snapshot set in [`examples/world.env`](../world.env), and tested against it.

The full walkthrough is **[Tutorial: Automate a Power Grid](TUTORIAL.md)**. This README is the short version.

## What you build

| Part              | What it does                                                                                                 | Code                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| An owner action   | `power_auto_switch`: the grid's switch plus its overload check, so switching a module on can't trip the grid | [`src/setup.ts`](src/setup.ts)                                                   |
| The owner's order | Which modules keep power first                                                                               | [`src/order.ts`](src/order.ts)                                                   |
| The plan          | Walks the order and keeps each module that still fits                                                        | [`src/plan.ts`](src/plan.ts), with unit tests                                    |
| The watcher       | Reads the grid every few seconds and switches what differs                                                   | [`src/watch.ts`](src/watch.ts), [`src/lib/automation.ts`](src/lib/automation.ts) |

No Move code is needed: the owner action is built from the power package's own requirements.

## Requirements

Docker, the latest [Node.js](https://nodejs.org/) 26 release, and [pnpm](https://pnpm.io/installation) 12 or later. You don't need the Sui CLI. The commands work the same on macOS, Linux and Windows.

## Run it

From this folder:

```bash
pnpm localnet:start
pnpm install
pnpm all
```

`pnpm localnet:start` starts the local network all the examples share. `pnpm all` runs every step below, each checking its result.

Or one step at a time:

| Command                | Who             | What it does                                                                                           |
| ---------------------- | --------------- | ------------------------------------------------------------------------------------------------------ |
| `pnpm game:setup`      | Game (stand-in) | Builds a station: two 50 MW generators, a fuel bay, and four modules that need 100 MW together, all on |
| `pnpm owner:setup`     | Owner           | Adds the `power_auto_switch` action to the station                                                     |
| `pnpm status`          | Anyone          | Prints the grid, the modules in the owner's order, and how long the fuel lasts                         |
| `pnpm generator b off` | Owner           | Takes generator B offline. The load no longer fits, so the grid trips                                  |
| `pnpm watch`           | Owner           | Watches the grid and fixes it. `pnpm watch --once` runs one pass                                       |
| `pnpm generator b on`  | Owner           | Brings generator B back                                                                                |
| `pnpm test`            |                 | Unit tests for the plan                                                                                |

`pnpm all` expects a fresh local network: run `pnpm localnet:stop` and `pnpm localnet:start` first if you have run it before.

## Layout

```
src/
  station.ts          the station's modules and generators
  order.ts            the owner's order
  plan.ts             which modules fit, in order (plan.test.ts tests it)
  setup.ts            the owner adds power_auto_switch
  watch.ts            the watcher
  status.ts           print the grid
  generator.ts        switch a generator off or on
  lib/automation.ts   one pass of the watcher
  lib/grid.ts         read the grid; switch modules, the grid and generators
  lib/context.ts      keys, IDs and sending transactions
  game/setup.ts       the game stand-in for localnet
```

## Known gaps

- On a real server the game builds and fuels the station, and the station's IDs come from the game. The stand-in creates a character for `PLAYER_A` to own the station, so it doesn't touch the trading post's characters.
- The owner signs every change and pays its gas. Handing the switches to another player is not yet possible: they check the owner's cap.
- The grid stores a module priority (`set_priority`), but doesn't use it yet, so the order lives in this script.
