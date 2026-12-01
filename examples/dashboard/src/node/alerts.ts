/**
 * Print the depot's alerts, and exit with status 1 if there are any, so a
 * scheduled job or a bot can act on them:
 *
 *   pnpm alerts
 *
 * Reads only; nothing is sent.
 */
import { alerts } from '../shared/alerts.js'
import { FUEL_WARNING_HOURS } from '../shared/depot.js'
import { readDepot, toReading } from '../shared/read.js'
import { loadContext } from './context.js'

const depot = await readDepot(loadContext().source)
const raised = alerts(
  toReading(depot),
  { fuelWarningHours: FUEL_WARNING_HOURS },
  Date.now(),
)
for (const a of raised) console.log(`${a.level.toUpperCase()}: ${a.message}`)
if (raised.length === 0) console.log('No alerts')
process.exitCode = raised.length === 0 ? 0 : 1
