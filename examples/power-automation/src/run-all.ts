/**
 * Run every step in order on localnet and check each result:
 *
 *  1. The game builds the station, at full load (100 MW of 100 MW).
 *  2. The owner adds power_auto_switch (pnpm owner:setup).
 *  3. Generator B goes off: the load no longer fits, so the grid trips.
 *  4. One automation pass sheds modules in the owner's order and switches the
 *     grid back on: life support and the factory stay on.
 *  5. Switching the refinery on through power_auto_switch is refused, and the
 *     grid stays on.
 *  6. Generator B comes back: the next pass switches everything on again.
 *
 * Run it on a fresh local network (pnpm localnet:stop, then localnet:start).
 */
import { execSync } from 'node:child_process'
import { Transaction } from '@mysten/sui/transactions'
import { step } from './lib/automation.js'
import { check, loadContext, simulateFailure } from './lib/context.js'
import { readGrid, switchModuleOn, withStationCap } from './lib/grid.js'
import { printGrid } from './lib/print.js'
import { MODULES, moduleByKey } from './station.js'

function pnpm(...args: string[]): void {
  console.log(`\n=== pnpm ${args.join(' ')} ===`)
  // One command string, run through the shell: on Windows pnpm is a .cmd
  // script, which only a shell can run. The arguments are fixed words, so
  // there is nothing to quote.
  execSync(`pnpm run --silent ${args.join(' ')}`, { stdio: 'inherit' })
}

const ctx = loadContext()
const on = async (key: string) => {
  const id = moduleByKey(key).id
  const status = (await readGrid(ctx)).modules.find((m) => m.moduleId === id)
  return status?.status === 'online'
}

pnpm('game:setup')
pnpm('owner:setup')

let grid = await readGrid(ctx)
printGrid(grid)
check(
  grid.on && grid.usedMw === grid.capacityMw,
  'the station runs at full load',
)

pnpm('generator', 'b', 'off')
grid = await readGrid(ctx)
printGrid(grid)
check(
  !grid.on && grid.usedMw === 0n,
  'losing generator B trips the grid: nothing has power',
)

console.log('\n=== one automation pass ===')
for (const line of await step(ctx)) console.log(`  ${line}`)
grid = await readGrid(ctx)
printGrid(grid)
check(grid.on, 'the grid is back on')
check(await on('life_support'), 'life support has power')
check(
  !(await on('refinery')),
  'the refinery is off: 40 MW does not fit in the 20 MW left',
)
check(await on('factory'), 'the factory has power')
check(!(await on('lights')), 'the lights are off')

const tx = new Transaction()
await withStationCap(ctx, tx, (cap) =>
  switchModuleOn(ctx, tx, cap, moduleByKey('refinery').id),
)
const refused = await simulateFailure(ctx, tx, ctx.owner.toSuiAddress())
check(
  refused?.includes('EWouldOverload') ?? false,
  `switching the refinery on is refused (${refused})`,
)

pnpm('generator', 'b', 'on')
console.log('\n=== one automation pass ===')
for (const line of await step(ctx)) console.log(`  ${line}`)
grid = await readGrid(ctx)
printGrid(grid)
check(
  grid.on &&
    MODULES.length === grid.modules.filter((m) => m.status === 'online').length,
  'with generator B back, every module has power',
)

console.log('\nAll steps passed.')
