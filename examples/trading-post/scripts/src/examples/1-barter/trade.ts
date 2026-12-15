/**
 * Example 1, buyer: trade 10 ore from your ship for 2 kg of fuel from the
 * trading post.
 *
 * Then checks that the action enforces its rules: asking for 3 kg of fuel
 * instead of 2 aborts, and nothing changes.
 */
import { MASS_UNIT } from '@evefrontier/world-sdk'
import { loadContext } from '../../lib/context.js'
import { expectTradeAborts, tradeAndCheck } from '../../lib/steps.js'
import { BARTER } from '../rules.js'

const ctx = loadContext()
const rules = BARTER.rules({
  items: ctx.items,
  inventory: ctx.post.inventory,
  seller: ctx.seller.toSuiAddress(),
  state: ctx.state,
})

await tradeAndCheck(ctx, BARTER, rules)
await expectTradeAborts(
  ctx,
  BARTER,
  { ...rules, receive: { ...rules.receive, quantity: 3n * MASS_UNIT } },
  /EQuantityAboveMax/,
  'withdrawing 3 kg of fuel instead of 2 is refused',
)
