/**
 * Print the dashboard in the terminal: alerts, fuel, stock and recent events.
 * Reads only; nothing is sent.
 */
import { readDepot } from '../shared/read.js'
import { loadContext } from './context.js'
import { printDepot } from './print.js'

printDepot(await readDepot(loadContext().source))
