/**
 * Read everything the dashboard shows. Works in Node and in the browser: the
 * grid and stock come from one simulated transaction over gRPC, and the events
 * from GraphQL. Nothing is sent.
 */
import {
  balanceOf,
  type ProjectedSnapshot,
  parseProjectedSnapshot,
  projectedSnapshot,
  type WorldConfig,
} from '@evefrontier/world-sdk'
import { bcs } from '@mysten/sui/bcs'
import type { SuiGrpcClient } from '@mysten/sui/grpc'
import { Transaction } from '@mysten/sui/transactions'
import type { DepotReading } from './alerts.js'
import { INVENTORY, ITEMS } from './depot.js'

export interface DepotSource {
  client: SuiGrpcClient
  world: WorldConfig
  /** The depot's object ID. */
  depot: string
  /** Any address: reads are simulated, so it signs nothing. */
  reader: string
  graphqlUrl: string
  /**
   * The original IDs of the world packages whose events to read. Event types
   * use the ID a package was first published at, which stays the same across
   * upgrades.
   */
  eventPackages: { inventory: string; power: string }
}

export interface DepotEvent {
  timestamp: string
  /** The event's name, such as `ItemMinted`. */
  name: string
  fields: Record<string, unknown>
}

export interface Depot {
  grid: ProjectedSnapshot
  stock: { name: string; quantity: bigint; minimum: bigint }[]
  events: DepotEvent[]
}

export async function readDepot(source: DepotSource): Promise<Depot> {
  const tx = new Transaction()
  tx.setSender(source.reader)
  const depot = tx.object(source.depot)
  projectedSnapshot(tx, source.world, depot)
  // balanceOf adds a command that builds the variant key before the read, so
  // note which command each read is.
  const balanceCommands = ITEMS.map(
    (item) =>
      balanceOf(tx, source.world, depot, {
        componentId: INVENTORY,
        key: item.key,
      }).Result,
  )
  const res = await source.client.simulateTransaction({
    transaction: tx,
    include: { commandResults: true },
  })
  if (res.$kind === 'FailedTransaction') {
    throw new Error(
      `could not read the depot: ${res.FailedTransaction.status.error?.message ?? 'unknown'}`,
    )
  }
  const results = res.commandResults
  if (!results) throw new Error('could not read the depot: no results')
  const grid = parseProjectedSnapshot(results[0].returnValues[0].bcs)
  const stock = ITEMS.map((item, i) => ({
    name: item.name,
    quantity: BigInt(
      bcs.u64().parse(results[balanceCommands[i]].returnValues[0].bcs),
    ),
    minimum: item.minimum,
  }))
  return { grid, stock, events: await readEvents(source) }
}

/** The depot's recent item, fuel and grid events, newest first. */
async function readEvents(source: DepotSource): Promise<DepotEvent[]> {
  const { inventory, power } = source.eventPackages
  const modules = [
    `${inventory}::item`,
    `${power}::grid_fuel`,
    `${power}::power_grid`,
  ]
  const events: DepotEvent[] = []
  for (const type of modules) {
    const response = await fetch(source.graphqlUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        query: `query ($type: String!) {
          events(last: 50, filter: { type: $type }) {
            nodes { timestamp contents { type { repr } json } }
          }
        }`,
        variables: { type },
      }),
    })
    const body = (await response.json()) as {
      data?: {
        events: {
          nodes: {
            timestamp: string
            contents: { type: { repr: string }; json: Record<string, unknown> }
          }[]
        }
      }
      errors?: { message: string }[]
    }
    if (!body.data)
      throw new Error(`GraphQL: ${body.errors?.[0]?.message ?? 'no data'}`)
    for (const node of body.data.events.nodes) {
      // Events of every structure arrive; keep the depot's.
      if (node.contents.json.entity_id !== source.depot) continue
      events.push({
        timestamp: node.timestamp,
        name:
          node.contents.type.repr.split('::').at(-1) ?? node.contents.type.repr,
        fields: node.contents.json,
      })
    }
  }
  return events.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
}

/** What the alerts need, from a depot reading. */
export function toReading(depot: Depot): DepotReading {
  const pool = depot.grid.pools[0]
  return {
    gridOn: depot.grid.on,
    fuelRunsOutAt: pool?.runOutMs ?? null,
    stock: depot.stock,
  }
}
