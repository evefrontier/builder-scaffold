# Access and Manifests

> [!WARNING]
> This page describes the Cycle 8 world contracts at the snapshot the examples run against, `v1.1.31` (set in [`examples/world.env`](../examples/world.env)). They are still in development, so details may still change. Where this page disagrees with the code at that snapshot, the code is correct.

Every entity has one owner: whoever holds its `AccessCap`. The owner can always do everything. Each entity also has a **policy**, which says who else may use it, permission by permission. This page is the reference for policies, rules and manifests: the Move calls, the world SDK helpers, the order a policy is checked in, and the events. For the ideas behind them, see the builder documentation's [Access Control and Manifests](https://docs.evefrontier.com/cycle/8/smart-contracts/access-control-and-manifests) page.

The code is in the `core` package: [`access.move`](https://github.com/evefrontier/world-contracts/blob/v1.1.31/contracts/core/sources/access.move), [`policy.move`](https://github.com/evefrontier/world-contracts/blob/v1.1.31/contracts/core/sources/policy.move) and [`manifest.move`](https://github.com/evefrontier/world-contracts/blob/v1.1.31/contracts/core/sources/manifest.move). The world SDK's helpers are in [`access.ts`](https://github.com/evefrontier/world-contracts/blob/v1.1.31/sdk/world-sdk/src/packages/access.ts) and [`manifest.ts`](https://github.com/evefrontier/world-contracts/blob/v1.1.31/sdk/world-sdk/src/packages/manifest.ts). The design is in [ADR-0007: Access Control](https://github.com/evefrontier/world-contracts/blob/v1.1.31/docs/adr/0007-access-control.md).

---

## Permissions

Power and inventory handlers each check a **permission**. The handler pushes `access::requirement<P>()` onto the request, and the transaction has to meet it before the request completes, the same way it meets any other requirement (see [Architecture](architecture.md#how-an-action-runs)).

| Permission         | Module                  | Checked by                                                              | Sent by         |
| ------------------ | ----------------------- | ----------------------------------------------------------------------- | --------------- |
| `SwitchGrid`       | `power::power_grid`     | Switching the grid on or off                                            | Any app         |
| `OperateGenerator` | `power::grid_generator` | Bringing a generator online or offline, and choosing its preferred fuel | Any app         |
| `OperateFuelBay`   | `power::grid_fuel`      | Bringing a fuel bay online or offline                                   | Any app         |
| `OperateModule`    | `power::grid_load`      | Switching a module on or off, and setting its priority                  | Any app         |
| `Refuel`           | `power::grid_fuel`      | Putting fuel in                                                         | The game client |
| `CargoIn`          | `inventory::inventory`  | `deposit`: an item going into an inventory                              | Any app         |
| `CargoOut`         | `inventory::inventory`  | `withdraw`: an item coming out of an inventory                          | Any app         |
| `GameCargoIn`      | `inventory::inventory`  | Bridging an item from the game into an inventory                        | The game client |
| `GameCargoOut`     | `inventory::inventory`  | Bridging an item from an inventory to the game                          | The game client |
| `Dock`             | `core::docking`         | Docking a ship at the entity. Docking at your own needs no permission   | The game client |

Docking at your own structure needs no permission. To dock at someone else's, the structure's `Dock` permission must allow it, so its owner decides who may dock: by default, only characters on its main manifest. The game and the chain both check it. The world SDK's `setRule` doesn't list `Dock` yet, so pass its full Move type, `<core package>::docking::Dock`. Use the core package's original ID, which differs from its latest one after an upgrade, as it does on Stillness (the trading post's `dockPermission` builds it).

The game client sends its own permissions and pays their gas, so a policy can share them with a manifest or with anyone, but not with a rule you've written in Move.

Your own components can check permissions of their own: push `access::requirement<YourPermission>()` from your handler, and the same policy governs it.

---

## Meeting a permission

There are two ways:

- **As the owner:** `access::verify_owner(entity, request, cap)`, with the entity's `AccessCap`. The owner always passes.
- **Through the policy:** `access::resolve(entity, request)`. It replaces the permission with the policy's rule for it, which the transaction then meets like any other requirement. For a manifest, that's `manifest::verify_character`, with the caller's character and its `AccessCap`.

`resolve` decides in this order:

1. The entity is **abandoned**: anyone passes.
2. There's a rule for this permission **on this action**: use it.
3. There's a rule for this permission on **every action**: use it.
4. The **open** switch is on: anyone passes.
5. There's a **main manifest**: the caller must be on it.
6. Otherwise it aborts with `EOwnerOnly`: only the owner may.

A rule is a list of requirements. An empty rule lets anyone through. A manifest rule needs the caller on that manifest. A rule can also hold your own requirement types, such as a fee or a cooldown (see [Writing Your Own Rules](writing-rules.md)), but not access or manifest requirements themselves (`EReservedRequirement`).

In the world SDK, the handlers that check a permission take an `access` argument, and `satisfyAccess` meets it:

```ts
import { deposit, withdraw } from '@evefrontier/world-sdk'

// As the owner: the AccessCap (an object ID or a transaction argument).
withdraw(tx, world, ship, request, shipCap, { key, quantity: 10n })

// Through the policy: the rule decides.
deposit(tx, world, post, request, { accessBy: 'policy' }, item)

// Through the policy, as a character on a manifest.
withdraw(
  tx,
  world,
  post,
  request,
  {
    accessBy: 'member',
    manifest,
    character,
    characterCap,
  },
  { key, quantity: 1n },
)
```

For a rule that holds your own requirements, use `{ accessBy: 'policy' }` and then call your own handlers, in the order the rule lists them.

---

## Editing the policy

Only the owner edits the policy. Each call returns a request that the owner's `AccessCap` meets; the SDK helpers take the cap and complete the request.

| Move (`core::access`)    | World SDK              | What it does                                                          |
| ------------------------ | ---------------------- | --------------------------------------------------------------------- |
| `set_open`               | `setOpen`              | Turn the open switch on or off.                                       |
| `attach_manifest`        | `attachManifest`       | Follow a manifest as the main manifest, proven by its `ManifestCap`.  |
| `attach_listed_manifest` | `attachListedManifest` | Follow a manifest the owner's character is on.                        |
| `detach_manifest`        | `detachManifest`       | Stop following the main manifest. Rules are kept.                     |
| `set_rule<P>`            | `setRule`              | Set the rule for permission `P`, on every action or one named action. |
| `set_list_rule<P>`       | `setListRule`          | Point `P` (or one action) at a manifest, proven by its `ManifestCap`. |
| `set_listed_rule<P>`     | `setListedRule`        | Point `P` (or one action) at a manifest the owner's character is on.  |
| `clear_rule<P>`          | `clearRule`            | Remove a rule.                                                        |

A policy holds at most 100 rules (`ETooManyRules`). The open switch only lets others use permissions; it never lets them claim the entity or change its policy.

### Example: opening a shop

Cargo defaults to the owner and the main manifest. A shop needs anyone to move cargo through its trade action, and nothing else. Visitors must also be able to dock, and `Dock` has the same default, so a shop open to everyone also needs an empty `Dock` rule. The trading post does both when it enables an action (`enableTradeAction` in [`world.ts`](../examples/trading-post/scripts/src/lib/world.ts)):

```ts
import { enableAction, setRule } from '@evefrontier/world-sdk'
import { dockPermission } from './world.js' // the trading post's own helper

enableAction(tx, world, post, name, requirements, cap)
for (const permission of ['CargoIn', 'CargoOut'] as const) {
  setRule(tx, world, post, cap, permission, name, [])
}
setRule(tx, world, post, cap, dockPermission(world), null, [])
```

The cargo rules name the action, so the rest of the trading post stays closed. The `Dock` rule names no action, so it covers docking however the game asks. For a members-only shop with no Move code, use `setListRule` with a manifest in place of the empty rule.

---

## Manifests

A manifest is a shared list of up to 1,000 characters (`ETooManyCharacters`). It isn't part of any entity: policies point at it, so one list can serve many entities, and one edit applies to all of them.

A manifest can be deleted by its author or by an admin. Delete it in two steps. First, start a request: `request_author_delete`, met with `verify_author` and the `ManifestCap`, or `request_admin_delete`. Then call `delete`, naming every character still on the list (`ECharactersLeft`). After that, a rule that needs a character on that manifest can't be met. Open rules and rules of your own are unaffected. `destroy_cap` burns a `ManifestCap`. Burning the cap of a manifest that still exists freezes its list, and then only an admin can delete it. The world SDK doesn't have helpers for these calls yet.

Whoever holds the manifest's `ManifestCap` edits it. That can be a player, or a contract that keeps the cap and decides who may edit.

| Move (`core::manifest`) | World SDK          | What it does                                              |
| ----------------------- | ------------------ | --------------------------------------------------------- |
| `new`                   | `newManifest`      | Share a new, empty manifest and return its `ManifestCap`. |
| `rename`                | `renameManifest`   | Rename it.                                                |
| `add_characters`        | `addCharacters`    | Add characters, by their entity IDs.                      |
| `remove_characters`     | `removeCharacters` | Remove characters.                                        |
| `verify_character`      | `verifyCharacter`  | Meet a manifest requirement as a listed character.        |
| `delete`                | Not yet            | Delete it, with a completed delete request.               |

`memberRequirement` builds a manifest requirement directly, for a rule of your own that also needs the caller on a list.

---

## Ownership

An entity is **Owned**, **Released** or **Abandoned**.

| Move (`core::access`) | Who                          | What it does                                                                                                        |
| --------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `release`             | Owner, sponsored by the game | Offer the entity to the main manifest (or to anyone, with none). The owner keeps it until someone claims it.        |
| `recall`              | Owner, sponsored by the game | Cancel a release.                                                                                                   |
| `abandon`             | Owner, sponsored by the game | Give it up for good. The owner's cap stops working, anyone passes every permission, and any character can claim it. |
| `settle_claim`        | The game                     | Mark the entity Owned again, after the game has minted the claimant's `AccessCap`.                                  |

The SDK wraps the first three as `changeOwnership(tx, world, entity, cap, 'release' | 'recall' | 'abandon')`. A new owner keeps the policy until they change it. Transferring the `AccessCap` also hands the entity over, and keeps its state.

Any object can hold an entity's `AccessCap` and lend it out by its own rules, so a vault, a DAO or a multisig can own an entity. A cap left parked in an object after the entity changed hands can be deleted with `entity::destroy_parked_access` (`destroyParkedAccess`).

---

## Events

| Event               | Type             | Fields                                        |
| ------------------- | ---------------- | --------------------------------------------- |
| `OpenChanged`       | `core::access`   | `entity_id`, `open`                           |
| `ManifestAttached`  | `core::access`   | `entity_id`, `manifest_id`                    |
| `ManifestDetached`  | `core::access`   | `entity_id`                                   |
| `StatusChanged`     | `core::access`   | `entity_id`, `status`                         |
| `RuleChanged`       | `core::access`   | `entity_id`, `key`, `set`                     |
| `ManifestCreated`   | `core::manifest` | `manifest_id`, `cap_id`, `name`               |
| `ManifestRenamed`   | `core::manifest` | `manifest_id`, `name`                         |
| `CharactersAdded`   | `core::manifest` | `manifest_id`, `characters`                   |
| `CharactersRemoved` | `core::manifest` | `manifest_id`, `characters`, `roster_version` |

[Events](events.md#access-and-manifests) says when each is emitted.

---

## See also

- [Architecture](architecture.md): how actions and requests work
- [Writing Your Own Rules](writing-rules.md): requirement types you can put in a rule
- [The trading post](../examples/trading-post/TUTORIAL.md): a shop opened with empty cargo rules
