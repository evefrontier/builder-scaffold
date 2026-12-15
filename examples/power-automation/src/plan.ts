/**
 * Decide which modules should be on, in the owner's order. Pure: no chain
 * access, so it is unit-tested in plan.test.ts.
 */

export interface PlanModule {
  key: string
  /** MW the module needs, at POWER_SCALE. */
  powerReq: bigint
}

export interface Plan {
  /** Modules to keep on, in the owner's order. */
  on: string[]
  /** Modules to switch off, in the owner's order. */
  off: string[]
  /** MW the modules that stay on need, at POWER_SCALE. */
  load: bigint
}

/**
 * Walk the owner's order and keep each module on if it still fits in the
 * capacity left. A module that doesn't fit is switched off, and the walk goes
 * on, so a smaller module further down the order can still get power.
 */
export function plan(
  capacity: bigint,
  modules: PlanModule[],
  order: string[],
): Plan {
  const byKey = new Map(modules.map((m) => [m.key, m]))
  for (const key of order) {
    if (!byKey.has(key))
      throw new Error(
        `the order names "${key}", which is not a module on the station`,
      )
  }
  for (const m of modules) {
    if (!order.includes(m.key))
      throw new Error(`the order doesn't list "${m.key}"`)
  }

  const result: Plan = { on: [], off: [], load: 0n }
  for (const key of order) {
    const module = byKey.get(key)
    if (!module) continue // checked above: every key is a module
    if (result.load + module.powerReq <= capacity) {
      result.on.push(key)
      result.load += module.powerReq
    } else {
      result.off.push(key)
    }
  }
  return result
}
