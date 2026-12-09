import { mvrName, type WorldConfig } from '@evefrontier/world-sdk'
import { SuiGrpcClient } from '@mysten/sui/grpc'
import type { DepotSource } from '../shared/read'

/** Built by vite.config.ts from the same files the scripts read. */
export interface PageConfig {
  rpcUrl: string
  graphqlUrl: string
  world: WorldConfig
  depot: string
  reader: string
  eventPackages: { inventory: string; power: string }
}

declare const __PAGE_CONFIG__: PageConfig
const config = __PAGE_CONFIG__

// Resolve the @evefrontier MVR names the world SDK uses to the localnet package IDs.
const packages: Record<string, string> = {}
for (const [pkg, id] of Object.entries(config.world.packageOverrides ?? {}))
  packages[mvrName(config.world.env, pkg)] = id

export const source: DepotSource = {
  client: new SuiGrpcClient({
    network: 'localnet',
    baseUrl: config.rpcUrl,
    mvr: { overrides: { packages } },
  }),
  world: config.world,
  depot: config.depot,
  reader: config.reader,
  graphqlUrl: config.graphqlUrl,
  eventPackages: config.eventPackages,
}
