/**
 * The depot the game stand-in builds, and the alert settings. Shared by the
 * scripts and the web page.
 */
import {
  componentIdFromName,
  type VariantKeyInput,
} from '@evefrontier/world-sdk'

export const TENANT = 'local'

/** In-game IDs the game stand-in uses. They don't clash with the other examples'. */
export const IN_GAME_IDS = {
  /** The depot owner's character, a third character for PLAYER_A. */
  ownerCharacter: 900000102n,
  /** The depot: a storage structure with its own power. */
  depot: 888800102n,
}

/** The depot's inventory component ID. */
export const INVENTORY = 1n
export const GENERATOR = componentIdFromName('generator')
export const FUEL_BAY = componentIdFromName('fuel')

export interface StockItem {
  name: string
  key: VariantKeyInput
  /** Warn when the depot holds fewer than this many. */
  minimum: bigint
}

/** The items the dashboard tracks, each counted by units. */
export const ITEMS: StockItem[] = [
  {
    name: 'Ore',
    key: { tenant: TENANT, typeId: 100011n, variantId: 0n },
    minimum: 50n,
  },
  {
    name: 'Parts',
    key: { tenant: TENANT, typeId: 100012n, variantId: 0n },
    minimum: 20n,
  },
]

/** The depot's fuel. The other examples register variants 1 and 2 of this type. */
export const FUEL: VariantKeyInput = {
  tenant: TENANT,
  typeId: 7n,
  variantId: 3n,
}

/** Warn when the fuel runs out within this many hours. */
export const FUEL_WARNING_HOURS = 2
