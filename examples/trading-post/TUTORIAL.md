# Tutorial: Trade at a Trading Post

> [!WARNING]
> This tutorial uses Cycle 8's world contracts ([world-contracts](https://github.com/evefrontier/world-contracts)), which are still in development, so details may still change. The example code is pinned to one world-contracts snapshot and tested against it; where this tutorial and the code disagree, the code is correct.
>
> It runs on a **local Sui network** only.

In this tutorial you turn a storage structure into a **trading post** that other players trade with when they dock. You build it in four steps, each adding one idea:

| Step                   | Trade                                            | What you learn                                               | Move code        |
| ---------------------- | ------------------------------------------------ | ------------------------------------------------------------ | ---------------- |
| [1](#step-1-barter)    | Barter: 10 ore for 2 kg of fuel                  | Build an owner action from the game's inventory requirements | None             |
| [2](#step-2-allowlist) | The same barter, for allowlisted characters only | Write your own requirement type                              | `allowlist.move` |
| [3](#step-3-fee)       | The same barter, plus a 5 EVE fee                | A requirement that takes a payment                           | `payment.move`   |
| [4](#step-4-shop)      | A shop: 2 kg of fuel for 20 EVE                  | Sell for currency instead of items                           | Reuses step 3    |

Then you run a [dApp](#step-5-the-dapp) that shows the trading post's stock and runs any of the four trades from the browser.

Every step checks its own result: it prints balances before and after, checks they moved by exactly the right amounts, and checks that a bad trade is refused.

You should know the ideas in [Modular Architecture](https://docs.evefrontier.com/cycle/8/smart-contracts/modular-architecture): entities, components, actions, requests, and requirements.

**The code** is in this folder, `examples/trading-post` in builder-scaffold. Its [README](README.md) is the short version of this tutorial. All the code is already written. You don't type anything into files: in each step you run the commands shown, and the code blocks show what those commands do. Each code block starts with a comment naming the file it comes from, and blocks marked _simplified_ leave parts out. To try a trade of your own, edit the trades in [`scripts/src/examples/rules.ts`](scripts/src/examples/rules.ts) and run the step again.

---

## How a trade works

Each assembly, ship or structure, has an on-chain inventory: its **airlock** ([ADR-0003](https://github.com/evefrontier/world-contracts/blob/v1.1.31/docs/adr/0003-onchain-inventory-design.md)). Items in a player's in-game container are not visible to contracts. A player moves items into the airlock in the game (the game **bridges** them on-chain), and from then on contracts can count and move them.

Every item is a NeoType **variant**, identified by a key of tenant, type ID and variant ID (see [Items, Fuel and Units](https://docs.evefrontier.com/cycle/8/smart-contracts/items-fuel-and-units)). Inventories, requirements and the SDK all find items by that key.

A trade moves items between two airlocks: the buyer's ship's and the trading post's. Three rules shape it:

- **Items can't be held by your contract.** An on-chain `Item` only comes out of an inventory through `withdraw`, and can only go back in through `deposit`, in the same transaction. Your contract can't keep one or throw it away.
- **The ship must be docked.** `deposit` only accepts an item from the same entity or from one docked with it. Players dock in the game, and the game records the docking on-chain. Docking at someone else's structure needs that structure's `Dock` permission, so the trading post opens it to everyone.
- **Each owner controls their own airlock.** Taking an item out of the buyer's ship needs the ship's owner. Taking one out of the trading post needs an action the trading post's owner enabled, and a cargo rule that lets anyone move items through it (see [Access and Manifests](../../docs/access.md)).

So a trade is one transaction with three requests:

```mermaid
sequenceDiagram
    participant Buyer as Buyer's transaction
    participant Ship as Buyer's ship
    participant Post as Trading post

    Buyer->>Ship: ship_withdraw (owner): withdraw 10 ore
    Ship-->>Buyer: Item (10 ore)
    Buyer->>Post: example_barter: deposit the ore, withdraw 2 kg of fuel
    Post-->>Buyer: Item (2 kg of fuel)
    Buyer->>Ship: ship_deposit (owner): deposit the fuel
```

The buyer signs it, so the buyer pays the gas. Each request locks a different entity, so the three can share one transaction. If any step fails, nothing changes.

**Ownership.** The game keeps an assembly's `AccessCap` on its owner's **character**, not in their wallet. The player's wallet holds their character's cap. To act as an assembly's owner, a transaction borrows the assembly's cap from the character and returns it before the transaction ends (`entity::borrow_access` and `entity::return_access`; see [Smart Character](https://docs.evefrontier.com/cycle/8/smart-assemblies/smart-character#the-character-holds-your-assemblies)). Every owner step in this tutorial does that.

---

## Step 0: Set up

You need [Docker](https://docs.docker.com/get-docker/), the latest [Node.js](https://nodejs.org/) 26 release, and [pnpm](https://pnpm.io/installation) 12 or later. You don't need the Sui CLI: on localnet, the Sui commands run inside the local network's container.

The commands are the same on macOS, Linux and Windows. On Windows, use either [WSL 2](https://learn.microsoft.com/windows/wsl/install) with the repository in your WSL home folder (not under `/mnt/c`), or a native checkout on an NTFS drive. FAT32 and exFAT drives don't work. In PowerShell, if `pnpm` fails with "running scripts is disabled on this system", allow it with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` (no administrator rights needed).

```bash
git clone https://github.com/evefrontier/builder-scaffold.git
cd builder-scaffold/examples/trading-post
pnpm localnet:start
pnpm install
```

`localnet:start` runs a world-contracts **snapshot image**: a local Sui network in Docker with the world contracts already deployed. The image is set in [`examples/world.env`](../world.env), because all the examples share this network. The first run downloads it (about 2 GB). When it's done:

- the network's RPC is at `http://127.0.0.1:9000`
- `examples/vendor/localnet/world.json` lists the deployed packages
- `examples/vendor/world-contracts/contracts/` holds the world's Move sources, which your Move package builds against

`pnpm localnet:stop` removes the network. The next start begins again from the snapshot.

> [!NOTE]
> **Running your own world contracts.** To try the tutorial against changed world contracts, build your own snapshot image and set `WORLD_IMAGE` to its tag in an `examples/world.local.env` file next to `examples/world.env`. The [example's README](README.md#the-local-network) shows how. Building a snapshot image locally is not yet documented in world-contracts.

The network has public test accounts. This tutorial uses three players:

| Account    | Role                                                                    |
| ---------- | ----------------------------------------------------------------------- |
| `PLAYER_A` | Seller: owns the trading post                                           |
| `PLAYER_B` | Buyer: owns a ship docked at the trading post                           |
| `PLAYER_C` | Outsider: also has a docked ship, but is not on the allowlist in step 2 |

> [!CAUTION]
> The test accounts' private keys are published in world-contracts, and `localnet:start` copies them to `examples/vendor/localnet/accounts.json`. Never use them on any other network.

### The game stand-in

On a real server, the game creates assemblies, gives players their caps, fuels and powers assemblies, bridges items in, and records docking. Each of those needs a game admin or sponsor key, which builders don't have. On localnet nobody plays the game, so a script does it instead:

```bash
pnpm game:setup
```

```
registered the ore and fuel variants
created the trading post and two ships
installed power and the bridge action
minted the access caps
powered the inventories on
bridged items in
docked both ships at the trading post
sent 1,000 EVE to each player
```

Afterwards the trading post's inventory holds 100 kg of fuel to sell, each ship holds 100 ore, and each buyer has 1,000 EVE. The script is in [`scripts/src/game/setup.ts`](scripts/src/game/setup.ts) if you want to see what the game does. Builders never call these functions.

> [!NOTE]
> On chain a ship is an assembly like any structure: there is no separate ship type. The stand-in builds each ship as a plain storage unit (an entity with a power grid and one inventory), as world-contracts' own tests do, because that is all a trade needs. It gives every inventory component ID `1`; on a real server the game chooses those IDs. The items are made up for the example, both in tenant `local`. Ore is type `100001` with variant ID `0` (a type with no variants), counted by units. Fuel is type `7` with variant ID `1`, counted by mass: it's the same fuel the stand-in puts in each assembly's fuel bay to power it, but the fuel the trading post sells is a separate stock in its inventory. On a real server the game registers the variants; on localnet the stand-in registers these two.

---

## Step 1: Barter

**Goal:** players hand over exactly 10 ore and receive exactly 2 kg of fuel. No Move code: the action is built from the game's inventory requirements.

### Seller: enable the action

The action is two requirements, in order: a deposit of exactly 10 ore, then a withdrawal of exactly 2 kg of fuel. Both target the trading post's inventory component.

The items are variant keys. On localnet they are defined once:

```ts
// scripts/src/lib/context.ts
export const LOCAL_ITEMS: Items = {
  ore: { tenant: LOCAL_TENANT, typeId: 100001n, variantId: 0n },
  fuel: { tenant: LOCAL_TENANT, typeId: 7n, variantId: 1n },
}
```

The trade itself is defined as data: what the player gives and what they receive. This is the part to edit for a trade of your own. Ore is counted by units, so 10 ore is `10n`. Fuel is counted by mass, so its quantity is in base units of 1e-9 kg, and 2 kg is `2n * MASS_UNIT` (see [Items, Fuel and Units](../../docs/items-fuel-and-units.md#units)):

```ts
// scripts/src/examples/rules.ts
const TWO_KG = 2n * MASS_UNIT

const ORE_FOR_FUEL = ({ items }: RuleArgs) => ({
  give: { key: items.ore, quantity: 10n },
  receive: { key: items.fuel, quantity: TWO_KG },
})

export const BARTER: Example = {
  action: 'example_barter',
  title: '1. Barter: 10 ore for 2 kg of fuel',
  rules: (a) => ({ inventory: a.inventory, ...ORE_FOR_FUEL(a) }),
}
```

`tradeRequirements` turns those rules into the game's requirements. Minimum and maximum are equal, so the quantity must be exact:

```ts
// scripts/src/lib/world.ts (tradeRequirements, simplified)
depositRequirement(tx, world, rules.inventory, {
  typeId: rules.give.key.typeId,
  variantId: rules.give.key.variantId,
  minQuantity: rules.give.quantity,
  maxQuantity: rules.give.quantity,
})
withdrawRequirement(tx, world, rules.inventory, {
  typeId: rules.receive.key.typeId,
  variantId: rules.receive.key.variantId,
  minQuantity: rules.receive.quantity,
  maxQuantity: rules.receive.quantity,
})
```

Setting `variantId` pins each rule to one exact variant. Without it, any variant of the type passes, and the player chooses which one they hand over or take. Quantities are in the variant's base units: here, items.

The seller enables it as an owner action on the trading post. Enabling an action is owner-gated, so the transaction borrows the trading post's cap from the seller's character, uses it, and returns it:

```ts
// scripts/src/lib/world.ts (withAssemblyCap, simplified)
const character = tx.object(assembly.character)
const [cap, receipt] = borrowAccess(
  tx,
  world,
  character,
  tx.object(characterCap.objectId),
  assemblyCap,
)
body(cap)
returnAccess(tx, world, character, cap, receipt)
```

`characterCap` is the seller's cap for their character, and `assemblyCap` is the character's cap for the trading post; `withAssemblyCap` looks both up first. `body` is what to do with the cap. For enabling the action, that's:

```ts
// scripts/src/lib/world.ts (enableTradeAction, simplified)
await withAssemblyCap(tx, client, world, owner, post, (cap) => {
  const entity = tx.object(post.entity)
  if (exists) disableAction(tx, world, entity, name, cap)
  enableAction(
    tx,
    world,
    entity,
    name,
    tradeRequirements(tx, world, tradePackage, rules),
    cap,
  )
  // Cargo moves default to the owner and the main manifest. An empty rule
  // for this action opens its cargo moves to anyone who meets the action's
  // requirements (the trade rules above).
  for (const permission of ['CargoIn', 'CargoOut'] as const) {
    setRule(tx, world, entity, cap, permission, name, [])
  }
  // Docking at someone else's structure checks its Dock permission, with
  // the same default. An empty rule on every action lets anyone dock, so
  // any ship can reach the trade. The world SDK doesn't name Dock yet, so
  // pass its full Move type.
  setRule(tx, world, entity, cap, dockPermission(world), null, [])
})
```

If an action with that name already exists, it is disabled first, so running a setup step again replaces the action.

The two `setRule` calls matter. Every `deposit` and `withdraw` checks a cargo permission, `CargoIn` or `CargoOut`. The owner meets it with their cap, but a buyer isn't the owner, so the trading post's policy decides, and by default it only lets the owner and characters on its main manifest move cargo. An empty rule for `CargoIn` and `CargoOut` on this one action lets anyone through, once they meet the action's own requirements. The rest of the trading post stays closed. To make a shop members-only with no Move code, use a manifest rule (`setListRule`) instead of an empty one.

The last `setRule` opens docking. Docking at your own structure needs no permission, but a buyer docking at your trading post is checked against its `Dock` permission, which also defaults to the owner and the main manifest. The empty rule names no action, so it lets any ship dock. On localnet the game stand-in docks the ships itself, so the example would work without it, but a trading post on a real server needs it.

`borrowAccess`, `enableAction`, `setRule`, and `returnAccess` come from the world SDK. `enableAction` creates the action, satisfies its owner requirement with the cap, and completes the request.

The action is called `example_barter`. Prefix your action names so they can't clash with the game's own actions (see [Owner actions and admin actions](https://docs.evefrontier.com/cycle/8/smart-contracts/modular-architecture#owner-actions-and-admin-actions)).

Run it:

```bash
pnpm 1:setup
```

```
Enabled "example_barter" on the trading post
  rules        deposit 10 x type 100001, then withdraw 2 kg of type 7
```

### Buyer: prepare the ship

To move cargo out of and into their ship, the buyer needs two owner actions on it, enabled once:

- `ship_withdraw`: the owner requirement, then a withdraw requirement with no limits
- `ship_deposit`: the owner requirement, then a deposit requirement with no limits

The trade scripts and the dApp enable these the first time if they're missing (`prepareShip` in `world.ts`).

> [!NOTE]
> Currently each player enables these actions on their own ship. Whether the game will provide them, and under which names, is not yet settled.

### Buyer: trade

The trade is the three requests from [How a trade works](#how-a-trade-works), in one transaction. This is `buildTrade` in `world.ts`, without the allowlist and payment calls that steps 2 and 3 add. `rules` is the trade from `rules.ts`, `ship` is the buyer's ship, and `shipCap` is the ship's cap, borrowed from the buyer's character:

```ts
// scripts/src/lib/world.ts (buildTrade, simplified)
const shipEntity = tx.object(ship.entity)
const post = tx.object(args.post)

// 1. Ship: withdraw what the player gives.
let given: TransactionArgument | undefined
if (rules.give) {
  const request = interact(tx, world, shipEntity, SHIP_WITHDRAW)
  verifyOwner(tx, world, shipEntity, request, shipCap)
  given = withdraw(tx, world, shipEntity, request, shipCap, rules.give)
  completeRequest(tx, world, shipEntity, request)
}

// 2. Trading post: satisfy each requirement in the order the action lists them.
//    The owner's empty cargo rule for this action lets anyone move cargo.
const request = interact(tx, world, post, args.action)
const anyone = { accessBy: 'policy' } as const
if (given) deposit(tx, world, post, request, anyone, given)
const received = withdraw(tx, world, post, request, anyone, rules.receive)
completeRequest(tx, world, post, request)

// 3. Ship: deposit what the player receives.
const shipRequest = interact(tx, world, shipEntity, SHIP_DEPOSIT)
verifyOwner(tx, world, shipEntity, shipRequest, shipCap)
deposit(tx, world, shipEntity, shipRequest, shipCap, received)
completeRequest(tx, world, shipEntity, shipRequest)
```

`SHIP_WITHDRAW` and `SHIP_DEPOSIT` are the names `ship_withdraw` and `ship_deposit`. For step 1, `rules.give` is 10 ore and `rules.receive` is 2 kg of fuel. In step 4 the player gives no items, so `rules.give` is not set and step 1 is skipped.

The SDK's `deposit` and `withdraw` take an access argument for the cargo permission: the ship's cap on the ship, where the buyer is the owner, and `{ accessBy: 'policy' }` at the trading post, where the policy's rule decides. They also call `grid_load::assert_online`, which satisfies the "online" check each inventory handler queues: an unpowered inventory can't trade.

Run it:

```bash
pnpm 1:trade
```

```
Before
  trading post ore   0
  trading post fuel  100 kg
  buyer ship ore     100
  buyer ship fuel    0 kg

After
  trading post ore   10
  trading post fuel  98 kg
  buyer ship ore     90
  buyer ship fuel    2 kg

Checks
  ok: the ship gave 10 ore
  ok: the trading post received 10 ore
  ok: the ship received 2 kg of fuel
  ok: the trading post gave 2 kg of fuel
  ...
  ok: withdrawing 3 kg of fuel instead of 2 is refused (aborts: 'EQuantityAboveMax': Quantity above the allowed maximum)
```

The last check builds the same trade but asks for 3 kg of fuel, and simulates it. The action's withdraw requirement allows exactly 2 kg, so it aborts. The action enforces the price; you don't need to trust the buyer's transaction.

---

## Step 2: Allowlist

**Goal:** the same barter, but only for characters on your list.

The game's requirements say _what_ an action does. Your own requirement type can say _who_ may do it. Your handler can allow or block the action, but it can't move items: the inventory requirements in the same action still do that.

### The Move code

[`move/trade/sources/allowlist.move`](move/trade/sources/allowlist.move):

```move
module trade::allowlist;

use character::identity;
use core::entity::Entity;
use core::request::{Self, Request};
use core::requirement::{Self, Requirement};
use sui::bcs;
use sui::table::{Self, Table};

#[error(code = 0)]
const ENotYourCharacter: vector<u8> = b"The character does not belong to the sender";
#[error(code = 1)]
const EWrongAllowlist: vector<u8> = b"This is not the allowlist the requirement names";
#[error(code = 2)]
const ENotOnAllowlist: vector<u8> = b"The character is not on the allowlist";

/// The characters allowed to use the action. Shared, so any transaction can read it.
public struct Allowlist has key {
    id: UID,
    members: Table<ID, bool>,
}

/// Lets its holder change one allowlist.
public struct AllowlistAdminCap has key, store {
    id: UID,
    allowlist_id: ID,
}

/// The requirement type. Its field says which allowlist to check.
public struct OnAllowlist has drop {
    allowlist_id: ID,
}

/// Create an empty allowlist and share it. Returns the cap that can change it.
public fun create(ctx: &mut TxContext): AllowlistAdminCap {
    let allowlist = Allowlist { id: object::new(ctx), members: table::new(ctx) };
    let cap = AllowlistAdminCap { id: object::new(ctx), allowlist_id: object::id(&allowlist) };
    transfer::share_object(allowlist);
    cap
}

/// Add a character to the allowlist. Adding a member twice does nothing.
public fun add(allowlist: &mut Allowlist, cap: &AllowlistAdminCap, character_id: ID) {
    assert!(cap.allowlist_id == object::id(allowlist), EWrongAllowlist);
    if (!allowlist.members.contains(character_id)) {
        allowlist.members.add(character_id, true);
    }
}

/// Remove a character from the allowlist. Removing a non-member does nothing.
public fun remove(allowlist: &mut Allowlist, cap: &AllowlistAdminCap, character_id: ID) {
    assert!(cap.allowlist_id == object::id(allowlist), EWrongAllowlist);
    if (allowlist.members.contains(character_id)) {
        allowlist.members.remove(character_id);
    }
}

/// Build the requirement, to add to an owner action.
public fun on_allowlist_requirement(allowlist_id: ID): Requirement {
    requirement::from_config(option::none(), OnAllowlist { allowlist_id })
}

/// Handler: satisfies the next requirement if the sender's character is on the
/// allowlist named in the requirement.
public fun assert_on_allowlist(
    req: &mut Request,
    allowlist: &Allowlist,
    character: &Entity,
    ctx: &TxContext,
) {
    let (requirement, frame) = req.take_next(internal::permit<OnAllowlist>());
    // The settings are the allowlist's ID, which BCS encodes as an address.
    let allowlist_id = bcs::new(requirement.data()).peel_address().to_id();
    // Allowlists are shared, so a player could pass in a list of their own.
    assert!(object::id(allowlist) == allowlist_id, EWrongAllowlist);
    // Characters are shared, so a player could pass in someone else's.
    assert!(identity::owner(character) == ctx.sender(), ENotYourCharacter);
    assert!(allowlist.members.contains(character.id()), ENotOnAllowlist);
    request::destroy_empty_frame(frame);
}
```

The repository's version also has a `contains` view and an `allowlist_id` getter.

How it works:

- **`OnAllowlist` is the requirement type.** It has `drop`, which `requirement::from_config` needs, and its one field, the allowlist's ID, is stored as the requirement's settings.
- **Only this module can satisfy it.** `take_next` needs a `Permit<OnAllowlist>`, which only the module that defines `OnAllowlist` can create. So the only way past this requirement is to call `assert_on_allowlist`.
- **It checks it was given your allowlist.** Allowlists are shared objects, so a player could create their own, add themselves, and pass that in. Comparing the list's ID with the ID in the settings stops that.
- **It checks the sender owns the character.** Characters are shared objects too, so anyone can pass any character into a transaction.
- **The list holds character IDs**, not wallet addresses.
- **It queues no follow-ups**, so it destroys the empty frame.
- **Errors are readable.** `#[error]` constants make the abort message name the problem, as in the world packages.

The `Move.toml` depends on the world packages' sources that `localnet:start` put in `examples/vendor/`:

```toml
[dependencies]
core = { local = "../../../vendor/world-contracts/contracts/core" }
character = { local = "../../../vendor/world-contracts/contracts/character" }
```

### Test and publish

The package has Move unit tests for the allowlist and the payment handler (step 3). They run with the Sui CLI inside the local network's container:

```bash
pnpm move:test
```

```
[ PASS    ] trade::trade_tests::allowlist_add_and_remove
[ PASS    ] trade::trade_tests::allowlist_rejects_another_lists_cap
[ PASS    ] trade::trade_tests::pay_cannot_satisfy_another_requirement
[ PASS    ] trade::trade_tests::pay_rejects_the_wrong_amount
[ PASS    ] trade::trade_tests::pay_rejects_the_wrong_coin
[ PASS    ] trade::trade_tests::pay_sends_the_coin_to_the_recipient
Test result: OK. Total tests: 6; passed: 6; failed: 0
```

Publish it as the seller:

```bash
pnpm publish:trade
```

```
Publishing to localnet
…
Published the trade package
  package ID  0x…
```

The first line names the network. The scripts use localnet unless you add `--network testnet`, so check that it says `localnet`.

On localnet this runs the Sui CLI inside the network's container, so the CLI's version matches the node, and your own Sui CLI's active environment is not used. It publishes with `sui client test-publish`, which looks up the world packages' addresses in a publish file that `localnet:start` wrote from `vendor/localnet/world.json`. The package ID is saved in `scripts/.state/localnet.json` for later steps, with an ID that `localnet:start` writes. Each start writes a new one, so after a restart the scripts clear the saved IDs and ask you to publish again.

### Seller: create the list and enable the action

`pnpm 2:setup` sends three transactions as the seller. `pkg` is the trade package you published. The first two create the list and add the buyer:

```ts
// scripts/src/examples/2-allowlist/setup.ts (simplified)
// 1. Create the allowlist once, and transfer its cap to the seller.
const cap = tx.moveCall({ target: `${pkg}::allowlist::create` })
tx.transferObjects([cap], seller)

// 2. Add the buyer's character. The list holds character IDs, not wallet addresses.
const { allowlist, allowlistCap } = ctx.state // saved after step 1
tx.moveCall({
  target: `${pkg}::allowlist::add`,
  arguments: [
    tx.object(allowlist),
    tx.object(allowlistCap),
    tx.pure.id(ctx.buyerShip.character),
  ],
})
```

The third enables the action, as in step 1. The rules add the allowlist to the same barter:

```ts
// scripts/src/examples/rules.ts
export const ALLOWLIST: Example = {
  action: 'example_allowlist',
  title: '2. Barter for allowlisted characters only',
  rules: (a) => {
    if (!a.state.allowlist)
      throw new Error('No allowlist yet. Run: pnpm 2:setup')
    return {
      inventory: a.inventory,
      allowlist: a.state.allowlist,
      ...ORE_FOR_FUEL(a),
    }
  },
}
```

`tradeRequirements` puts the allowlist check before the deposit and withdrawal from step 1:

```ts
// scripts/src/lib/world.ts (tradeRequirements, simplified)
// Builder rules go first, so they run before any item moves.
if (rules.allowlist) {
  requirements.push(
    tx.moveCall({
      target: `${tradePackage}::allowlist::on_allowlist_requirement`,
      arguments: [tx.pure.id(rules.allowlist)],
    }),
  )
}
```

Put your requirement **first**, so the check runs before any item moves. To change who's allowed later, call `add` or `remove`; the action itself doesn't change.

Run it:

```bash
pnpm 2:setup
```

### Buyer: trade

The trade is the same as step 1, with one more call on the trading post's request, before the deposit:

```ts
// scripts/src/lib/world.ts (buildTrade, simplified)
// 2. Trading post: satisfy each requirement in the order the action lists them.
const request = interact(tx, world, post, args.action)
if (rules.allowlist) {
  tx.moveCall({
    target: `${args.tradePackage}::allowlist::assert_on_allowlist`,
    arguments: [request, tx.object(rules.allowlist), tx.object(ship.character)],
  })
}
if (given) deposit(tx, world, post, request, anyone, given)
// … as in step 1
```

`args.tradePackage` is your published trade package, and `ship.character` is the buyer's character, which owns the ship.

Run it:

```bash
pnpm 2:trade
```

```
Checks
  ok: the ship gave 10 ore
  ...
  ok: a character who is not on the allowlist is refused (aborts: 'ENotOnAllowlist': The character is not on the allowlist)
```

The last check builds the same trade for `PLAYER_C`, who is docked with ore but not on the list, and simulates it.

---

## Step 3: Fee

**Goal:** the same barter, plus a 5 EVE fee that goes straight to the seller. The payment rule works with any coin; the trading post charges in EVE.

### The Move code

[`move/trade/sources/payment.move`](move/trade/sources/payment.move):

```move
module trade::payment;

use core::request::{Self, Request};
use core::requirement::{Self, Requirement};
use std::type_name::{Self, TypeName};
use sui::bcs;
use sui::coin::Coin;
use sui::event;

#[error(code = 0)]
const EWrongAmount: vector<u8> = b"The payment is not the required amount";
#[error(code = 1)]
const EWrongCoin: vector<u8> = b"The payment is not in the required coin";

/// The requirement type. Its fields are the price, who receives it, and the
/// coin it is paid in.
public struct Payment has drop {
    amount: u64,
    recipient: address,
    coin: TypeName,
}

/// Emitted for each payment, so a dApp or bot can list sales.
public struct Paid has copy, drop {
    payer: address,
    recipient: address,
    amount: u64,
    coin: TypeName,
}

/// Build the requirement, to add to an owner action. `amount` is in the
/// smallest unit of coin `T`.
public fun payment_requirement<T>(amount: u64, recipient: address): Requirement {
    requirement::from_config(
        option::none(),
        Payment { amount, recipient, coin: type_name::with_original_ids<T>() },
    )
}

/// Handler: satisfies the next requirement by sending `coin` to the recipient.
/// Aborts unless the coin is of the required type and holds exactly the
/// required amount.
public fun pay<T>(req: &mut Request, coin: Coin<T>, ctx: &TxContext) {
    let (requirement, frame) = req.take_next(internal::permit<Payment>());
    // Read the settings in the order the struct declares them. A TypeName is
    // stored as its name, a string.
    let mut data = bcs::new(requirement.data());
    let amount = data.peel_u64();
    let recipient = data.peel_address();
    let required = data.peel_vec_u8().to_ascii_string();
    let paid = type_name::with_original_ids<T>();
    assert!(paid.into_string() == required, EWrongCoin);
    assert!(coin.value() == amount, EWrongAmount);
    transfer::public_transfer(coin, recipient);
    event::emit(Paid { payer: ctx.sender(), recipient, amount, coin: paid });
    request::destroy_empty_frame(frame);
}
```

How it works:

- **Any coin.** The coin is a type argument, `T`. The owner picks it when building the requirement, which records it as a `TypeName`, and `pay` aborts with `EWrongCoin` if the player pays in another. So the package doesn't depend on the coin it charges in.
- **Three settings.** BCS stores the fields in the order the struct declares them, so the handler reads `amount` with `peel_u64`, `recipient` with `peel_address`, and the coin's name with `peel_vec_u8`.
- **The recipient is trusted.** Only the trading post's owner can enable an action, so only they choose the recipient.
- **The package never holds the coin.** It goes straight to the recipient, so there is nothing to withdraw later and nothing to steal.
- **The amount must be exact.** Overpaying aborts too, so a mistake in a client can't cost a player more than the price.
- **`Paid` is an event**, so a dApp or bot can list sales without reading every transaction.
- **EVE has 9 decimals**, so 5 EVE is `5_000_000_000`.

### Seller and buyer

The action is the payment requirement, then the same deposit and withdrawal. The rules add a payment to the barter, sent to the seller:

```ts
// scripts/src/examples/rules.ts
export const FEE: Example = {
  action: 'example_fee',
  title: '3. Barter with a 5 EVE fee',
  rules: (a) => ({
    inventory: a.inventory,
    payment: 5n * EVE,
    paymentRecipient: a.seller,
    ...ORE_FOR_FUEL(a),
  }),
}
```

`tradeRequirements` adds the payment requirement after any allowlist check and before the items:

```ts
// scripts/src/lib/world.ts (tradeRequirements, simplified)
if (rules.payment !== undefined) {
  if (!rules.paymentRecipient) throw new Error('payment needs a recipient')
  requirements.push(
    tx.moveCall({
      target: `${tradePackage}::payment::payment_requirement`,
      typeArguments: [paymentCoinType(world)],
      arguments: [
        tx.pure.u64(rules.payment),
        tx.pure.address(rules.paymentRecipient),
      ],
    }),
  )
}
```

`paymentCoinType` in `world.ts` returns the coin the trading post charges in, EVE. To charge in another coin, change it there; the Move code stays the same.

The buyer pays with a coin of exactly 5 EVE. `coinWithBalance` from the Sui SDK takes it from the buyer's EVE:

```ts
// scripts/src/lib/world.ts (buildTrade, simplified)
// 2. Trading post: satisfy each requirement in the order the action lists them.
const request = interact(tx, world, post, args.action)
// … the allowlist call from step 2
if (rules.payment !== undefined) {
  const type = paymentCoinType(world)
  const coin = coinWithBalance({ type, balance: rules.payment })
  tx.moveCall({
    target: `${args.tradePackage}::payment::pay`,
    typeArguments: [type],
    arguments: [request, coin],
  })
}
if (given) deposit(tx, world, post, request, anyone, given)
// … as in step 1
```

For this step, `rules.payment` is 5 EVE.

Run it:

```bash
pnpm 3:setup
pnpm 3:trade
```

```
Before
  seller EVE          0.0 EVE
  buyer EVE           1000.0 EVE
After
  seller EVE          5.0 EVE
  buyer EVE           995.0 EVE

Checks
  ...
  ok: the seller received 5.0 EVE
  ok: the buyer paid 5.0 EVE
  ok: paying 4 EVE instead of 5 is refused (aborts: 'EWrongAmount': The payment is not the required amount)
```

The buyer also pays gas, in SUI, which is not part of these checks.

---

## Step 4: Shop

**Goal:** sell 2 kg of fuel for 20 EVE. No item comes in, so there is no deposit, and the buyer's ship only needs `ship_deposit`.

The action is the payment requirement from step 3 followed by the withdrawal. The rules have a payment and something to receive, but nothing to give:

```ts
// scripts/src/examples/rules.ts
export const SHOP: Example = {
  action: 'example_shop',
  title: '4. Shop: 2 kg of fuel for 20 EVE',
  rules: (a) => ({
    inventory: a.inventory,
    payment: 20n * EVE,
    paymentRecipient: a.seller,
    receive: { key: a.items.fuel, quantity: TWO_KG },
  }),
}
```

With no `give`, `tradeRequirements` adds no deposit requirement, and `buildTrade` skips the ship withdrawal.

Run it:

```bash
pnpm 4:setup
pnpm 4:trade
```

```
Checks
  ok: the ship gave 0 ore
  ok: the trading post received 0 ore
  ok: the ship received 2 kg of fuel
  ok: the trading post gave 2 kg of fuel
  ok: the seller received 20.0 EVE
  ok: the buyer paid 20.0 EVE
  ok: paying 19 EVE instead of 20 is refused (aborts: 'EWrongAmount': The payment is not the required amount)
```

To run every step from step 0 in one go, stopping at the first failure, use `pnpm all`.

---

## Step 5: The dApp

```bash
pnpm dapp
```

Open `http://localhost:5173`. The dApp shows the trading post's stock, your ship's cargo and EVE, and the offers the seller has enabled, with a **Trade** button on each.

![The trading post dApp](images/trading-post-dapp.jpg)

What it does:

- **Finds your ship.** Your wallet holds your character's cap, and your character holds your ship's cap. The dApp follows those caps and picks the ship that is docked at the trading post (`findDockedShip` in `world.ts`).
- **Lists the enabled offers.** It reads the trading post's owner action names with `entity::owner_action_names`, and shows the examples whose actions exist.
- **Simulates before signing.** A trade that would be refused shows the contract's reason, such as `ENotOnAllowlist`, without asking the wallet to sign.
- **Builds the same transactions as the scripts.** The dApp imports `buildTrade` and `prepareShip` from `scripts/src/lib/world.ts`.

**Signing.** On localnet, the signer menu at the top right offers the test accounts `PLAYER_B` and `PLAYER_C`, so you can try the dApp without a wallet. Switch to `PLAYER_C` and try the allowlist offer to see a refusal. To sign with EVE Vault instead, turn on its dev mode, point it at the local network, and load a test account's key (see [Developer & Localnet](https://docs.evefrontier.com/eve-vault/developer-and-localnet)), then choose **Wallet** and connect.

**Resolving package names.** The world SDK calls the world packages by their [MVR](https://www.moveregistry.com/) names, such as `@evefrontier/world-core`. The dApp builds each transaction with its own client, which knows the local package IDs, and then gives the wallet the finished transaction. That way the wallet doesn't need to resolve the names itself.

---

## Taking it further

Ideas that use the same parts:

- **Price list:** keep prices in your own shared object, so you can change them without enabling the action again.
- **Opening hours or cooldowns:** pass the Sui `Clock` to your handler and check the time.
- **Sales dashboard:** read the `Paid` events and the inventory events (`ItemDeposited`, `ItemWithdrawn`).
- **Restock alert:** a bot that watches the trading post's balance with `inventory::balance_of`.

More ideas are on [What You Can Build](https://docs.evefrontier.com/cycle/8/smart-contracts/modularity-use-cases).

### On a public server

You can use Cycle 8's contracts on a server where Cycle 8 is live. Until one is, this example runs on localnet only. The scripts already take `--network testnet` and read a config file with your own object IDs ([`scripts/testnet.example.json`](scripts/testnet.example.json)), but that path is not yet verified. On a real server:

- skip `game:setup`: the game creates, powers, and loads your assemblies, and records docking when you dock
- use the variant keys of real items (your server's tenant, the type ID, and the variant ID) instead of the made-up ore and fuel
- a player using your action pays the gas; currently only game actions are sponsored

With `--network testnet`, `pnpm publish:trade` runs your own Sui CLI, which publishes with its active address. It stops unless the CLI's active environment is `testnet`, and prints the environment and address it uses. To switch environment, run `sui client switch --env testnet`.

---

## Troubleshooting

| Abort                                                                                     | Meaning                                                                                                                                        |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `EUnknownAction`                                                                          | The action isn't enabled on that entity. Run the example's `setup` step, or the ship isn't prepared.                                           |
| `ENotDocked`, `EWrongSource`                                                              | The item came from an entity that isn't docked here. Dock the ship at the trading post.                                                        |
| `ENoGrant`                                                                                | The inventory has no power. Its assembly needs fuel, a running generator, and the module switched on.                                          |
| `EOwnerOnly`                                                                              | No rule lets a non-owner move cargo through this action. The trading post's owner sets an empty `CargoIn` and `CargoOut` rule for it in setup. |
| `EQuantityBelowMin`, `EQuantityAboveMax`, `EItemTypeNotAllowed`, `EItemVariantNotAllowed` | The item, its variant, or the quantity doesn't match the action's rule.                                                                        |
| `EWrongTenant`                                                                            | The item belongs to a different tenant from the entity.                                                                                        |
| `EOverCapacity`                                                                           | The receiving inventory is full.                                                                                                               |
| `EWrongRequirementType`                                                                   | The handlers were called in a different order from the action's requirements.                                                                  |
| `ENotOnAllowlist`, `EWrongAllowlist`, `ENotYourCharacter`                                 | From `trade::allowlist`; see [step 2](#step-2-allowlist).                                                                                      |
| `EWrongAmount`                                                                            | From `trade::payment`: the coin isn't exactly the price.                                                                                       |
| `EWrongCoin`                                                                              | From `trade::payment`: the coin isn't the one the action charges in. Check `paymentCoinType`.                                                  |

If the scripts can't find `world.json`, start the network with `pnpm localnet:start`.

Once in a while, `pnpm localnet:start` fails because the Sui node inside the container stops, with exit code 139 or "Address already in use" in its log. Run `pnpm localnet:stop`, then `pnpm localnet:start` again.

---

## See also

- [Modular Architecture](https://docs.evefrontier.com/cycle/8/smart-contracts/modular-architecture)
- [What You Can Build](https://docs.evefrontier.com/cycle/8/smart-contracts/modularity-use-cases)
- [Items, Fuel and Units](https://docs.evefrontier.com/cycle/8/smart-contracts/items-fuel-and-units)
- [ADR-0003: On-Chain Inventory: Airlock Model](https://github.com/evefrontier/world-contracts/blob/v1.1.31/docs/adr/0003-onchain-inventory-design.md)
- [ADR-0006: NeoTypes on chain](https://github.com/evefrontier/world-contracts/blob/v1.1.31/docs/adr/0006-neotypes-on-chain.md)
- [The example's README](README.md)
