/**
 * Example 4, buyer: buy 2 kg of fuel for 20 EVE.
 *
 * Then checks that paying 19 EVE aborts.
 */

import { loadContext, requireTradePackage } from '../../lib/context.js'
import { expectTradeAborts, tradeAndCheck } from '../../lib/steps.js'
import { EVE } from '../../lib/world.js'
import { SHOP } from '../rules.js'

const ctx = loadContext()
requireTradePackage(ctx)
const rules = SHOP.rules({
  items: ctx.items,
  inventory: ctx.post.inventory,
  seller: ctx.seller.toSuiAddress(),
  state: ctx.state,
})

await tradeAndCheck(ctx, SHOP, rules)
await expectTradeAborts(
  ctx,
  SHOP,
  { ...rules, payment: 19n * EVE },
  /EWrongAmount/,
  'paying 19 EVE instead of 20 is refused',
)
