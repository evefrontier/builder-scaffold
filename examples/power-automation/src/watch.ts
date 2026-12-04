/**
 * Watch the station's grid and keep the owner's modules powered in their
 * chosen order. Every few seconds it reads the grid and, if anything should
 * change, switches modules off or on, and switches the grid back on after a
 * trip.
 *
 *   pnpm watch            keep watching (Ctrl+C to stop)
 *   pnpm watch --once     one pass, then stop
 *
 * The owner signs, and pays gas for each change.
 */

import { step } from './lib/automation.js'
import { loadContext } from './lib/context.js'

const ctx = loadContext()
const once = process.argv.includes('--once')
const intervalMs = 5_000

console.log(
  `Watching the station's grid${once ? ' once' : ` every ${intervalMs / 1000} s (Ctrl+C to stop)`}`,
)
const stamp = () => new Date().toISOString()
do {
  // A failed pass (a network error, or a transaction that aborts) is logged,
  // and the next pass tries again. With --once it fails the command.
  try {
    const done = await step(ctx)
    for (const line of done) console.log(`${stamp()}  ${line}`)
  } catch (error) {
    if (once) throw error
    console.error(`${stamp()}  pass failed: ${(error as Error).message}`)
  }
  if (!once) await new Promise((resolve) => setTimeout(resolve, intervalMs))
} while (!once)
