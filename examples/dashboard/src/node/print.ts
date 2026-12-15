/** Print the dashboard in the terminal: alerts, fuel, stock and recent events. */
import { POWER_SCALE } from '@evefrontier/world-sdk'
import { alerts, formatQuantity } from '../shared/alerts.js'
import { FUEL_WARNING_HOURS } from '../shared/depot.js'
import { type Depot, toReading } from '../shared/read.js'

export function printDepot(depot: Depot): void {
  const raised = alerts(
    toReading(depot),
    { fuelWarningHours: FUEL_WARNING_HOURS },
    Date.now(),
  )
  console.log(raised.length === 0 ? 'Alerts: none' : 'Alerts:')
  for (const a of raised)
    console.log(`  ${a.level.toUpperCase().padEnd(8)} ${a.message}`)

  const { grid } = depot
  console.log(
    `Grid ${grid.on ? 'on' : 'OFF'}: ${grid.usedMw / POWER_SCALE} MW used of ${grid.capacityMw / POWER_SCALE} MW`,
  )
  for (const pool of grid.pools) {
    const kg = Number(pool.quantity) / Number(POWER_SCALE)
    const left =
      pool.runOutMs === null
        ? 'not burning'
        : `runs out ${new Date(Number(pool.runOutMs)).toLocaleString()}`
    console.log(`Fuel: ${kg.toFixed(2)} kg, ${left}`)
  }
  console.log('Stock:')
  for (const s of depot.stock)
    console.log(
      `  ${s.name.padEnd(8)} ${formatQuantity(s.counted, s.quantity).padStart(7)}   minimum ${formatQuantity(s.counted, s.minimum)}`,
    )
  console.log('Recent events:')
  for (const e of depot.events.slice(0, 8))
    console.log(`  ${e.timestamp}  ${e.name}`)
}
