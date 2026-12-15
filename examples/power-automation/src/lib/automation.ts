/**
 * One pass of the automation: read the grid, decide which modules should be
 * on in the owner's order, and switch the ones that differ.
 */
import type { ProjectedSnapshot } from '@evefrontier/world-sdk'
import { Transaction } from '@mysten/sui/transactions'
import { ORDER } from '../order.js'
import { type Plan, plan } from '../plan.js'
import { formatMw, MODULES, moduleByKey } from '../station.js'
import { type Context, execute } from './context.js'
import {
  readGrid,
  switchGridOn,
  switchModuleOff,
  switchModuleOn,
  withStationCap,
} from './grid.js'

/**
 * The power the station can count on. While the grid is on, that is its
 * capacity now. While it is off, for example after a trip, it is the rated
 * output of the generators that are online and have fuel.
 */
export function availablePower(grid: ProjectedSnapshot): bigint {
  if (grid.on) return grid.capacityMw
  return grid.generators
    .filter((g) => g.online && g.status !== 'noFuel')
    .reduce((sum, g) => sum + g.maxOutputMw, 0n)
}

function planFor(grid: ProjectedSnapshot): Plan {
  return plan(availablePower(grid), MODULES, ORDER)
}

function desiredOn(grid: ProjectedSnapshot, key: string): boolean {
  const module = moduleByKey(key)
  return (
    grid.modules.find((m) => m.moduleId === module.id)?.desiredOnline ?? false
  )
}

function moduleId(key: string): bigint {
  return moduleByKey(key).id
}

/** Run one pass. Returns what it did, as lines to print. */
export async function step(ctx: Context): Promise<string[]> {
  const done: string[] = []
  let grid = await readGrid(ctx)
  const wanted = planFor(grid)

  // 1. Switch off whatever doesn't fit, in one transaction. If the grid has
  //    tripped, switch it back on in the same transaction, once the load fits.
  //    With no generator able to run, switching the grid on would abort, so
  //    leave it off until one has fuel.
  const toShed = wanted.off.filter((key) => desiredOn(grid, key))
  const restoreGrid = !grid.on && availablePower(grid) > 0n
  if (!grid.on && !restoreGrid) {
    done.push('the grid is off and no generator has fuel; waiting')
  }
  if (toShed.length > 0 || restoreGrid) {
    const tx = new Transaction()
    await withStationCap(ctx, tx, (cap) => {
      for (const key of toShed) switchModuleOff(ctx, tx, cap, moduleId(key))
      if (restoreGrid) switchGridOn(ctx, tx, cap)
    })
    await execute(ctx, tx, ctx.owner)
    if (toShed.length > 0)
      done.push(
        `switched off ${toShed.join(', ')} to fit ${formatMw(availablePower(grid))}`,
      )
    if (restoreGrid) done.push('switched the grid back on')
    grid = await readGrid(ctx)
  }

  // 2. Switch on, one at a time and in order, whatever fits now. Each switch
  //    goes through power_auto_switch, so one that wouldn't fit aborts on its
  //    own instead of tripping the grid.
  for (const key of wanted.on) {
    if (desiredOn(grid, key)) continue
    const tx = new Transaction()
    await withStationCap(ctx, tx, (cap) =>
      switchModuleOn(ctx, tx, cap, moduleId(key)),
    )
    try {
      await execute(ctx, tx, ctx.owner)
      done.push(`switched on ${key}`)
    } catch (error) {
      done.push(`could not switch on ${key}: ${(error as Error).message}`)
      break
    }
    grid = await readGrid(ctx)
  }
  return done
}
