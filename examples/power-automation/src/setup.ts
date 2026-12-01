/**
 * The owner adds one action to their station, once: `power_auto_switch`.
 *
 * It is built only from the power package's own requirements: the grid's
 * switch, then the overload check. Switching a module on through it aborts
 * with `EWouldOverload` if the grid can't power it, instead of tripping the
 * whole grid. No Move code of your own is needed.
 *
 * The owner signs and pays gas.
 */
import {
  disableAction,
  enableAction,
  fitsRequirement,
  mvrName,
  operateGridRequirement,
} from '@evefrontier/world-sdk'
import { bcs } from '@mysten/sui/bcs'
import { Transaction } from '@mysten/sui/transactions'
import { execute, loadContext } from './lib/context.js'
import { AUTO_SWITCH, withStationCap } from './lib/grid.js'

const ctx = loadContext()
const tx = new Transaction()
const station = tx.object(ctx.station)
const exists = await hasOwnerAction(AUTO_SWITCH)
await withStationCap(ctx, tx, (cap) => {
  // Enabling an action that exists aborts, so replace it.
  if (exists) disableAction(tx, ctx.world, station, AUTO_SWITCH, cap)
  enableAction(
    tx,
    ctx.world,
    station,
    AUTO_SWITCH,
    [operateGridRequirement(tx, ctx.world), fitsRequirement(tx, ctx.world)],
    cap,
  )
})
await execute(ctx, tx, ctx.owner)
console.log(`Enabled ${AUTO_SWITCH} on the station`)

/** Whether the station already has an owner action called `name`. Nothing is sent. */
async function hasOwnerAction(name: string): Promise<boolean> {
  const read = new Transaction()
  read.setSender(ctx.owner.toSuiAddress())
  read.moveCall({
    target: `${mvrName(ctx.world.env, 'core')}::entity::has_owner_action`,
    arguments: [read.object(ctx.station), read.pure.string(name)],
  })
  const res = await ctx.client.simulateTransaction({
    transaction: read,
    include: { commandResults: true },
  })
  if (res.$kind === 'FailedTransaction')
    throw new Error("could not read the station's actions")
  const result = res.commandResults?.[0]?.returnValues[0]?.bcs
  if (!result) throw new Error("could not read the station's actions")
  return bcs.bool().parse(result)
}
