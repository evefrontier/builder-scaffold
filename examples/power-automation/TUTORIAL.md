# Tutorial: Automate a Power Grid

> [!WARNING]
> This tutorial uses Cycle 8's world contracts, which are still in development and not yet publicly deployed, so details may still change. The example code is pinned to the world-contracts snapshot set in [`examples/world.env`](../world.env), and tested against it; where this tutorial and the code disagree, the code is correct.
>
> It runs on a **local Sui network** only.

In this tutorial you write a script that looks after a structure's power. When there isn't enough power for every module, it decides which modules keep it, in an order you choose, and it never lets the grid trip while switching modules back on.

You'll:

1. See how a grid shares power, and what makes it trip.
2. Add an owner action that can't trip the grid, built from the game's own requirements, with no Move code.
3. Write the order, and the plan that follows it.
4. Run the watcher, take a generator offline, and watch it recover.

**The code** is in this folder, `examples/power-automation` on builder-scaffold's `cycle-8` branch. Its [README](README.md) is the short version of this tutorial. All the code is already written: you run the commands, and the code blocks show what they do. Each block starts with a comment naming its file.

You should know how actions and requirements work; see [Architecture](../../docs/architecture.md).

---

## How a grid shares power

A structure's power grid has generators, which burn fuel from fuel bays, and modules that draw power. In this example every module is **firm**: it gets all the power it needs, or none. (An **elastic** module takes whatever is left instead.)

The grid's one rule that matters here:

> If the power that switched-on firm modules need is more than the generators can give, the grid **trips**: every module loses power, and the grid stays off until the owner switches it back on.

Nothing in the grid decides which modules to give up first. That decision is yours, and this script makes it.

The station the game stand-in builds:

| Part                     | Power                       |
| ------------------------ | --------------------------- |
| Generator A, Generator B | 50 MW each, 100 MW together |
| Life support             | 30 MW                       |
| Refinery                 | 40 MW                       |
| Factory                  | 20 MW                       |
| Lights                   | 10 MW                       |

At the start everything is on: 100 MW of 100 MW. Losing one generator leaves 50 MW for 100 MW of load, so the grid trips.

Power values are fixed point: 1 MW is `1_000_000_000` (`POWER_SCALE`). See [Items, Fuel and Units](../../docs/items-fuel-and-units.md).

---

## Step 0: Set up

You need Docker, [Node.js](https://nodejs.org/) 26 or later, and [pnpm](https://pnpm.io/installation) 12 or later. You don't need the Sui CLI.

Run it, from `examples/power-automation`:

```bash
pnpm localnet:start
pnpm install
```

`localnet:start` runs the local network all the examples share: a world-contracts snapshot image with the world deployed. If it is already running for another example, stop and start it again so this tutorial begins from a fresh network: `pnpm localnet:stop`, then `pnpm localnet:start`.

Then build the station. On a real server the game does this when you build and fuel a structure; on localnet a stand-in does it with the game's keys:

```bash
pnpm game:setup
pnpm status
```

```
Grid on: 100 MW used of 100 MW
  Generator A    online   50 MW of 50 MW
  Generator B    online   50 MW of 50 MW
Modules, in the owner's order:
  Life support   on   online   draws 30 MW of 30 MW
  Refinery       on   online   draws 40 MW of 40 MW
  Factory        on   online   draws 20 MW of 20 MW
  Lights         on   online   draws 10 MW of 10 MW
```

`pnpm status` only reads. It calls the power package's `projected_snapshot`, which returns the whole grid as of now, in one simulated transaction.

> [!NOTE]
> The station is owned by `PLAYER_A`, one of the local network's public test accounts. Their keys are in `examples/vendor/localnet/accounts.json`. Never use them on any other network. As in the game, the station's `AccessCap` is kept on the owner's character, and each transaction borrows it and returns it (`withStationCap` in [`src/lib/grid.ts`](src/lib/grid.ts)).

---

## Step 1: An owner action that can't trip the grid

The game enables its own actions for power on the station, such as `set_desired_state`, which switches a module on or off. Switching a module on with it, when there isn't enough power, trips the grid.

The power package also has an **overload check**: a requirement that aborts with `EWouldOverload` if the switched-on firm modules would need more than the online generators give. The owner can build an action from the grid's switch requirement followed by that check:

```ts
// src/setup.ts
await withStationCap(ctx, tx, (cap) => {
  // Enabling an action that exists aborts, so replace it.
  if (exists) disableAction(tx, ctx.world, station, AUTO_SWITCH, cap)
  enableAction(
    tx,
    ctx.world,
    station,
    AUTO_SWITCH,
    [operateGridRequirement(tx, ctx.world), fitsRequirement(tx, ctx.world)],
    cap,
  )
})
```

`AUTO_SWITCH` is `power_auto_switch`: prefixed, so it can't clash with the game's action names. Both requirements are the power package's own, so this needs no Move code.

Run it:

```bash
pnpm owner:setup
```

Switching a module on through it runs the switch, then the check. If the check fails, the whole transaction aborts and nothing changes:

```ts
// src/lib/grid.ts
export function switchModuleOn(
  ctx: Context,
  tx: Transaction,
  cap: TransactionArgument,
  moduleId: bigint,
): void {
  const station = tx.object(ctx.station)
  const request = interact(tx, ctx.world, station, AUTO_SWITCH)
  setDesiredState(tx, ctx.world, station, request, cap, moduleId, true)
  assertFits(tx, ctx.world, station, request)
  completeRequest(tx, ctx.world, station, request)
}
```

Switching **off** uses the game's plain `set_desired_state` instead. Switching off can't overload the grid, and while shedding several modules, the load stays too high until the last one is off, so the check would refuse each step:

```ts
// src/lib/grid.ts
export function switchModuleOff(
  ctx: Context,
  tx: Transaction,
  cap: TransactionArgument,
  moduleId: bigint,
): void {
  const station = tx.object(ctx.station)
  const request = interact(tx, ctx.world, station, 'set_desired_state')
  setDesiredState(tx, ctx.world, station, request, cap, moduleId, false)
  completeRequest(tx, ctx.world, station, request)
}
```

---

## Step 2: The order and the plan

The order is a list in [`src/order.ts`](src/order.ts):

```ts
// src/order.ts
export const ORDER = ['life_support', 'refinery', 'factory', 'lights']
```

The plan walks the order and keeps each module that still fits in the power left. A module that doesn't fit is switched off, and the walk goes on, so a smaller module further down can still get power:

```ts
// src/plan.ts
const result: Plan = { on: [], off: [], load: 0n }
for (const key of order) {
  const module = byKey.get(key)
  if (!module) continue // checked above: every key is a module
  if (result.load + module.powerReq <= capacity) {
    result.on.push(key)
    result.load += module.powerReq
  } else {
    result.off.push(key)
  }
}
return result
```

With 50 MW, life support (30 MW) fits, the refinery (40 MW) doesn't fit in the 20 MW left, the factory (20 MW) fits, and the lights don't. The plan has no chain access, so it has unit tests:

```bash
pnpm test
```

---

## Step 3: Watch the grid

One pass of the watcher reads the grid, makes the plan, and switches whatever differs:

```ts
// src/lib/automation.ts (step, simplified)
// 1. Switch off whatever doesn't fit, in one transaction. If the grid has
//    tripped, switch it back on in the same transaction, once the load fits.
//    With no generator able to run, switching the grid on would abort, so
//    leave it off until one has fuel.
const toShed = wanted.off.filter((key) => desiredOn(grid, key))
const restoreGrid = !grid.on && availablePower(grid) > 0n
if (toShed.length > 0 || restoreGrid) {
  const tx = new Transaction()
  await withStationCap(ctx, tx, (cap) => {
    for (const key of toShed) switchModuleOff(ctx, tx, cap, moduleId(key))
    if (restoreGrid) switchGridOn(ctx, tx, cap)
  })
  await execute(ctx, tx, ctx.owner)
}

// 2. Switch on, one at a time and in order, whatever fits now. Each switch
//    goes through power_auto_switch, so one that wouldn't fit aborts on its
//    own instead of tripping the grid.
for (const key of wanted.on) {
  if (desiredOn(grid, key)) continue
  const tx = new Transaction()
  await withStationCap(ctx, tx, (cap) =>
    switchModuleOn(ctx, tx, cap, moduleId(key)),
  )
  // …
}
```

While the grid is off, its capacity reads as 0, so the plan uses the rated output of the generators that are online and have fuel (`availablePower`). The overload check in `power_auto_switch` is the safety net if that estimate is ever wrong.

Start the watcher in one terminal:

```bash
pnpm watch
```

In another terminal, from the same folder, take generator B offline:

```bash
pnpm generator b off
```

The grid trips at once: 100 MW of load, 50 MW of power. Within a few seconds the watcher fixes it:

```
switched off refinery, lights to fit 50 MW
switched the grid back on
```

```bash
pnpm status
```

```
Grid on: 50 MW used of 50 MW
  Generator A    online   50 MW of 50 MW
  Generator B    offline  0 MW of 50 MW
Modules, in the owner's order:
  Life support   on   online   draws 30 MW of 30 MW
  Refinery       off  off      draws 0 MW of 40 MW
  Factory        on   online   draws 20 MW of 20 MW
  Lights         off  off      draws 0 MW of 10 MW
```

Now bring the generator back:

```bash
pnpm generator b on
```

The watcher switches the refinery and the lights back on, one at a time, each through `power_auto_switch`. Stop it with Ctrl+C.

To run every step with checks, including that switching the refinery on while generator B is off is refused with `EWouldOverload`, run `pnpm all` on a fresh local network.

---

## Taking it further

- **Change the order** in [`src/order.ts`](src/order.ts) and run the outage again.
- **Warn before the fuel runs out.** `pnpm status` shows when each fuel pool runs out, from the same snapshot. A watcher could switch off low-priority modules early to make the fuel last.
- **React to events** instead of reading every few seconds: `DrawChanged`, `PowerToggled` and `DesiredStateChanged` record every change. See [Events](../../docs/events.md).
- **Elastic modules** take whatever power is left after firm modules, and never trip the grid. Mixing them in changes what the plan has to count.

## Limits

- **Only the owner can switch.** The game's power actions check the owner's cap, so the owner signs every change and pays its gas. Handing this to another player is not yet possible.
- **The grid doesn't use priorities yet.** It stores one per module (`set_priority`), but doesn't use it when sharing power, so the order lives in this script.
- **Losing power is immediate.** The grid trips in the same transaction that loses the generator, so a watcher can only recover, not prevent it, unless it sheds load before a planned change.

---

## Troubleshooting

- **`pnpm all` fails at the game setup** on a network where it already ran: start from a fresh network with `pnpm localnet:stop` and `pnpm localnet:start`.
- **`EUnknownAction` for `power_auto_switch`:** run `pnpm owner:setup` first.
- **`world.json not found`:** start the network with `pnpm localnet:start`.

## See also

- [Architecture](../../docs/architecture.md)
- [Events](../../docs/events.md)
- [Items, Fuel and Units](../../docs/items-fuel-and-units.md)
- [ADR-0005: Power network](https://github.com/evefrontier/world-contracts/blob/v1.1.25/docs/adr/0005-onchain-power-network.md)
- [The example's README](README.md)
