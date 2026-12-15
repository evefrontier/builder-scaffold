import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alerts, type DepotReading } from './shared/alerts.js'

const now = 1_000_000_000_000
const hour = 3_600_000
const settings = { fuelWarningHours: 2 }
const healthy: DepotReading = {
  gridOn: true,
  fuelRunsOutAt: BigInt(now + 10 * hour),
  stock: [{ name: 'Ore', counted: 'units', quantity: 60n, minimum: 50n }],
}

test('a healthy depot raises nothing', () => {
  assert.deepEqual(alerts(healthy, settings, now), [])
})

test('warns when the fuel runs out within the warning time', () => {
  const reading = { ...healthy, fuelRunsOutAt: BigInt(now + hour / 2) }
  assert.deepEqual(alerts(reading, settings, now), [
    { level: 'warning', message: 'Fuel runs out in 30 minutes' },
  ])
})

test('fuel that has run out is critical', () => {
  const reading = { ...healthy, fuelRunsOutAt: BigInt(now - 1) }
  assert.equal(alerts(reading, settings, now)[0].level, 'critical')
})

test('fuel that is not burning raises nothing', () => {
  assert.deepEqual(
    alerts({ ...healthy, fuelRunsOutAt: null }, settings, now),
    [],
  )
})

test('a grid that is off is critical', () => {
  assert.equal(
    alerts({ ...healthy, gridOn: false }, settings, now)[0].level,
    'critical',
  )
})

test('warns when stock is below its minimum, not at it', () => {
  const at: DepotReading = {
    ...healthy,
    stock: [{ name: 'Ore', counted: 'units', quantity: 50n, minimum: 50n }],
  }
  const below: DepotReading = {
    ...healthy,
    stock: [{ name: 'Ore', counted: 'units', quantity: 49n, minimum: 50n }],
  }
  assert.deepEqual(alerts(at, settings, now), [])
  assert.deepEqual(alerts(below, settings, now), [
    { level: 'warning', message: 'Ore is low: 49 left, minimum 50' },
  ])
})

test('shows stock counted by mass in kg', () => {
  const kg = 1_000_000_000n
  const below: DepotReading = {
    ...healthy,
    stock: [
      {
        name: 'Water',
        counted: 'mass',
        quantity: 12n * kg + kg / 2n,
        minimum: 20n * kg,
      },
    ],
  }
  assert.deepEqual(alerts(below, settings, now), [
    { level: 'warning', message: 'Water is low: 12.5 kg left, minimum 20 kg' },
  ])
})
