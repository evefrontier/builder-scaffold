/**
 * The power station the game stand-in builds: two generators, a fuel bay, and
 * four modules that draw power. On a real server the game builds this when the
 * player does; your script only needs the IDs.
 *
 * Power is in MW at POWER_SCALE (1 MW = 1_000_000_000).
 */
import { componentIdFromName, POWER_SCALE } from '@evefrontier/world-sdk'

export interface Module {
  /** The name your order uses. */
  key: string
  name: string
  /** The module's component ID on the station. */
  id: bigint
  /** MW the module needs, at POWER_SCALE. */
  powerReq: bigint
}

const mw = (n: bigint) => n * POWER_SCALE

export const MODULES: Module[] = [
  {
    key: 'life_support',
    name: 'Life support',
    id: componentIdFromName('life_support'),
    powerReq: mw(30n),
  },
  {
    key: 'refinery',
    name: 'Refinery',
    id: componentIdFromName('refinery'),
    powerReq: mw(40n),
  },
  {
    key: 'factory',
    name: 'Factory',
    id: componentIdFromName('factory'),
    powerReq: mw(20n),
  },
  {
    key: 'lights',
    name: 'Lights',
    id: componentIdFromName('lights'),
    powerReq: mw(10n),
  },
]

export const GENERATORS = [
  {
    key: 'a',
    name: 'Generator A',
    id: componentIdFromName('generator_a'),
    maxOutput: mw(50n),
  },
  {
    key: 'b',
    name: 'Generator B',
    id: componentIdFromName('generator_b'),
    maxOutput: mw(50n),
  },
]

export const FUEL_BAY = componentIdFromName('fuel')

/** The module with this key. Throws if the station has none. */
export function moduleByKey(key: string): Module {
  const module = MODULES.find((m) => m.key === key)
  if (!module) throw new Error(`the station has no module "${key}"`)
  return module
}

/** Show a power value at POWER_SCALE as MW. */
export function formatMw(value: bigint): string {
  const whole = value / POWER_SCALE
  const tenths = (value % POWER_SCALE) / (POWER_SCALE / 10n)
  return tenths === 0n ? `${whole} MW` : `${whole}.${tenths} MW`
}
