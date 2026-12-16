# Architecture: Entities, Actions and Requests

> [!WARNING]
> This page describes the Cycle 8 world contracts at the snapshot the examples run against, `v1.1.31` (set in [`examples/world.env`](../examples/world.env)). They are still in development, so names and signatures may still change. Where this page disagrees with the code at that snapshot, the code is correct.

This is the detailed reference for Cycle 8's modular architecture: the core types, how an action runs step by step, a worked example, and how a client calls actions. For the ideas and why the design changed, read [Modular Architecture](https://docs.evefrontier.com/cycle/8/smart-contracts/modular-architecture) in the builder documentation first.

In short:

> A small base **Entity** installs typed **Components** and exposes named **Actions**. Interacting with an action creates a **Request** carrying an ordered list of **Requirements**, which component handlers must satisfy one at a time before the request can complete.

> [!NOTE]
> **What's on-chain in Cycle 8:** storage (inventories) and power (power grids, generators and fuel). Gates, turrets and network nodes are not part of the Cycle 8 contracts; more modules can follow on the same design.
>
> **Extensions are replaced by actions and requirements.** Before Cycle 8, a builder attached one typed extension to an assembly. Now an owner enables actions built from the game's requirements, plus requirement types of their own. The [trading post](../examples/trading-post/TUTORIAL.md) shows how, and [Writing Your Own Rules](writing-rules.md) explains the parts.

The design rationale is in [ADR-0002: Modular Architecture](https://github.com/evefrontier/world-contracts/blob/v1.1.31/docs/adr/0002-modular-architecture.md), and the shared vocabulary in [`CONTEXT.md`](https://github.com/evefrontier/world-contracts/blob/v1.1.31/CONTEXT.md).

---

## Core types

All five live in the [`core` package](https://github.com/evefrontier/world-contracts/tree/v1.1.31/contracts/core/sources).

| Type           | Source                                                                                                                    | What it is                                                                                                                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Entity`       | [`entity.move`](https://github.com/evefrontier/world-contracts/blob/v1.1.31/contracts/core/sources/entity.move)           | The base shared object. Characters, ships and structures are all `Entity`; components and actions are stored as dynamic fields. Its ID is derived from an in-game ID and tenant through the `ObjectRegistry`.      |
| `Component<T>` | [`component.move`](https://github.com/evefrontier/world-contracts/blob/v1.1.31/contracts/core/sources/component.move)     | Typed state `T` installed on an entity under a `u64` component ID, so an entity can hold several of one type (storage `01` and `02`). Single well-known components derive their ID with `component::id_from_name`. |
| `Action`       | [`action.move`](https://github.com/evefrontier/world-contracts/blob/v1.1.31/contracts/core/sources/action.move)           | A named, ordered list of requirements. It runs no logic itself.                                                                                                                                                    |
| `Request`      | [`request.move`](https://github.com/evefrontier/world-contracts/blob/v1.1.31/contracts/core/sources/request.move)         | The checklist for one action invocation. A hot potato (no `copy`, `drop` or `store`): the transaction must satisfy and complete it, or abort.                                                                      |
| `Requirement`  | [`requirement.move`](https://github.com/evefrontier/world-contracts/blob/v1.1.31/contracts/core/sources/requirement.move) | One typed rule: `type_name` (which handler may satisfy it), an optional `component_id` (which component it targets), and `data` (its settings, in BCS).                                                            |

An assembly is a **Creation** in the code: an `Entity` with a `Layout` component from the [`creation` package](https://github.com/evefrontier/world-contracts/tree/v1.1.31/contracts/creation/sources), which groups its modules into sections.

```
Character entity = Entity + Identity        (+ Inventory, …)
Assembly entity  = Entity + Layout + Inventory + PowerGrid + …   ("Creation" in the code)
```

Requirements are built with `requirement::from_config<T: drop>(component_id: Option<u64>, config: T)`. The config's type `T` becomes the requirement's type, recorded with the package's original ID, so requirements keep working after the package is upgraded.

---

## How an action runs

> **An action completes only when every requirement has been satisfied.**

```mermaid
flowchart TD
    Interact["entity.interact(action name)"] --> Request["Request<br/>[requirement 1, requirement 2, …]"]
    Request --> H1["Handler for requirement 1<br/>satisfies it"]
    H1 --> H2["Handler for requirement 2<br/>satisfies it"]
    H2 --> More["… one handler call per requirement,<br/>in declaration order"]
    More --> Complete["entity.complete_request(request)<br/>aborts if anything is left"]
```

1. The transaction calls `entity.interact(name)`. The entity looks up the action and returns a `Request` holding a copy of its requirements. The entity is **locked** until the request completes, so a transaction can have only one open request per entity at a time.
2. The transaction calls the handler for each requirement, **in the order the action declares them**. Each handler takes the next requirement, checks it is the type it owns, enforces the rule's data, and then changes state.
3. The transaction calls `entity.complete_request(request)`, which aborts unless no requirements remain, and unlocks the entity.

All of this happens in one [programmable transaction block (PTB)](https://docs.sui.io/concepts/transactions/prog-txn-blocks).

### Who can satisfy a requirement

A handler takes its requirement with `request::take_next<T>`, which needs a `std::internal::Permit<T>`. Only the module that defines `T` can create that permit, so **only the module that defines a requirement type can satisfy it**. An `inventory::Deposit` requirement can only be satisfied by calling `inventory::deposit`, which enforces the deposit rules.

The handler doesn't choose which component it touches. `entity::component_mut` reads the component ID from the **requirement**, not from the handler's arguments, so a requirement scoped to storage `02` can never be used to change storage `01`.

### Your own requirement types

`requirement::from_config<T>` is public, and owner actions accept any requirement, so your package can define a requirement type and a handler, and add the requirement to an action on an assembly you own. Your handler can only satisfy its own type. It can read other packages' components through their public view functions (such as `inventory::balance_of`) but can't change them, so a builder rule can **allow or block** an action but can't move items or change power itself. The built-in requirements in the same action do that.

The [trading post tutorial](../examples/trading-post/TUTORIAL.md) builds two requirement types, an allowlist and a payment in any coin, as tested code.

### Follow-up requirements

A handler can add requirements to the request while it runs. `take_next` returns a `Frame` alongside the requirement. The handler pushes follow-ups into the frame with `request::require`, then puts them back on the request with `request::enqueue`. Follow-ups are satisfied next, before the action's remaining requirements. If one handler queues several, they are satisfied in **reverse** order: the last one queued comes first.

For example, `inventory::deposit` and `inventory::withdraw` each queue an "online" requirement for the inventory module, which the transaction satisfies by calling `grid_load::assert_online`. So a storage module without power can't be used, and the inventory package doesn't need to know how power works.

Power and inventory handlers also check a **permission**, such as switching the grid or moving cargo out. The owner meets it with their `AccessCap`; anyone else goes through the entity's policy. See [Access and Manifests](access.md).

---

## Owner actions and admin actions

An entity keeps two separate sets of actions:

|                   | Enabled with                  | Removed with                   | Who can do it                                          |
| ----------------- | ----------------------------- | ------------------------------ | ------------------------------------------------------ |
| **Owner actions** | `entity::enable_action`       | `entity::disable_action`       | The entity's owner (holder of its current `AccessCap`) |
| **Admin actions** | `entity::enable_admin_action` | `entity::disable_admin_action` | A game admin                                           |

`interact` takes only a name and looks in the admin actions first. So an admin action **hides** an owner action with the same name: the owner action is stored but can never be reached.

> [!WARNING]
> **Don't reuse the game's action names.** The game enables admin actions on assemblies, including `layout`, `deposit_fuel`, `set_power_grid`, `set_generator`, `set_fuel_bay`, `set_desired_state`, `set_priority`, `bridge_in_<id>` and `bridge_out_<id>`.
>
> - **Prefix your action names**, for example `mytribe_exchange`.
> - **Check first** with `entity::has_admin_action(name)` before enabling an action.
>
> The game can add admin actions later (for example `bridge_in_<id>` when a storage module is installed), so a prefix is safer than checking once.

Every lifecycle operation is itself gated by a request. `enable_action` returns a request carrying an owner requirement, which you satisfy with `entity.verify_owner(&mut request, &cap)`:

```move
let mut request = entity.enable_action(name, action, ctx);
entity.verify_owner(&mut request, &access_cap);
entity.complete_request(request);
```

| Operation                               | Gate                                             |
| --------------------------------------- | ------------------------------------------------ |
| Create an entity (`entity::new`)        | Admin                                            |
| Install or uninstall a component        | Admin                                            |
| Mint or revoke the entity's `AccessCap` | Admin                                            |
| Enable or disable an **owner** action   | Owner                                            |
| Enable or disable an **admin** action   | Admin                                            |
| Delete an entity                        | Admin (all components must be uninstalled first) |

So the game creates entities and installs components, and owners configure what their assemblies do by enabling actions built from the requirements those components provide, plus any requirement types of their own. In Cycle 8, builders add requirements; they don't install components.

The game keeps an assembly's `AccessCap` on its owner's **character**, not in their wallet. To act as owner, a transaction borrows the assembly's cap from the character and returns it in the same transaction. The trading post's `withAssemblyCap` in [`scripts/src/lib/world.ts`](../examples/trading-post/scripts/src/lib/world.ts) does this.

---

## Example: exchange tickets for fuel

This example from ADR-0002 turns a storage unit into a vending machine without any new contract code.

**Setup.** The structure has an `Inventory` component under component ID `STORAGE_01`. The owner enables an action with two requirements: deposit exactly one ticket, then withdraw exactly 10 kg of fuel. Fuel is counted by mass, in base units of 1e-9 kg (see [Items, Fuel and Units](items-fuel-and-units.md)). The withdraw requirement names no variant, so the player chooses which variant of fuel they take; name one with `variant_id` to give out one exact grade.

```move
let action = action::new(vector[
    inventory::deposit_requirement(
        STORAGE_01,
        option::some(TICKET_TYPE_ID), // item type
        option::none(),               // variant: any variant of the type
        option::some(1),              // min quantity
        option::some(1),              // max quantity
    ),
    inventory::withdraw_requirement(
        STORAGE_01,
        option::some(FUEL_TYPE_ID),
        option::none(),
        option::some(10_000_000_000), // 10 kg
        option::some(10_000_000_000),
    ),
]);

let mut request = entity.enable_action(b"mytribe_ticket_for_fuel".to_string(), action, ctx);
entity.verify_owner(&mut request, &access_cap);
entity.complete_request(request);
```

**Use.** A player runs the action in one PTB. This shows only the calls on the structure; [the complete transaction](#the-complete-transaction) adds the player's ship.

```move
let mut request = entity.interact(b"mytribe_ticket_for_fuel".to_string(), ctx);

// Requirement 1: Deposit. Queues an "online" follow-up for the storage module.
inventory::deposit(&mut entity, &mut request, ticket);
grid_load::assert_online(&mut entity, &mut request, &clock);

// Requirement 2: Withdrawal. Also queues an "online" follow-up.
// Items are found by variant key: tenant, type ID, variant ID.
let fuel_key = variant::new_key(TENANT, FUEL_TYPE_ID, FUEL_VARIANT_ID);
let fuel = inventory::withdraw(&mut entity, &mut request, fuel_key, 10_000_000_000, ctx);
grid_load::assert_online(&mut entity, &mut request, &clock);

entity.complete_request(request);
```

```mermaid
sequenceDiagram
    participant PTB as Player / PTB
    participant Entity
    participant Inventory as Inventory component
    participant Grid as Power grid

    PTB->>Entity: interact("mytribe_ticket_for_fuel")
    Entity-->>PTB: Request [Deposit(ticket ×1), Withdrawal(fuel 10 kg)]
    PTB->>Inventory: deposit(ticket)
    Inventory-->>PTB: Deposit satisfied, Online queued
    PTB->>Grid: assert_online
    PTB->>Inventory: withdraw(fuel, 10 kg)
    Inventory-->>PTB: fuel item, Online queued
    PTB->>Grid: assert_online
    PTB->>Entity: complete_request
    Entity-->>PTB: ok, nothing left
```

If the player deposits the wrong item or quantity, calls the handlers out of order, or skips one, the transaction aborts and nothing changes.

> [!NOTE]
> **Items can't appear or disappear.** An on-chain `Item` can only be created by `withdraw` and only accepted by `deposit`. So in the same transaction the ticket must come out of the player's ship, and the fuel must go back into it.
>
> **Docking.** `deposit` only accepts an item that came from the same entity or from an entity **docked** with it (`entity::assert_docked`). When a player docks in the game, the game records it on both entities (`entity::dock`, which only the game can call). Docking at your own structure needs no permission. Docking at someone else's goes through that structure's `dock` action (`docking::dock`), which checks its `Dock` permission, so its owner decides who may dock: by default, only characters on its main manifest. See [Access and Manifests](access.md). `withdraw` has no docking check, because its item can only leave the transaction through a `deposit`.
>
> **Deposit is not bridging.** Moving items between the game and the chain is bridging (`game_item_to_chain_inventory`, `chain_item_to_game_inventory`), which the game does through its own `bridge_in_<id>` and `bridge_out_<id>` actions.

### The complete transaction

The player's ship has its own inventory, and the player owns the ship. To move items in and out of it, the player enables two owner actions on their ship, once:

- **withdraw**: the owner requirement, then a withdraw requirement with no item limits.
- **deposit**: the owner requirement, then a deposit requirement with no item limits.

Then one PTB runs three requests in turn:

1. **On the ship:** `interact` with the ship's withdraw action, `verify_owner` with the ship's `AccessCap`, `withdraw` the ticket, then `complete_request`. `withdraw` also checks the `CargoOut` permission, which the owner meets with the same `AccessCap`.
2. **On the structure:** `interact("mytribe_ticket_for_fuel")`, `deposit` the ticket, `withdraw` the fuel, then `complete_request`. This action has no owner requirement, so any player can use it. Its `deposit` and `withdraw` check the `CargoIn` and `CargoOut` permissions, which the player meets through the structure's policy: the owner sets an empty rule for both on this action, which lets anyone through. See [Access and Manifests](access.md).
3. **On the ship:** `interact` with the ship's deposit action, `verify_owner`, `deposit` the fuel (meeting `CargoIn` with the `AccessCap`), then `complete_request`.

Each `deposit` and `withdraw` is followed by its `grid_load::assert_online` check. Each request locks a different entity, so the three can share one transaction. The ship must be docked at the structure.

The trading post's `buildTrade` in [`scripts/src/lib/world.ts`](../examples/trading-post/scripts/src/lib/world.ts) builds this transaction, and the world SDK's [inventory swap test](https://github.com/evefrontier/world-contracts/blob/v1.1.31/sdk/world-sdk/src/__integration__/inventory-swap.test.ts) runs it with the cases that abort when the ship isn't docked. In both, each ship is a plain storage unit: on chain a ship is an assembly like any structure, with no separate ship type, and a trade only needs its inventory.

---

## Calling actions from a client

Because an action is data, a client can read its requirements and build the matching PTB:

1. Read the action with `entity::owner_action(name)` or `entity::admin_action(name)`, then its requirements with `action::requirements`. They come back in **reverse** declaration order: the last one is handed out first. `owner_action_names` and `admin_action_names` list what an entity exposes.
2. Map each requirement type to its handler call (for example `inventory::Deposit` → `inventory::deposit`).
3. Build a PTB: `interact`, then the handler calls in order (including any follow-ups the handlers queue, which come in reverse order of queuing), then `complete_request`.

Two TypeScript packages help:

- [`@evefrontier/world-sdk`](https://www.npmjs.com/package/@evefrontier/world-sdk) ([source](https://github.com/evefrontier/world-contracts/tree/v1.1.31/sdk/world-sdk)) builds the contract calls, such as `interact`, `enableAction`, `verifyOwner` and `completeRequest`. Its version matches the world-contracts release, except when a release isn't on npm: for `v1.1.31` the examples use 1.1.32, which has the same SDK code.
- [`@evefrontier/dapp-kit`](https://docs.evefrontier.com/cycle/8/tools/dapp-kit) handles the wallet connection (EVE Vault), sponsored transactions and reading data in React dApps.

> [!NOTE]
> **Who pays gas:** in Cycle 8, a player using a builder's action pays the gas themselves. Fenris sponsors only game actions, such as bridging items, depositing fuel, and switching modules on or off.

---

## Upgrades and lifecycle

Behavior lives in components and actions, not the base type, so most changes don't touch the `Entity` type:

- **Additive changes**: add a new requirement type and handler, then expose actions that use it.
- **Bug fixes**: upgrade the package; version checks block old behavior where needed.
- **Stored layout changes**: introduce a new component type (for example `InventoryV2`), install it, migrate state, and remove the old component and the actions that target it.

To retire an action, disable it with `disable_action` or `disable_admin_action`. See [World upgrades](https://docs.evefrontier.com/cycle/8/tools/world-upgrades) for how package upgrades work on Sui.

---

## Trade-offs

- **Clients must understand requirement order.** A PTB has to call handlers in exactly the order the action declares, including follow-ups queued by handlers.
- **Requirement data is BCS bytes.** Configuration is stored encoded, so tools need the config type to decode it.
- **Component IDs are part of action configuration.** An action targets specific components by ID, so those IDs, and who controls the components, matter.

---

## See also

- [Modular Architecture](https://docs.evefrontier.com/cycle/8/smart-contracts/modular-architecture) and [What You Can Build](https://docs.evefrontier.com/cycle/8/smart-contracts/modularity-use-cases) in the builder documentation
- [Items, Fuel and Units](items-fuel-and-units.md)
- [Tutorial: Trade at a Trading Post](../examples/trading-post/TUTORIAL.md)
- [ADR-0002: Modular Architecture](https://github.com/evefrontier/world-contracts/blob/v1.1.31/docs/adr/0002-modular-architecture.md)
- [`CONTEXT.md`: domain vocabulary](https://github.com/evefrontier/world-contracts/blob/v1.1.31/CONTEXT.md)
