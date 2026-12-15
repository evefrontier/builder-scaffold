/**
 * Game stand-in for localnet. On a real server the game does all of this when
 * a player builds, fuels and loads a structure; builders never call these
 * functions, because each one needs a game admin or sponsor key.
 *
 * Creates:
 *  - item variants for ore and water, and a fuel variant
 *  - a character for PLAYER_A that owns the depot
 *  - a depot: a storage structure with its own generator and fuel bay,
 *    powered on, holding 100 ore and 30 kg of water
 * The depot gets only about an hour of fuel, so the low-fuel alert fires.
 */
import {
  bridgeInRequirement,
  bridgeOutRequirement,
  completeRequest,
  componentIdFromName,
  createCharacter,
  createStorageUnit,
  depositFuel,
  depositFuelRequirement,
  deriveVariantId,
  enableAdminAction,
  gameItemToChain,
  installFuelBay,
  installGenerator,
  installLayout,
  interact,
  MASS_UNIT,
  mintAccess,
  operateGridRequirement,
  ownerRequirement,
  POWER_SCALE,
  registerVariant,
  setDesiredState,
  setFuelBay,
  setGenerator,
  setPowerGrid,
  VALUE_SCALE,
  verifyOwner,
} from '@evefrontier/world-sdk'
import { Transaction } from '@mysten/sui/transactions'
import {
  FUEL,
  FUEL_BAY,
  GENERATOR,
  IN_GAME_IDS,
  INVENTORY,
  ITEMS,
  TENANT,
} from '../../shared/depot.js'
import {
  execute,
  executeSponsored,
  loadContext,
  localAccount,
  withDepotCap,
} from '../context.js'

const ctx = loadContext()
const admin = localAccount('ADMIN')
const sponsor = localAccount('SPONSOR')
const { world } = ctx
const GRID = componentIdFromName('power_grid')

try {
  await ctx.client.getObject({ objectId: ctx.depot })
  console.log('The game setup has already run on this localnet. Nothing to do.')
  process.exit(0)
} catch {
  // Not built yet.
}

// 1. Variants, the owner's character, and the depot with its power.
{
  const tx = new Transaction()
  // Ore takes 0.1 m³ per item. Water is counted by mass: 0.001 m³ per kg.
  for (const item of ITEMS)
    registerVariant(tx, world, {
      key: item.key,
      kind: item.counted,
      unitVolume:
        item.counted === 'units' ? VALUE_SCALE / 10n : VALUE_SCALE / 1_000n,
      values: [],
    })
  registerVariant(tx, world, {
    key: FUEL,
    kind: 'mass',
    unitVolume: VALUE_SCALE / 1_000n, // 0.001 m³ per kg
    values: [
      { propertyId: 208, magnitude: 90n * VALUE_SCALE }, // impulse
      { propertyId: 209, magnitude: 0n }, // thermal inefficiency
      { propertyId: 210, magnitude: 14n * VALUE_SCALE }, // containment burden
      { propertyId: 211, magnitude: 5n * VALUE_SCALE }, // volatility
    ],
  })
  createCharacter(tx, world, {
    inGameId: IN_GAME_IDS.ownerCharacter,
    tenant: TENANT,
    tribeId: 0,
    owner: ctx.owner.toSuiAddress(),
  })
  // A storage unit: an entity with a power grid and an inventory of 10,000 m³.
  createStorageUnit(tx, world, {
    inGameId: IN_GAME_IDS.depot,
    tenant: TENANT,
    componentId: INVENTORY,
    typeId: 1n,
    name: 'Depot',
    capacity: 10_000n * VALUE_SCALE,
  })
  await execute(ctx, tx, admin)
}
{
  const tx = new Transaction()
  const depot = tx.object(ctx.depot)
  installGenerator(tx, world, depot, {
    componentId: GENERATOR,
    fuelType: FUEL.typeId,
    maxOutputMw: 10n * POWER_SCALE,
    impulseLimit: 100n * POWER_SCALE,
    volatilityLimit: 1n,
  })
  installFuelBay(tx, world, depot, {
    componentId: FUEL_BAY,
    capacity: 1_000n * VALUE_SCALE,
  }) // 1,000 m³
  installLayout(tx, world, depot, [{ sectionId: 1n, moduleIds: [GRID] }])
  for (const action of [
    'set_power_grid',
    'set_generator',
    'set_fuel_bay',
    'set_desired_state',
  ]) {
    enableAdminAction(tx, world, depot, action, [
      operateGridRequirement(tx, world),
    ])
  }
  enableAdminAction(tx, world, depot, 'deposit_fuel', [
    depositFuelRequirement(tx, world),
  ])
  // Bridging items between the game and the depot: the owner signs, the game sponsors.
  enableAdminAction(tx, world, depot, `bridge_in_${INVENTORY}`, [
    ownerRequirement(tx, world),
    bridgeInRequirement(tx, world, INVENTORY, {}),
  ])
  enableAdminAction(tx, world, depot, `bridge_out_${INVENTORY}`, [
    ownerRequirement(tx, world),
    bridgeOutRequirement(tx, world, INVENTORY, {}),
  ])
  mintAccess(tx, world, {
    entity: ctx.character,
    owner: ctx.owner.toSuiAddress(),
    transferable: false,
  })
  await execute(ctx, tx, admin)
}
{
  const tx = new Transaction()
  mintAccess(tx, world, {
    entity: ctx.depot,
    owner: ctx.character,
    transferable: true,
  })
  await execute(ctx, tx, admin)
  console.log('built the depot')
}

// 2. The owner fuels the depot, switches it on, and moves stock in from the
//    game. The game sponsors these actions.
{
  const tx = new Transaction()
  const depot = tx.object(ctx.depot)
  await withDepotCap(ctx, tx, (cap) => {
    const fuel = interact(tx, world, depot, 'deposit_fuel')
    // Only enough for about an hour, so the low-fuel alert fires.
    depositFuel(tx, world, depot, fuel, cap, {
      fuelBayId: FUEL_BAY,
      variant: deriveVariantId(world, FUEL),
      amount: 40n * MASS_UNIT,
    })
    completeRequest(tx, world, depot, fuel)
    const steps: [string, (r: ReturnType<typeof interact>) => void][] = [
      [
        'set_fuel_bay',
        (r) => setFuelBay(tx, world, depot, r, cap, FUEL_BAY, true),
      ],
      ['set_power_grid', (r) => setPowerGrid(tx, world, depot, r, cap, true)],
      [
        'set_generator',
        (r) => setGenerator(tx, world, depot, r, cap, GENERATOR, true),
      ],
      [
        'set_desired_state',
        (r) => setDesiredState(tx, world, depot, r, cap, INVENTORY, true),
      ],
    ]
    for (const [action, step] of steps) {
      const request = interact(tx, world, depot, action)
      step(request)
      completeRequest(tx, world, depot, request)
    }
    for (const [item, quantity] of [
      [ITEMS[0], 100n],
      [ITEMS[1], 30n * MASS_UNIT],
    ] as const) {
      const request = interact(tx, world, depot, `bridge_in_${INVENTORY}`)
      verifyOwner(tx, world, depot, request, cap)
      gameItemToChain(tx, world, depot, request, cap, {
        variant: deriveVariantId(world, item.key),
        quantity,
      })
      completeRequest(tx, world, depot, request)
    }
  })
  await executeSponsored(ctx, tx, ctx.owner, sponsor)
  console.log(
    'fuelled the depot, switched it on, and moved in 100 ore and 30 kg of water',
  )
}
