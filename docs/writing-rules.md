# Writing Your Own Rules

> [!WARNING]
> This page describes the Cycle 8 world contracts at the snapshot the examples run against, `v1.1.22` (set in [`examples/world.env`](../examples/world.env)). They are still in development and not yet publicly deployed, so details may still change. Where this page disagrees with the code at that snapshot, the code is correct.

The game's requirements decide **what** an action does: which items move, how much fuel goes in. Your own requirement type decides **who** may use it, **when**, or **at what price**. This page shows how to write one, using the trading post's two rules as worked examples: an allowlist and a payment. Both are tested code in [`examples/trading-post/move/trade`](../examples/trading-post/move/trade/).

It assumes you know how an action runs; see [Architecture](architecture.md#how-an-action-runs).

---

## What a rule can and can't do

A rule is a requirement type defined in your package, with a handler that satisfies it. The owner adds it to an owner action on their assembly, and every player who uses the action must call your handler.

- **It can allow or block the action.** If your handler aborts, the whole transaction aborts and nothing changes.
- **It can read** other packages' state through their public view functions, such as `inventory::balance_of` or a variant's values.
- **It can move what the player hands it**, such as a `Coin` passed into your handler.
- **It can't change the game's components.** Moving items or changing power needs that component type's permit, which only its own package can create. The game's requirements in the same action do that.

---

## The four parts

Every rule has the same shape:

1. **A requirement type** with `drop`. Its fields are the rule's settings.
2. **A builder** that wraps the settings with `requirement::from_config`. The owner calls it to put the rule in an action.
3. **A handler** that takes the requirement with `take_next` and a permit for your type, reads the settings, checks them, and aborts if the check fails.
4. **`request::destroy_empty_frame`** at the end of the handler, when it queues no follow-ups.

Only your module can create a `Permit` for your type, so only your handler can satisfy your requirement, and nobody can satisfy it without running your checks.

---

## Example: an allowlist

Only characters on the owner's list may use the action. From [`allowlist.move`](../examples/trading-post/move/trade/sources/allowlist.move):

**The settings and the state.** The requirement only names which allowlist to check. The list itself is a shared object, so any transaction can read it, and a cap controls who may change it:

```move
// move/trade/sources/allowlist.move (simplified)
public struct Allowlist has key {
    id: UID,
    members: Table<ID, bool>,
}

public struct AllowlistAdminCap has key, store {
    id: UID,
    allowlist_id: ID,
}

public struct OnAllowlist has drop {
    allowlist_id: ID,
}
```

**The builder:**

```move
// move/trade/sources/allowlist.move
public fun on_allowlist_requirement(allowlist_id: ID): Requirement {
    requirement::from_config(option::none(), OnAllowlist { allowlist_id })
}
```

`option::none()` is the component ID: this rule doesn't target one of the assembly's components.

**The handler:**

```move
// move/trade/sources/allowlist.move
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

The two checks before the membership check matter most. Any shared object can be passed into a transaction, so:

- **Check you got the right shared object.** Without the first check, a player could create their own allowlist, add themselves, and pass it in.
- **Check the sender owns the character.** Without the second check, a player could pass in a character that is on the list but isn't theirs.

The list holds character IDs, not wallet addresses. It uses a `Table`, so lookups stay fast and the object stays small however long the list grows.

---

## Example: a payment

The player pays an exact amount of a chosen coin, such as EVE, to a fixed recipient, usually the owner. From [`payment.move`](../examples/trading-post/move/trade/sources/payment.move):

```move
// move/trade/sources/payment.move
public struct Payment has drop {
    amount: u64,
    recipient: address,
    coin: TypeName,
}

public fun payment_requirement<T>(amount: u64, recipient: address): Requirement {
    requirement::from_config(
        option::none(),
        Payment { amount, recipient, coin: type_name::with_original_ids<T>() },
    )
}
```

```move
// move/trade/sources/payment.move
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

- **Any coin.** The coin is a type argument, `T`, recorded in the requirement when the owner builds it. `pay` aborts with `EWrongCoin` if the player pays in another. The package doesn't depend on the coin it charges in, so the same code works for EVE or any other coin.
- **Read settings in field order.** The settings are stored as BCS bytes, so the handler peels them in the order the struct declares its fields.
- **The coin goes straight to the recipient.** The package never holds funds, so there is nothing to withdraw or lose.
- **Exact amount.** A coin worth more or less aborts. The client builds a coin of exactly the price.
- **An event per payment** (`Paid`) lets a dApp or bot list sales without scanning transactions.

Amounts are in the coin's smallest unit.

---

## Putting a rule in an action

The owner builds the action with the rule **first**, so it runs before any item moves. From the trading post's [`scripts/src/lib/world.ts`](../examples/trading-post/scripts/src/lib/world.ts):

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

`paymentCoinType` picks the coin: the trading post charges in EVE.

Then the game's deposit and withdraw requirements follow, and the owner enables the action under a prefixed name (see [Owner actions and admin actions](architecture.md#owner-actions-and-admin-actions)). To change who's on the allowlist later, the owner calls `add` or `remove` with the cap; the action itself doesn't change.

## Satisfying a rule in the player's transaction

The player's transaction calls the handlers in the same order the action lists the requirements:

```ts
// scripts/src/lib/world.ts (buildTrade, simplified)
const request = interact(tx, world, post, args.action)
if (rules.allowlist) {
  tx.moveCall({
    target: `${args.tradePackage}::allowlist::assert_on_allowlist`,
    arguments: [request, tx.object(rules.allowlist), tx.object(ship.character)],
  })
}
if (rules.payment !== undefined) {
  const type = paymentCoinType(world)
  const coin = coinWithBalance({ type, balance: rules.payment })
  tx.moveCall({
    target: `${args.tradePackage}::payment::pay`,
    typeArguments: [type],
    arguments: [request, coin],
  })
}
const anyone = { accessBy: 'policy' } as const
if (given) deposit(tx, world, post, request, anyone, given)
const received = withdraw(tx, world, post, request, anyone, rules.receive)
completeRequest(tx, world, post, request)
```

---

## Testing a rule

- **Move unit tests.** [`trade_tests.move`](../examples/trading-post/move/trade/tests/trade_tests.move) checks that `pay` sends the coin, rejects the wrong amount and the wrong coin, and can't satisfy a requirement of another type, and that an allowlist's cap can change only its own list. Run them with `pnpm move:test`.
- **End to end.** Each trading post step checks that a bad trade is refused: a character not on the allowlist (`ENotOnAllowlist`), and the wrong payment (`EWrongAmount`). Run them with `pnpm all`.

Test the refusals as well as the success. A rule that never aborts allows everything.

---

## Other rules you can write

Each follows the same four parts:

- **Item properties.** Take the item and its `&Variant`, check that `variant.key()` matches `item.key()`, read a property with `variant::value_u64`, and pass the same item on to `inventory::deposit` in the same call. See [Items, Fuel and Units](items-fuel-and-units.md#items-and-variants).
- **Opening hours or cooldowns.** Pass the Sui `Clock` to your handler and check the time. For a cooldown, keep the last use per character in your own shared object.
- **Limits per player.** Count uses per character in your own shared object, and abort once a character reaches the limit.

---

## Checklist

- [ ] The requirement type has `drop`, and its fields are the settings.
- [ ] The handler takes the requirement with your own type's permit.
- [ ] Settings are read in the order the struct declares them.
- [ ] Every shared object passed in is checked against the ID in the settings.
- [ ] The sender is checked against any character passed in.
- [ ] The rule goes first in the action.
- [ ] The action has a prefixed name.
- [ ] Tests cover the refusals.
