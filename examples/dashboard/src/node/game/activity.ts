/**
 * Game stand-in for localnet: the owner moves items between the game and the
 * depot, as a player does in the client. 15 parts go out to the game, and 20
 * ore come in, so the parts drop below their minimum. The owner signs, and
 * the game sponsors.
 */
import {
  chainItemToGame,
  completeRequest,
  deriveVariantId,
  gameItemToChain,
  interact,
  verifyOwner,
} from '@evefrontier/world-sdk'
import { Transaction } from '@mysten/sui/transactions'
import { INVENTORY, ITEMS } from '../../shared/depot.js'
import {
  executeSponsored,
  loadContext,
  localAccount,
  withDepotCap,
} from '../context.js'

const ctx = loadContext()
const [ore, parts] = ITEMS
const tx = new Transaction()
const depot = tx.object(ctx.depot)
await withDepotCap(ctx, tx, (cap) => {
  const out = interact(tx, ctx.world, depot, `bridge_out_${INVENTORY}`)
  verifyOwner(tx, ctx.world, depot, out, cap)
  chainItemToGame(tx, ctx.world, depot, out, cap, {
    key: parts.key,
    quantity: 15n,
  })
  completeRequest(tx, ctx.world, depot, out)

  const into = interact(tx, ctx.world, depot, `bridge_in_${INVENTORY}`)
  verifyOwner(tx, ctx.world, depot, into, cap)
  gameItemToChain(tx, ctx.world, depot, into, cap, {
    variant: deriveVariantId(ctx.world, ore.key),
    quantity: 20n,
  })
  completeRequest(tx, ctx.world, depot, into)
})
await executeSponsored(ctx, tx, ctx.owner, localAccount('SPONSOR'))
console.log('moved 15 parts out to the game and 20 ore in')
