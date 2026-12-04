/**
 * Run every step in order on localnet and check what the dashboard reports:
 *
 *  1. The game builds the depot with about an hour of fuel: a low-fuel alert.
 *  2. Parts go out to the game: a low-stock alert for parts, and the item
 *     events show up.
 *  3. The owner adds fuel: the low-fuel alert clears.
 *
 * Run it on a fresh local network (pnpm localnet:stop, then localnet:start).
 */
import { execSync } from 'node:child_process'
import { alerts } from '../shared/alerts.js'
import { FUEL_WARNING_HOURS } from '../shared/depot.js'
import { type Depot, readDepot, toReading } from '../shared/read.js'
import { check, loadContext } from './context.js'
import { printDepot } from './print.js'

function pnpm(...args: string[]): void {
  console.log(`\n=== pnpm ${args.join(' ')} ===`)
  // One command string, run through the shell: on Windows pnpm is a .cmd
  // script, which only a shell can run. The arguments are fixed words, so
  // there is nothing to quote.
  execSync(`pnpm run --silent ${args.join(' ')}`, { stdio: 'inherit' })
}

const ctx = loadContext()
const messages = (depot: Depot) =>
  alerts(
    toReading(depot),
    { fuelWarningHours: FUEL_WARNING_HOURS },
    Date.now(),
  ).map((a) => a.message)
const stockOf = (depot: Depot, name: string) => {
  const line = depot.stock.find((s) => s.name === name)
  if (!line) throw new Error(`the depot has no ${name}`)
  return line.quantity
}

pnpm('game:setup')
let depot = await readDepot(ctx.source)
printDepot(depot)
check(depot.grid.on, 'the depot has power')
check(
  stockOf(depot, 'Ore') === 100n && stockOf(depot, 'Parts') === 30n,
  'the stock reads 100 ore and 30 parts',
)
check(
  messages(depot).some((m) => m.startsWith('Fuel runs out in')),
  'with an hour of fuel, the fuel alert is raised',
)
check(!messages(depot).some((m) => m.includes('is low')), 'no stock is low yet')

pnpm('game:activity')
// Events come from GraphQL's indexer, which can lag a moment behind the
// chain, so wait for the new ones.
const expected = ['ItemMinted', 'ItemBurned', 'FuelAdded']
const hasEvents = (d: Depot) =>
  expected.every((n) => d.events.some((e) => e.name === n))
depot = await readDepot(ctx.source)
for (let tries = 0; !hasEvents(depot) && tries < 15; tries++) {
  await new Promise((resolve) => setTimeout(resolve, 1_000))
  depot = await readDepot(ctx.source)
}
printDepot(depot)
check(
  stockOf(depot, 'Parts') === 15n && stockOf(depot, 'Ore') === 120n,
  'the stock reads 120 ore and 15 parts',
)
check(
  messages(depot).includes('Parts is low: 15 left, minimum 20'),
  'parts below their minimum raise an alert',
)
check(hasEvents(depot), 'the events include items in, items out, and fuel')

pnpm('game:refuel')
depot = await readDepot(ctx.source)
printDepot(depot)
check(
  !messages(depot).some((m) => m.startsWith('Fuel')),
  'after refuelling, the fuel alert clears',
)

console.log('\nAll steps passed.')
