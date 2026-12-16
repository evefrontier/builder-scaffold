/**
 * Everything the scripts need on localnet: the world config, a client, the
 * test accounts' keys, the depot's IDs, and where to read events. This
 * example currently runs on localnet only.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  borrowAccess,
  deriveObjectId,
  loadWorldConfig,
  mvrName,
  returnAccess,
  type WorldConfig,
} from '@evefrontier/world-sdk'
import type { Signer } from '@mysten/sui/cryptography'
import { SuiGrpcClient } from '@mysten/sui/grpc'
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519'
import type { Transaction, TransactionArgument } from '@mysten/sui/transactions'
import { IN_GAME_IDS, TENANT } from '../shared/depot.js'
import type { DepotSource } from '../shared/read.js'

/** The examples folder, which holds the shared local network and vendor/. */
const EXAMPLES = fileURLToPath(new URL('../../../', import.meta.url))
/** What `pnpm localnet:start` copies out of the snapshot image. */
const LOCALNET = join(EXAMPLES, 'vendor/localnet')

export const RPC_URL = 'http://127.0.0.1:9000'
export const GRAPHQL_URL = 'http://127.0.0.1:9125/graphql'

export interface Context {
  world: WorldConfig
  client: SuiGrpcClient
  /** The depot's owner (PLAYER_A). */
  owner: Ed25519Keypair
  depot: string
  /** The owner's character's object ID. The depot's cap is kept on it. */
  character: string
  /** Where the dashboard reads from. */
  source: DepotSource
}

type LocalAccount = 'ADMIN' | 'SPONSOR' | 'PLAYER_A'

/** A localnet test account. These keys are public: never use them elsewhere. */
export function localAccount(name: LocalAccount): Ed25519Keypair {
  const file = JSON.parse(
    readFileSync(join(LOCALNET, 'accounts.json'), 'utf8'),
  ) as {
    accounts: Record<string, { privateKey: string }>
  }
  const key = file.accounts[name]?.privateKey
  if (!key) throw new Error(`accounts.json has no ${name}`)
  return Ed25519Keypair.fromSecretKey(key)
}

export function loadContext(): Context {
  const manifest = join(LOCALNET, 'world.json')
  if (!existsSync(manifest)) {
    throw new Error(
      `${manifest} not found. Start the local network first: pnpm localnet:start`,
    )
  }
  const world = loadWorldConfig(manifest)
  const { packages } = JSON.parse(readFileSync(manifest, 'utf8')) as {
    packages: Record<string, { originalId: string }>
  }
  // Resolve the @evefrontier MVR names to the localnet package IDs.
  const mvr: Record<string, string> = {}
  for (const [pkg, id] of Object.entries(world.packageOverrides ?? {}))
    mvr[mvrName(world.env, pkg)] = id
  const client = new SuiGrpcClient({
    network: 'localnet',
    baseUrl: RPC_URL,
    mvr: { overrides: { packages: mvr } },
  })
  const id = (inGameId: bigint) =>
    deriveObjectId(world, { id: inGameId, tenant: TENANT })
  const owner = localAccount('PLAYER_A')
  const depot = id(IN_GAME_IDS.depot)
  return {
    world,
    client,
    owner,
    depot,
    character: id(IN_GAME_IDS.ownerCharacter),
    source: {
      client,
      world,
      depot,
      reader: owner.toSuiAddress(),
      graphqlUrl: GRAPHQL_URL,
      eventPackages: {
        inventory: packages.inventory.originalId,
        power: packages.power.originalId,
      },
    },
  }
}

/** Sign and send `tx`, wait for it, and throw if it failed. */
export async function execute(
  ctx: Context,
  tx: Transaction,
  signer: Signer,
): Promise<void> {
  const result = await ctx.client.signAndExecuteTransaction({
    transaction: tx,
    signer,
  })
  if (result.$kind === 'FailedTransaction') {
    throw new Error(
      `transaction failed: ${result.FailedTransaction.status.error?.message ?? 'unknown'}`,
    )
  }
  await ctx.client.waitForTransaction({ digest: result.Transaction.digest })
}

/** Send `tx` from `sender` with `sponsor` paying gas, as the game does for game actions. */
export async function executeSponsored(
  ctx: Context,
  tx: Transaction,
  sender: Signer,
  sponsor: Signer,
): Promise<void> {
  tx.setSender(sender.toSuiAddress())
  tx.setGasOwner(sponsor.toSuiAddress())
  const bytes = await tx.build({ client: ctx.client })
  const signatures = await Promise.all(
    [sender, sponsor].map(
      async (s) => (await s.signTransaction(bytes)).signature,
    ),
  )
  const result = await ctx.client.executeTransaction({
    transaction: bytes,
    signatures,
  })
  if (result.$kind === 'FailedTransaction') {
    throw new Error(
      `transaction failed: ${result.FailedTransaction.status.error?.message ?? 'unknown'}`,
    )
  }
  await ctx.client.waitForTransaction({ digest: result.Transaction.digest })
}

/** The `AccessCap` for `entity` held by `owner` (a wallet or a character). */
async function findAccessCap(ctx: Context, owner: string, entity: string) {
  // Types keep the core package's original ID, which differs after an upgrade.
  const core =
    ctx.world.packageOriginalIds?.core ??
    ctx.world.packageOverrides?.core ??
    mvrName(ctx.world.env, 'core')
  let cursor: string | null = null
  do {
    const page: Awaited<
      ReturnType<typeof ctx.client.core.listOwnedObjects<{ json: true }>>
    > = await ctx.client.core.listOwnedObjects({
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

/** Borrow the depot's cap from the owner's character, run `body` with it, and put it back, all in `tx`. */
export async function withDepotCap(
  ctx: Context,
  tx: Transaction,
  body: (cap: TransactionArgument) => void,
): Promise<void> {
  const characterCap = await findAccessCap(
    ctx,
    ctx.owner.toSuiAddress(),
    ctx.character,
  )
  const depotCap = await findAccessCap(ctx, ctx.character, ctx.depot)
  const character = tx.object(ctx.character)
  const [cap, receipt] = borrowAccess(
    tx,
    ctx.world,
    character,
    tx.object(characterCap.objectId),
    depotCap,
  )
  body(cap)
  returnAccess(tx, ctx.world, character, cap, receipt)
}

/** Throw with `message` unless `condition` holds. */
export function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`check failed: ${message}`)
  console.log(`  ok: ${message}`)
}
