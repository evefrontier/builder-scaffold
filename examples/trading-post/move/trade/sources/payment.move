/// A builder-defined requirement: the player pays an exact amount of a chosen
/// coin, such as EVE, to a fixed recipient, usually the owner.
///
/// The owner adds `payment_requirement<T>(amount, recipient)` to an action,
/// where `T` is the coin to be paid in. A player's transaction satisfies it by
/// calling `pay<T>` with a coin of exactly that amount. The coin goes straight
/// to the recipient; this package never holds it.
///
/// The package works with any coin, so it doesn't depend on the one you charge
/// in: the coin type is a type argument, given when the requirement is built.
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
