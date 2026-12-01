/**
 * Everything a script needs on localnet: the world config, a client, the test
 * accounts' keys, and the station's IDs.
 *
 * The station and its owner's character have fixed in-game IDs, so their
 * object IDs are derived, not stored. This example currently runs on localnet
 * only: Cycle 8's contracts are not yet publicly deployed.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  deriveObjectId,
  loadWorldConfig,
  mvrName,
  type WorldConfig,
} from '@evefrontier/world-sdk'
import type { Signer } from '@mysten/sui/cryptography'
import { SuiGrpcClient } from '@mysten/sui/grpc'
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519'
import type { Transaction } from '@mysten/sui/transactions'

/** The examples folder, which holds the shared local network and vendor/. */
const EXAMPLES = fileURLToPath(new URL('../../../', import.meta.url))
/** What `pnpm localnet:start` copies out of the snapshot image. */
const LOCALNET = join(EXAMPLES, 'vendor/localnet')

export const TENANT = 'local'
/** In-game IDs the game stand-in uses. They don't clash with the trading post's. */
export const IN_GAME_IDS = {
  /** The station owner's character, a second character for PLAYER_A. */
  ownerCharacter: 900000101n,
  /** The power station. */
  station: 888800101n,
}

export interface Context {
  world: WorldConfig
  client: SuiGrpcClient
  /** The station's owner (PLAYER_A). */
  owner: Ed25519Keypair
  /** The station's object ID. */
  station: string
  /** The owner's character's object ID. The station's cap is kept on it. */
  character: string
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
  // Resolve the @evefrontier MVR names to the localnet package IDs.
  const packages: Record<string, string> = {}
  for (const [pkg, id] of Object.entries(world.packageOverrides ?? {})) {
    packages[mvrName(world.env, pkg)] = id
  }
  const client = new SuiGrpcClient({
    network: 'localnet',
    baseUrl: 'http://127.0.0.1:9000',
    mvr: { overrides: { packages } },
  })
  const id = (inGameId: bigint) =>
    deriveObjectId(world, { id: inGameId, tenant: TENANT })
  return {
    world,
    client,
    owner: localAccount('PLAYER_A'),
    station: id(IN_GAME_IDS.station),
    character: id(IN_GAME_IDS.ownerCharacter),
  }
}

/** Sign and send `tx`, wait for it, and throw if it failed. */
export async function execute(
  ctx: Context,
  tx: Transaction,
  signer: Signer,
): Promise<string> {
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
  return result.Transaction.digest
}

/**
 * Send `tx` from `sender` with `sponsor` paying gas, as the game does for game
 * actions such as fuelling.
 */
export async function executeSponsored(
  ctx: Context,
  tx: Transaction,
  sender: Signer,
  sponsor: Signer,
): Promise<string> {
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
  return result.Transaction.digest
}

/**
 * Simulate `tx` from `sender` and return the abort message, or `undefined` if
 * it would succeed. Nothing is sent.
 */
export async function simulateFailure(
  ctx: Context,
  tx: Transaction,
  sender: string,
): Promise<string | undefined> {
  tx.setSender(sender)
  const res = await ctx.client.simulateTransaction({ transaction: tx })
  if (res.$kind === 'FailedTransaction')
    return res.FailedTransaction.status.error?.message ?? 'unknown error'
  return undefined
}

/** Throw with `message` unless `condition` holds. */
export function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`check failed: ${message}`)
  console.log(`  ok: ${message}`)
}
