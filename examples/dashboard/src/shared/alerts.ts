/**
 * Decide which alerts to raise from what the depot reports. Pure: no chain
 * access, so it is unit-tested in ../alerts.test.ts, and the scripts and the
 * web page share it.
 */

export interface DepotReading {
  /** Whether the grid is on. Off after a trip, or when nothing is switched on. */
  gridOn: boolean
  /** When the fuel runs out, in Unix milliseconds, or null if it isn't burning. */
  fuelRunsOutAt: bigint | null
  stock: StockLevel[]
}

/** How an item is counted: by units (items) or by mass (1e-9 kg base units). */
export type Counted = 'units' | 'mass'

export interface StockLevel {
  name: string
  counted: Counted
  /** In the item's base units. */
  quantity: bigint
  minimum: bigint
}

/** 1 kg in base units, the same as the world SDK's MASS_UNIT. */
const KG = 1_000_000_000n

/** A quantity in base units, for people: "30" for units, "12.5 kg" for mass. */
export function formatQuantity(counted: Counted, quantity: bigint): string {
  if (counted === 'units') return String(quantity)
  const fraction = (quantity % KG)
    .toString()
    .padStart(9, '0')
    .replace(/0+$/, '')
  return `${quantity / KG}${fraction ? `.${fraction}` : ''} kg`
}

export interface Alert {
  level: 'warning' | 'critical'
  message: string
}

export interface AlertSettings {
  /** Warn when the fuel runs out within this many hours. */
  fuelWarningHours: number
}

export function alerts(
  reading: DepotReading,
  settings: AlertSettings,
  nowMs: number,
): Alert[] {
  const result: Alert[] = []
  if (!reading.gridOn) {
    result.push({
      level: 'critical',
      message: 'The grid is off: nothing in the depot has power',
    })
  }
  if (reading.fuelRunsOutAt !== null) {
    const hoursLeft = (Number(reading.fuelRunsOutAt) - nowMs) / 3_600_000
    if (hoursLeft <= 0) {
      result.push({ level: 'critical', message: 'The fuel has run out' })
    } else if (hoursLeft < settings.fuelWarningHours) {
      result.push({
        level: 'warning',
        message: `Fuel runs out in ${formatHours(hoursLeft)}`,
      })
    }
  }
  for (const item of reading.stock) {
    if (item.quantity < item.minimum) {
      result.push({
        level: 'warning',
        message: `${item.name} is low: ${formatQuantity(item.counted, item.quantity)} left, minimum ${formatQuantity(item.counted, item.minimum)}`,
      })
    }
  }
  return result
}

function formatHours(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} minutes`
  return `${hours.toFixed(1)} hours`
}
