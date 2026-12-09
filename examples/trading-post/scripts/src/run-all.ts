/**
 * Run every step in order on a fresh localnet and stop at the first failure.
 * Useful to check the scaffold still works after changing world-contracts.
 */
import { execSync } from 'node:child_process'

const steps = [
  'game:setup',
  'publish:trade',
  '1:setup',
  '1:trade',
  '2:setup',
  '2:trade',
  '3:setup',
  '3:trade',
  '4:setup',
  '4:trade',
]

for (const step of steps) {
  console.log(`\n=== pnpm ${step} ===`)
  // One command string, run through the shell: on Windows pnpm is a .cmd
  // script, which only a shell can run. The step names are fixed, so there is
  // nothing to quote.
  execSync(`pnpm run --silent ${step}`, { stdio: 'inherit' })
}
console.log('\nAll steps passed.')
