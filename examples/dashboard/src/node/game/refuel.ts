/**
 * Game stand-in for localnet: the owner adds 400 kg of fuel to the depot, as
 * a player does in the client. The owner signs, and the game sponsors.
 */
import {
  completeRequest,
  depositFuel,
  deriveVariantId,
  interact,
  MASS_UNIT,
} from '@evefrontier/world-sdk'
import { Transaction } from '@mysten/sui/transactions'
import { FUEL, FUEL_BAY } from '../../shared/depot.js'
import {
  executeSponsored,
  loadContext,
  localAccount,
  withDepotCap,
} from '../context.js'

const ctx = loadContext()
const tx = new Transaction()
const depot = tx.object(ctx.depot)
await withDepotCap(ctx, tx, (cap) => {
  const request = interact(tx, ctx.world, depot, 'deposit_fuel')
  depositFuel(tx, ctx.world, depot, request, cap, {
    fuelBayId: FUEL_BAY,
    variant: deriveVariantId(ctx.world, FUEL),
    amount: 400n * MASS_UNIT,
  })
  completeRequest(tx, ctx.world, depot, request)
})
await executeSponsored(ctx, tx, ctx.owner, localAccount('SPONSOR'))
console.log('added 400 kg of fuel')
