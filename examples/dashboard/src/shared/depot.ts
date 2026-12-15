/**
 * The depot the game stand-in builds, and the alert settings. Shared by the
 * scripts and the web page.
 */
import {
  componentIdFromName,
  MASS_UNIT,
  type VariantKeyInput,
} from '@evefrontier/world-sdk'
import type { Counted } from './alerts.js'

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
  /** Units (a number of items) or mass (base units of 1e-9 kg). */
  counted: Counted
  /** Warn when the depot holds less than this, in the item's base units. */
  minimum: bigint
}

/** The items the dashboard tracks: ore counted by units, water by mass. */
export const ITEMS: StockItem[] = [
  {
    name: 'Ore',
    key: { tenant: TENANT, typeId: 100011n, variantId: 0n },
    counted: 'units',
    minimum: 50n,
  },
  {
    name: 'Water',
    key: { tenant: TENANT, typeId: 100012n, variantId: 0n },
    counted: 'mass',
    minimum: 20n * MASS_UNIT,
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
