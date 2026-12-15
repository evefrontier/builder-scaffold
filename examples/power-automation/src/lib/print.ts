/** Print the station's grid: generators, modules in the owner's order, and how long the fuel lasts. */
import type { ProjectedSnapshot } from '@evefrontier/world-sdk'
import { ORDER } from '../order.js'
import { formatMw, GENERATORS, moduleByKey } from '../station.js'

export function printGrid(grid: ProjectedSnapshot): void {
  console.log(
    `Grid ${grid.on ? 'on' : 'OFF'}: ${formatMw(grid.usedMw)} used of ${formatMw(grid.capacityMw)}`,
  )
  for (const g of GENERATORS) {
    const s = grid.generators.find((x) => x.generatorId === g.id)
    if (!s) continue
    console.log(
      `  ${g.name.padEnd(14)} ${(s.online ? 'online' : 'offline').padEnd(8)} ${formatMw(s.outputMw)} of ${formatMw(s.maxOutputMw)}`,
    )
  }
  console.log("Modules, in the owner's order:")
  for (const key of ORDER) {
    const m = moduleByKey(key)
    const s = grid.modules.find((x) => x.moduleId === m.id)
    if (!s) continue
    const state = s.desiredOnline ? 'on' : 'off'
    console.log(
      `  ${m.name.padEnd(14)} ${state.padEnd(4)} ${s.status.padEnd(8)} draws ${formatMw(s.drawMw)} of ${formatMw(m.powerReq)}`,
    )
  }
  for (const pool of grid.pools) {
    const hours =
      pool.runOutMs === null
        ? undefined
        : Number(pool.runOutMs - BigInt(Date.now())) / 3_600_000
    console.log(
      `Fuel type ${pool.poolFuelType}: ${hours === undefined ? 'not burning' : `runs out in about ${hours.toFixed(1)} hours`}`,
    )
  }
}
