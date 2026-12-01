/**
 * Switch a generator off or on, to see what the automation does when the
 * station loses power:
 *
 *   pnpm generator b off
 *   pnpm generator b on
 *
 * With every module on, losing a generator leaves more load than power, so the
 * grid trips and every module stops. The owner signs.
 */
import { Transaction } from '@mysten/sui/transactions'
import { execute, loadContext } from './lib/context.js'
import { switchGenerator, withStationCap } from './lib/grid.js'
import { GENERATORS } from './station.js'

const [key, state] = process.argv.slice(2)
const generator = GENERATORS.find((g) => g.key === key)
if (!generator || (state !== 'on' && state !== 'off')) {
  console.error(
    `Usage: pnpm generator <${GENERATORS.map((g) => g.key).join('|')}> <on|off>`,
  )
  process.exit(1)
}

const ctx = loadContext()
const tx = new Transaction()
await withStationCap(ctx, tx, (cap) =>
  switchGenerator(ctx, tx, cap, generator.id, state === 'on'),
)
await execute(ctx, tx, ctx.owner)
console.log(`${generator.name} ${state}`)
