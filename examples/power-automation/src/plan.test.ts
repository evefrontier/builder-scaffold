import assert from 'node:assert/strict'
import { test } from 'node:test'
import { plan } from './plan.js'

const MW = 1_000_000_000n
const modules = [
  { key: 'life_support', powerReq: 30n * MW },
  { key: 'refinery', powerReq: 40n * MW },
  { key: 'factory', powerReq: 20n * MW },
  { key: 'lights', powerReq: 10n * MW },
]
const order = ['life_support', 'refinery', 'factory', 'lights']

test('everything fits', () => {
  assert.deepEqual(plan(100n * MW, modules, order), {
    on: order,
    off: [],
    load: 100n * MW,
  })
})

test('skips a module that does not fit and keeps a smaller one after it', () => {
  assert.deepEqual(plan(50n * MW, modules, order), {
    on: ['life_support', 'factory'],
    off: ['refinery', 'lights'],
    load: 50n * MW,
  })
})

test('the order decides who keeps power', () => {
  const lightsFirst = ['lights', 'factory', 'refinery', 'life_support']
  assert.deepEqual(plan(50n * MW, modules, lightsFirst).on, [
    'lights',
    'factory',
  ])
})

test('no capacity switches everything off', () => {
  assert.deepEqual(plan(0n, modules, order).on, [])
})

test('rejects an order that misses a module or names an unknown one', () => {
  assert.throws(
    () => plan(MW, modules, ['life_support']),
    /doesn't list "refinery"/,
  )
  assert.throws(
    () => plan(MW, modules, [...order, 'shields']),
    /names "shields"/,
  )
})
