/**
 * Print the station's grid: generators, modules in the owner's order, and how
 * long the fuel lasts. Reads only; nothing is sent.
 */
import { loadContext } from './lib/context.js'
import { readGrid } from './lib/grid.js'
import { printGrid } from './lib/print.js'

printGrid(await readGrid(loadContext()))
