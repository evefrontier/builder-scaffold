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

/** How many of the depot's events to show per module. */
const EVENTS_PER_MODULE = 20
/** Pages of 50 to look back through per module before giving up. */
const MAX_PAGES = 10

interface EventPage {
  pageInfo: { hasPreviousPage: boolean; startCursor: string | null }
  nodes: {
    timestamp: string
    contents: { type: { repr: string }; json: Record<string, unknown> }
  }[]
}

/** One page of a module's events, newest last, ending before `before`. */
async function eventPage(
  source: DepotSource,
  type: string,
  before: string | null,
): Promise<EventPage> {
  const response = await fetch(source.graphqlUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      query: `query ($type: String!, $before: String) {
        events(last: 50, before: $before, filter: { type: $type }) {
          pageInfo { hasPreviousPage startCursor }
          nodes { timestamp contents { type { repr } json } }
        }
      }`,
      variables: { type, before },
    }),
  })
  if (!response.ok) {
    throw new Error(`GraphQL: ${response.status} ${response.statusText}`)
  }
  const body = (await response.json()) as {
    data?: { events: EventPage }
    errors?: { message: string }[]
  }
  if (!body.data)
    throw new Error(`GraphQL: ${body.errors?.[0]?.message ?? 'no data'}`)
  return body.data.events
}

/**
 * The depot's recent item, fuel and grid events, newest first.
 *
 * GraphQL can filter events by type but not by structure, and every example on
 * the local network emits the same events. So this pages back through each
 * module's events, keeping the depot's, until it has enough or runs out.
 */
async function readEvents(source: DepotSource): Promise<DepotEvent[]> {
  const { inventory, power } = source.eventPackages
  const modules = [
    `${inventory}::item`,
    `${power}::grid_fuel`,
    `${power}::power_grid`,
  ]
  const events: DepotEvent[] = []
  for (const type of modules) {
    let found = 0
    let before: string | null = null
    for (
      let pages = 0;
      pages < MAX_PAGES && found < EVENTS_PER_MODULE;
      pages++
    ) {
      const page = await eventPage(source, type, before)
      for (const node of page.nodes) {
        // Events of every structure arrive; keep the depot's.
        if (node.contents.json.entity_id !== source.depot) continue
        found++
        events.push({
          timestamp: node.timestamp,
          name:
            node.contents.type.repr.split('::').at(-1) ??
            node.contents.type.repr,
          fields: node.contents.json,
        })
      }
      if (!page.pageInfo.hasPreviousPage) break
      before = page.pageInfo.startCursor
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
