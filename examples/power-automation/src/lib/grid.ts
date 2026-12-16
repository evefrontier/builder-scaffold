/**
 * Reading the station's grid and switching it, as its owner.
 */
import {
  assertFits,
  borrowAccess,
  completeRequest,
  interact,
  mvrName,
  type ProjectedSnapshot,
  parseProjectedSnapshot,
  projectedSnapshot,
  returnAccess,
  setDesiredState,
  setGenerator,
  setPowerGrid,
  type WorldConfig,
} from '@evefrontier/world-sdk'
import type { ClientWithCoreApi } from '@mysten/sui/client'
import { Transaction, type TransactionArgument } from '@mysten/sui/transactions'
import type { Context } from './context.js'

/**
 * The owner action this example adds to the station: the grid's own switch,
 * plus the overload check. Switching a module on through it aborts with
 * `EWouldOverload` instead of tripping the grid. Prefixed, so it can't clash
 * with the game's actions.
 */
export const AUTO_SWITCH = 'power_auto_switch'

/** The grid now, as the chain projects it at the current time. Nothing is sent. */
export async function readGrid(ctx: Context): Promise<ProjectedSnapshot> {
  const tx = new Transaction()
  tx.setSender(ctx.owner.toSuiAddress())
  projectedSnapshot(tx, ctx.world, tx.object(ctx.station))
  const res = await ctx.client.simulateTransaction({
    transaction: tx,
    include: { commandResults: true },
  })
  if (res.$kind === 'FailedTransaction') {
    throw new Error(
      `could not read the grid: ${res.FailedTransaction.status.error?.message ?? 'unknown'}`,
    )
  }
  const bcs = res.commandResults?.[0]?.returnValues[0]?.bcs
  if (!bcs) throw new Error('could not read the grid: no results')
  return parseProjectedSnapshot(bcs)
}

interface CapObjectRef {
  objectId: string
  version: string
  digest: string
}

/** The `AccessCap` for `entity` held by `owner` (a wallet or a character). */
async function findAccessCap(
  client: ClientWithCoreApi,
  world: WorldConfig,
  owner: string,
  entity: string,
): Promise<CapObjectRef> {
  // Types keep the core package's original ID, which differs after an upgrade.
  const core =
    world.packageOriginalIds?.core ??
    world.packageOverrides?.core ??
    mvrName(world.env, 'core')
  let cursor: string | null = null
  do {
    const page: Awaited<
      ReturnType<typeof client.core.listOwnedObjects<{ json: true }>>
    > = await client.core.listOwnedObjects({
      owner,
      type: `${core}::access_cap::AccessCap`,
      include: { json: true },
      cursor,
    })
    for (const object of page.objects) {
      if ((object.json as { entity?: string } | null)?.entity === entity) {
        return {
          objectId: object.objectId,
          version: object.version,
          digest: object.digest,
        }
      }
    }
    cursor = page.hasNextPage ? page.cursor : null
  } while (cursor)
  throw new Error(`no AccessCap for ${entity} owned by ${owner}`)
}

/**
 * Borrow the station's cap from the owner's character, run `body` with it,
 * and put it back, all in `tx`. The game keeps a structure's cap on its
 * owner's character, not in their wallet.
 */
export async function withStationCap(
  ctx: Context,
  tx: Transaction,
  body: (cap: TransactionArgument) => void,
): Promise<void> {
  const characterCap = await findAccessCap(
    ctx.client,
    ctx.world,
    ctx.owner.toSuiAddress(),
    ctx.character,
  )
  const stationCap = await findAccessCap(
    ctx.client,
    ctx.world,
    ctx.character,
    ctx.station,
  )
  const character = tx.object(ctx.character)
  const [cap, receipt] = borrowAccess(
    tx,
    ctx.world,
    character,
    tx.object(characterCap.objectId),
    stationCap,
  )
  body(cap)
  returnAccess(tx, ctx.world, character, cap, receipt)
}

/**
 * Switch a module on through `AUTO_SWITCH`. If the grid can't power it, this
 * aborts with `EWouldOverload` instead of tripping the grid.
 */
export function switchModuleOn(
  ctx: Context,
  tx: Transaction,
  cap: TransactionArgument,
  moduleId: bigint,
): void {
  const station = tx.object(ctx.station)
  const request = interact(tx, ctx.world, station, AUTO_SWITCH)
  setDesiredState(tx, ctx.world, station, request, cap, moduleId, true)
  assertFits(tx, ctx.world, station, request)
  completeRequest(tx, ctx.world, station, request)
}

/**
 * Switch a module off with the game's `set_desired_state` action. Switching
 * off can't overload the grid, so it skips the overload check. That matters
 * while shedding: until the last module is off, the load can still be too
 * high, and the check would refuse each step.
 */
export function switchModuleOff(
  ctx: Context,
  tx: Transaction,
  cap: TransactionArgument,
  moduleId: bigint,
): void {
  const station = tx.object(ctx.station)
  const request = interact(tx, ctx.world, station, 'set_desired_state')
  setDesiredState(tx, ctx.world, station, request, cap, moduleId, false)
  completeRequest(tx, ctx.world, station, request)
}

/** Switch the whole grid on, with the game's `set_power_grid` action. After a trip, this is the only way back. */
export function switchGridOn(
  ctx: Context,
  tx: Transaction,
  cap: TransactionArgument,
): void {
  const station = tx.object(ctx.station)
  const request = interact(tx, ctx.world, station, 'set_power_grid')
  setPowerGrid(tx, ctx.world, station, request, cap, true)
  completeRequest(tx, ctx.world, station, request)
}

/** Bring a generator online or offline, with the game's `set_generator` action. */
export function switchGenerator(
  ctx: Context,
  tx: Transaction,
  cap: TransactionArgument,
  generatorId: bigint,
  online: boolean,
): void {
  const station = tx.object(ctx.station)
  const request = interact(tx, ctx.world, station, 'set_generator')
  setGenerator(tx, ctx.world, station, request, cap, generatorId, online)
  completeRequest(tx, ctx.world, station, request)
}
