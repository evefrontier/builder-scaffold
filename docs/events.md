# Events

> [!WARNING]
> This page describes the Cycle 8 world contracts at the snapshot the examples run against, `v1.1.29` (set in [`examples/world.env`](../examples/world.env)). They are still in development and not yet publicly deployed, so events may still change. Where this page disagrees with the code at that snapshot, the code is correct.

Every event the world contracts emit, in one place, for dashboards, alerts and bots. Events record what changed; to read the current state instead, use the packages' view functions, such as `inventory::balance_of`.

---

## Reading events

An event's full type is `<package>::<module>::<Event>`, where `<package>` is the package's **original ID**, the ID it was first published at. It stays the same across upgrades. On localnet, the original IDs are in `examples/vendor/localnet/world.json` under `packages.<name>.originalId` once the network has started.

We use Sui's GraphQL service for events, and gRPC for reading objects. Query events by type; on localnet, GraphQL runs at `http://127.0.0.1:9125/graphql`:

```graphql
{
  events(
    first: 20
    filter: { type: "<inventory original ID>::item::ItemDeposited" }
  ) {
    nodes {
      timestamp
      contents {
        json
      }
    }
  }
}
```

In `contents.json`, `u64` numbers come back as strings. Read them as `BigInt` in TypeScript.

### Units

- Item quantities are in base units: a number of items, or 1e-9 kg for items counted by mass. Inventory space (`capacity`, `used_after`, `volume`) is in nano-m³.
- Fuel amounts, fuel stats and power values in MW are fixed point at 1e9: 1.0 = `1_000_000_000`.
- An item's type is a `key`: a `VariantKey` of `tenant`, `type_id` and `variant_id`.

See [Items, Fuel and Units](items-fuel-and-units.md) for the details.

### Which entity

Most events carry `entity_id`, the object ID of the character, ship or structure. Module, component, fuel bay and generator IDs (`module_id`, `component_id`, `fuel_bay_id`, `generator_id`) are the `u64` component IDs within that entity.

---

## All events

Grouped by what they're about. **Type** is `<package>::<module>`.

### Entities, characters and metadata

| Event                | Type                  | Fields                                                  | When                                                                                                 |
| -------------------- | --------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `EntityCreated`      | `core::entity`        | `entity_id`, `key`                                      | The game created an entity: a character, ship or structure.                                          |
| `EntityDeleted`      | `core::entity`        | `entity_id`, `key`                                      | The game deleted an entity.                                                                          |
| `AccessCapCreated`   | `core::access_cap`    | `cap_id`, `entity`                                      | The game minted an entity's `AccessCap`. `entity` is the entity it controls.                         |
| `AccessCapDestroyed` | `core::access_cap`    | `cap_id`, `entity`                                      | A stale `AccessCap` that was parked in another object was deleted (`entity::destroy_parked_access`). |
| `CharacterCreated`   | `character::identity` | `character_id`, `key`, `tribe_id`, `character_address`  | The game created a character.                                                                        |
| `CharacterUpdated`   | `character::identity` | `character_id`, `key`, `tribe_id`                       | A character was edited. `tribe_id` is its tribe after the edit.                                      |
| `MetadataChanged`    | `metadata::metadata`  | `entity_id`, `entity_key`, `name`, `description`, `url` | An entity's name, description or URL changed.                                                        |
| `VariantRegistered`  | `variant::variant`    | `key`, `id`, `kind`                                     | The game registered an item variant.                                                                 |

### Access and manifests

Who besides the owner may use an entity: its policy (`core::access`) and the shared character lists it can follow (`core::manifest`). See [Access and Manifests](access.md).

| Event               | Type             | Fields                                        | When                                                                                                                                |
| ------------------- | ---------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `OpenChanged`       | `core::access`   | `entity_id`, `open`                           | The owner turned the open switch on or off.                                                                                         |
| `ManifestAttached`  | `core::access`   | `entity_id`, `manifest_id`                    | The owner made a manifest the entity's main manifest.                                                                               |
| `ManifestDetached`  | `core::access`   | `entity_id`                                   | The owner stopped following the main manifest. Rules are kept.                                                                      |
| `StatusChanged`     | `core::access`   | `entity_id`, `status`                         | The entity was released, recalled, abandoned or claimed. `status` is `Owned`, `Released` or `Abandoned`.                            |
| `RuleChanged`       | `core::access`   | `entity_id`, `key`, `set`                     | A rule was set or cleared (`set` is `false`). `key` has the `permission` type name and the `action` name, or none for every action. |
| `ManifestCreated`   | `core::manifest` | `manifest_id`, `cap_id`, `name`               | A manifest was created. `cap_id` is its `ManifestCap`.                                                                              |
| `ManifestRenamed`   | `core::manifest` | `manifest_id`, `name`                         | A manifest was renamed.                                                                                                             |
| `CharactersAdded`   | `core::manifest` | `manifest_id`, `characters`                   | Characters were added to a manifest.                                                                                                |
| `CharactersRemoved` | `core::manifest` | `manifest_id`, `characters`, `roster_version` | Characters were removed. `roster_version` counts removals.                                                                          |
| `ManifestDeleted`   | `core::manifest` | `manifest_id`                                 | A manifest was deleted by its author or an admin.                                                                                   |

### Layout

| Event                   | Type               | Fields                                                       | When                                                                    |
| ----------------------- | ------------------ | ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| `SectionAdded`          | `creation::layout` | `entity_id`, `section_id`, `module_ids`                      | The game added a section of modules to a Creation's layout.             |
| `SectionRemoved`        | `creation::layout` | `entity_id`, `section_id`                                    | The game removed a section from a layout.                               |
| `ModuleAdded`           | `creation::layout` | `entity_id`, `section_id`, `module_id`                       | The game added a module to a section.                                   |
| `ModuleRemoved`         | `creation::layout` | `entity_id`, `section_id`, `module_id`                       | A module was removed from its section.                                  |
| `ModuleSectionMigrated` | `creation::layout` | `entity_id`, `from_section_id`, `to_section_id`, `module_id` | The game moved a module to another section. The module stays installed. |
| `LayoutUninstalled`     | `creation::layout` | `entity_id`                                                  | The game removed a Creation's layout.                                   |

### Inventory and items

| Event                  | Type                   | Fields                                                                                      | When                                                                                                                          |
| ---------------------- | ---------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `InventoryInstalled`   | `inventory::inventory` | `entity_id`, `component_id`, `inventory_type_id`, `name`, `capacity`                        | The game installed an inventory module. `capacity` is in nano-m³.                                                             |
| `InventoryUninstalled` | `inventory::inventory` | `entity_id`, `component_id`, `used_before`, `balance_count`, `batch_count`                  | The game removed an inventory module.                                                                                         |
| `InventoryMigrated`    | `inventory::inventory` | `from_entity_id`, `to_entity_id`, `component_id`, `inventory_type_id`, `capacity`, `used`   | The game moved an inventory, with its items, to another entity.                                                               |
| `ItemMinted`           | `inventory::item`      | `key`, `quantity`, `entity_id`, `component_id`, `balance_after`, `used_after`               | Items were bridged from the game into an inventory.                                                                           |
| `ItemBurned`           | `inventory::item`      | `key`, `quantity`, `entity_id`, `component_id`, `balance_after`, `used_after`               | Items were bridged out of an inventory to the game.                                                                           |
| `ItemDeposited`        | `inventory::item`      | `key`, `quantity`, `entity_id`, `component_id`, `transit_id`, `balance_after`, `used_after` | An item was deposited into an inventory. `balance_after` is the stack's new balance, `used_after` the inventory's used space. |
| `ItemWithdrawn`        | `inventory::item`      | `key`, `quantity`, `entity_id`, `component_id`, `transit_id`, `balance_after`, `used_after` | An item was withdrawn from an inventory.                                                                                      |
| `ItemsDeposited`       | `inventory::item`      | `entity_id`, `component_id`, `batch_index`, `batch_count`, `items`                          | A batch deposit (`inventory::deposit_batch`). One event per batch of entries.                                                 |
| `ItemsWithdrawn`       | `inventory::item`      | `entity_id`, `component_id`, `batch_index`, `batch_count`, `items`                          | A batch withdrawal (`inventory::withdraw_batch`). One event per batch of entries.                                             |
| `ItemsDestroyed`       | `inventory::item`      | `entity_id`, `component_id`, `batch_index`, `balances`                                      | An inventory was uninstalled with items still in it. Lists what was destroyed, in batches.                                    |
| `FuelItemDeposited`    | `inventory::inventory` | `item_id`, `key`, `quantity`, `entity_id`, `fuel_bay_id`                                    | A fuel item went from an inventory straight into a fuel bay (`inventory::deposit_fuel_item`).                                 |

### Power grid and modules

| Event                  | Type                | Fields                                                           | When                                                                                                                                                             |
| ---------------------- | ------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PowerGridInstalled`   | `power::power_grid` | `entity_id`, `component_id`                                      | The game installed a power grid.                                                                                                                                 |
| `PowerGridUninstalled` | `power::power_grid` | `entity_id`, `component_id`                                      | The game removed a power grid.                                                                                                                                   |
| `PowerToggled`         | `power::power_grid` | `entity_id`, `on`                                                | The whole grid was switched on or off (`set_power_grid`).                                                                                                        |
| `DrawChanged`          | `power::power_grid` | `entity_id`, `module_id`, `active_draw`                          | A module's power grant changed, for example after a module was switched on or off, a generator went offline, or the grid tripped. `active_draw` is in MW at 1e9. |
| `ModuleConnected`      | `power::grid_load`  | `entity_id`, `module_id`, `line_loss`, `priority`                | A module was connected to the grid.                                                                                                                              |
| `ModuleDisconnected`   | `power::grid_load`  | `entity_id`, `module_id`                                         | A module was disconnected from the grid.                                                                                                                         |
| `DesiredStateChanged`  | `power::grid_load`  | `entity_id`, `module_id`, `online`                               | A module was switched on or off (`set_desired_state`). Whether it actually gets power shows in `DrawChanged`.                                                    |
| `PriorityChanged`      | `power::grid_load`  | `entity_id`, `module_id`, `priority`                             | A module's priority changed. The grid stores it but doesn't use it when sharing power yet.                                                                       |
| `PowerSpecChanged`     | `power::grid_load`  | `entity_id`, `entity_key`, `module_id`, `power_req`, `draw_kind` | The game changed how much power a module needs. `power_req` is in MW at 1e9.                                                                                     |

### Generators

| Event                      | Type                    | Fields                                                                                                                  | When                                                                                                                                                                     |
| -------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GeneratorInstalled`       | `power::generator`      | `entity_id`, `component_id`                                                                                             | The game installed a generator component.                                                                                                                                |
| `GeneratorUninstalled`     | `power::generator`      | `entity_id`, `component_id`                                                                                             | The game removed a generator component.                                                                                                                                  |
| `GeneratorConnected`       | `power::grid_generator` | `entity_id`, `generator_id`, `fuel_type`, `selectable_fuel_types`, `max_output_mw`, `impulse_limit`, `volatility_limit` | A generator was connected to the grid. `max_output_mw` is in MW at 1e9.                                                                                                  |
| `GeneratorDisconnected`    | `power::grid_generator` | `entity_id`, `generator_id`                                                                                             | A generator was disconnected from the grid.                                                                                                                              |
| `GeneratorToggled`         | `power::grid_generator` | `entity_id`, `generator_id`, `online`                                                                                   | A generator was switched on or off (`set_generator`).                                                                                                                    |
| `GeneratorFuelTypeChanged` | `power::grid_generator` | `entity_id`, `generator_id`, `fuel_type`                                                                                | A generator's preferred fuel type was changed. It burns that while its pool has fuel, then falls back through its selectable types in order. No event marks a fall-back. |
| `GeneratorOutputChanged`   | `power::grid_generator` | `entity_id`, `entity_key`, `generator_id`, `max_output_mw`                                                              | The game changed a generator's rated output. `max_output_mw` is in MW at 1e9.                                                                                            |

### Fuel bays and fuel

| Event                | Type               | Fields                                                                                                                                                                                                        | When                                                                                                         |
| -------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `FuelBayInstalled`   | `power::fuel_bay`  | `entity_id`, `component_id`                                                                                                                                                                                   | The game installed a fuel bay component.                                                                     |
| `FuelBayUninstalled` | `power::fuel_bay`  | `entity_id`, `component_id`                                                                                                                                                                                   | The game removed a fuel bay component.                                                                       |
| `FuelBayAttached`    | `power::grid_fuel` | `entity_id`, `fuel_bay_id`, `capacity`, `containment_rating`                                                                                                                                                  | A fuel bay was connected to the grid. `capacity` is a volume in nano-m³.                                     |
| `FuelBayDetached`    | `power::grid_fuel` | `entity_id`, `fuel_bay_id`                                                                                                                                                                                    | A fuel bay was disconnected from the grid.                                                                   |
| `FuelBayToggled`     | `power::grid_fuel` | `entity_id`, `fuel_bay_id`, `online`                                                                                                                                                                          | A fuel bay was switched on or off (`set_fuel_bay`).                                                          |
| `FuelAdded`          | `power::grid_fuel` | `entity_id`, `fuel_bay_id`, `fuel_type`, `amount`, `resulting_amount`, `resulting_impulse`, `resulting_containment_burden`, `resulting_volatility`, `resulting_thermal_inefficiency`, `resulting_unit_volume` | Fuel was deposited into a bay. `amount` is what went in; the `resulting_*` fields are the bay's blend after. |
| `FuelWithdrawn`      | `power::grid_fuel` | `entity_id`, `fuel_type`, `fuel_bay_id`, `quantity`, `remaining`                                                                                                                                              | Fuel was taken for a warp. `remaining` is what the whole pool of that fuel type holds after, not one bay.    |
| `FuelSiphoned`       | `power::grid_fuel` | `tenant`, `entity_id`, `fuel_bay_id`, `fuel_type`, `quantity`, `impulse`, `volatility`, `containment_burden`, `thermal_inefficiency`, `unit_volume`                                                           | Fuel was siphoned out of a bay. The game mints it as an item stack from this event's values.                 |
| `FuelLoadDestroyed`  | `power::grid_fuel` | `entity_id`, `fuel_bay_id`, `fuel_type`, `quantity`, `impulse`, `containment_burden`, `volatility`, `thermal_inefficiency`, `unit_volume`                                                                     | A fuel load was destroyed because its bay no longer exists.                                                  |

### Killmails

| Event             | Type               | Fields                                                                                                              | When                 |
| ----------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `KillmailCreated` | `killmail::record` | `key`, `id`, `killer_id`, `victim_id`, `reported_by_character_id`, `loss_type`, `kill_timestamp`, `solar_system_id` | A kill was recorded. |

---

## Builder events

Your own package can emit events too. The trading post's payment rule emits `Paid { payer, recipient, amount, coin }` for each payment, so a dApp or bot can list sales (see [`payment.move`](../examples/trading-post/move/trade/sources/payment.move)). Its type uses your package's original ID.

---

## Common uses

| To build         | Watch                                                                                                                                              |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| A stock display  | `ItemDeposited`, `ItemWithdrawn`, `ItemMinted` and `ItemBurned`, using `balance_after`                                                             |
| A sales history  | Your own payment event, such as the trading post's `Paid`, or `ItemWithdrawn` on your structure                                                    |
| A low-fuel alert | `FuelAdded` and `FuelWithdrawn`, then read `power_grid::projected_fuel` for the current amount, which also counts fuel burned since the last event |
| A power monitor  | `DrawChanged`, `DesiredStateChanged` and `PowerToggled`                                                                                            |

Fuel burns continuously, but burning emits no event. For how much fuel is left right now, read the grid's projected values rather than adding up events.

---

## See also

- [Items, Fuel and Units](items-fuel-and-units.md): units and amounts
- [Architecture](architecture.md): how actions and requests work
- [Access and Manifests](access.md): who may use an entity besides its owner
- [Sui GraphQL](https://docs.sui.io/concepts/data-access/graphql-rpc)
