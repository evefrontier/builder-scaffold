# Items, Fuel and Units

> [!WARNING]
> In Cycle 8, items are identified by **variant** and every amount uses one base unit, 1e9. This page describes the Cycle 8 world contracts at the snapshot the examples run against, `v1.1.25` (set in [`examples/world.env`](../examples/world.env)). They are still in development and not yet publicly deployed, so details may still change. Where this page disagrees with the code at that snapshot, the code is correct.

This page is a reference for builders who write fuel, power or inventory rules, or read events. It assumes you have read [Modular Architecture](https://docs.evefrontier.com/cycle/8/smart-contracts/modular-architecture).

---

## Units

Every quantity on-chain is a whole number in **base units**. What one base unit means depends on how the item type is counted:

| Counted by | 1 base unit | Decimals | Example                |
| ---------- | ----------- | -------- | ---------------------- |
| **Units**  | one item    | 0        | 3 items = `3`          |
| **Mass**   | 1e-9 kg     | 9        | 1 kg = `1_000_000_000` |

The variant says which one applies. **Fuel is always counted by mass.**

Mass amounts have two more limits, because the game keeps fewer decimals than the chain:

- **Step:** every mass amount must be a whole multiple of 0.0001 kg (`100_000` base units). Anything else aborts.
- **Minimum:** any mass amount moved into or out of an inventory must be at least 0.01 kg (`10_000_000`). A partial withdrawal must leave either nothing or at least 0.01 kg.

Fuel stats, power in MW and other fixed-point values use the same scale: 1.0 = `1_000_000_000`. So power can be fractional, such as 0.5 MW.

| You want                         | Pass             |
| -------------------------------- | ---------------- |
| 1 item                           | `1`              |
| 0.01 kg (the smallest mass move) | `10_000_000`     |
| 1 kg                             | `1_000_000_000`  |
| 12.5 kg                          | `12_500_000_000` |
| An impulse of 1.5                | `1_500_000_000`  |
| 10 MW                            | `10_000_000_000` |
| 0.5 MW                           | `500_000_000`    |

---

## Items and variants

Every item type is a NeoType **variant**, identified by a `VariantKey`:

```move
public struct VariantKey has copy, drop, store {
    tenant: String,   // the game server, 1 to 64 bytes
    type_id: u64,     // the item type
    variant_id: u64,  // the game's variant ID; 0 = no variant
}
```

The game registers each variant once, as a frozen `Variant` object holding its property values. A variant's values never change. Items and stacks store only the key; to read the values, a function takes `&Variant`.

Only identical variants stack together, so an inventory can hold several stacks of the same type, one per variant.

---

## Fuel and power rules

**Depositing fuel.** `grid_fuel::deposit_fuel` takes the fuel's `&Variant` and an amount in base units:

```move
public fun deposit_fuel(
    entity: &mut Entity,
    req: &mut Request,
    fuel_bay_id: u64,
    variant: &Variant,
    amount: u64,       // base units (1e-9 kg), a whole multiple of 0.0001 kg
    clock: &Clock,
)
```

The fuel type and stats come from the variant: impulse, thermal inefficiency, containment burden and volatility. You don't pass them. A deposit needs both the owner and a Fenris sponsor.

**The fuel rule.** `power_grid::deposit_fuel_requirement` sets which fuel a deposit accepts. Every value is at 1e9:

| Argument                 | Meaning                                 | Unit                 |
| ------------------------ | --------------------------------------- | -------------------- |
| `fuel_types`             | Allowed fuel type IDs; empty allows any | type IDs             |
| `min_impulse`            | Lowest impulse accepted                 | 1e9 = 1.0            |
| `max_containment_burden` | Highest containment burden accepted     | 1e9 = 1.0            |
| `min_amount`             | Smallest deposit                        | base units (1e-9 kg) |
| `max_amount`             | Largest deposit                         | base units (1e-9 kg) |

`option::none()` skips a check.

**Other power values at 1e9:**

- Every MW value: `capacity_mw`, `used_mw` and `max_output_mw` in the power grid and generator requirements, a module's `draw` in `online_requirement`, and the projected and snapshot values you read back.
- Fuel bay `containment_rating`.
- `fuel_quantity` and `fuel_impulse` in the power grid requirement.
- A generator's `impulse_limit` and `volatility_limit`.

A generator's output keeps its fraction: half of 15 MW is 7.5 MW (`7_500_000_000`), not 7.

**A fuel bay's capacity is a volume**, in nano-m³ (1e-9 m³). Each fuel has a `unit_volume` from its variant: m³ per kg at 1e9, that is 1 ÷ density. A bay is full when its fuel's mass × `unit_volume` reaches the capacity, so the same bay holds more kg of a dense fuel than of a light one. A deposit that would go over aborts with `EFuelOverCapacity`. Separately, one bay holds at most about 184 million kg (`power_grid::max_fuel_bay_quantity()`); going over that aborts with `EFuelBayTooHeavy` (code 22).

To read a bay's fill, `power_grid::unit_volume(&fuel)` gives the blend's `unit_volume` and `power_grid::fuel_volume(&fuel)` its volume in nano-m³.

**Mixing fuels in one bay.** Stats blend by mass, as a weighted average. `unit_volume` blends the same way, rounded up, so a bay never reports less volume than it holds. **Containment burden takes the highest value** instead: a little high-burden fuel raises the whole bay's burden. Keep that in mind if your rule sets `max_containment_burden`.

### Worked example: 5 to 50 kg of one fuel, impulse at least 1.5

```move
power_grid::deposit_fuel_requirement(
    vector[FUEL_TYPE_ID],              // fuel_types: this type only
    option::some(1_500_000_000),       // min_impulse: 1.5
    option::none(),                    // max_containment_burden: no limit
    option::some(5_000_000_000),       // min_amount: 5 kg
    option::some(50_000_000_000),      // max_amount: 50 kg
)
```

The same rule with the world SDK:

```ts
import {
  MASS_UNIT,
  POWER_SCALE,
  depositFuelRequirement,
} from '@evefrontier/world-sdk'

depositFuelRequirement(tx, config, {
  fuelTypes: [FUEL_TYPE_ID],
  minImpulse: (3n * POWER_SCALE) / 2n, // 1.5
  minAmount: 5n * MASS_UNIT, // 5 kg
  maxAmount: 50n * MASS_UNIT, // 50 kg
})
```

With this rule, a deposit of 4 kg aborts, 5 kg and 50 kg pass, and 50.0001 kg aborts. So does any fuel of another type or with an impulse below 1.5.

> [!NOTE]
> Old fuel rules used plain units for amounts and 1e4 for stats. A rule written that way, such as `max_amount = 100`, now means 100 nano-kg and rejects almost every deposit.

---

## Inventory rules

**Items are found by variant.** Bridge, deposit, withdraw and balance functions take a `VariantKey` instead of a type ID. For example:

```move
let key = variant::new_key(tenant, TICKET_TYPE_ID, 0); // 0 = no variant
let ticket = inventory::withdraw(&mut entity, &mut request, key, 1, ctx);
let stock = inventory::balance_of(&entity, STORAGE_01, key);
```

**Rules can name one variant.** The rule builders (`deposit_requirement`, `withdraw_requirement`, `bridge_in_requirement`, `bridge_out_requirement`) take an optional `variant_id` after `type_id`:

```move
inventory::withdraw_requirement(
    STORAGE_01,                  // component_id
    option::some(FUEL_TYPE_ID),  // type_id
    option::some(FUEL_GRADE_A),  // variant_id: this variant only
    option::some(5_000_000_000), // min_quantity: 5 kg
    option::some(5_000_000_000), // max_quantity: 5 kg
)
```

- `variant_id` needs `type_id`; setting a variant without a type aborts.
- Without `variant_id`, any variant of the type passes. On a withdrawal, the player then chooses which variant comes out, which may be the best grade you hold. On a deposit, they choose which they hand over. Set `variant_id` when the action must give or take one exact variant.
- Minimum and maximum quantities are in base units: items for a type counted by units, 1e-9 kg for mass.

**Space is in nano-m³.** An inventory's `capacity` and `used` are in nano-m³ (1e-9 m³). A stack's volume is `ceil(unit_volume × quantity / 10^decimals)`, where `unit_volume` comes from the variant. You don't pass volume.

**Tenant.** Items must belong to the entity's tenant.

**Fuel from an inventory.** `inventory::deposit_fuel_item` burns a fuel `Item` straight into a fuel bay. The fuel rule applies, and it needs both the owner and a Fenris sponsor.

---

## Events

| Event                                                        | Amounts                        | Notes                                                                                                                                                             |
| ------------------------------------------------------------ | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FuelAdded`                                                  | `amount`, `resulting_*` at 1e9 | `resulting_unit_volume` is the bay's blend after the deposit                                                                                                      |
| `FuelWithdrawn`                                              | `quantity`, `remaining` at 1e9 | Fuel taken for a warp. `fuel_bay_id` is set when the fuel came from one bay. `remaining` is always what the whole pool of that fuel type holds after, not one bay |
| `FuelSiphoned`                                               | `quantity` and stats at 1e9    | Also carries `tenant` and `unit_volume`                                                                                                                           |
| `FuelLoadDestroyed`                                          | `quantity` and stats at 1e9    | Also carries `unit_volume`                                                                                                                                        |
| `ItemMinted`, `ItemBurned`, `ItemDeposited`, `ItemWithdrawn` | `quantity` in base units       | `key: VariantKey` replaces the type ID                                                                                                                            |
| `ItemsDeposited`, `ItemsWithdrawn`, `ItemsDestroyed`         | each entry in base units       | Each entry carries a `key`                                                                                                                                        |
| `FuelItemDeposited`                                          | `quantity` in base units       | New: `{ item_id, key, quantity, entity_id, fuel_bay_id }`                                                                                                         |

To show a mass amount in kg, or a power value in MW, divide by `1_000_000_000`. Power values in events, such as `active_draw` in `DrawChanged`, are at 1e9 too.

---

## World SDK

- `POWER_SCALE`, `VALUE_SCALE` and `MASS_UNIT` are all `1_000_000_000n`. MW values, such as a module's `powerReq`, are at `POWER_SCALE`.
- A fuel bay's `capacity` is in nano-m³, and fuel reads include `unitVolume`.
- `deriveVariantId` finds a variant's object ID.
- `depositFuel` takes the variant object and an amount in base units.
- `registerVariant` is admin only.
- `variantKey` builds a `VariantKey` in a transaction, `ItemRule` gains `variantId`, and `depositFuelItem` wraps `inventory::deposit_fuel_item`.

---

## See also

- [Modular Architecture](https://docs.evefrontier.com/cycle/8/smart-contracts/modular-architecture)
- [What You Can Build](https://docs.evefrontier.com/cycle/8/smart-contracts/modularity-use-cases)
- [Tutorial: Trade at a Trading Post](../examples/trading-post/TUTORIAL.md), which registers unit and mass variants and fuels its structures
- [ADR-0005: Power network](https://github.com/evefrontier/world-contracts/blob/v1.1.25/docs/adr/0005-onchain-power-network.md)
- [ADR-0006: NeoTypes on chain](https://github.com/evefrontier/world-contracts/blob/v1.1.25/docs/adr/0006-neotypes-on-chain.md)
