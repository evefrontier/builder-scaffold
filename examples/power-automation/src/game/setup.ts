/**
 * Game stand-in for localnet. On a real server the game does all of this when
 * a player builds and fuels a structure; builders never call these functions,
 * because each one needs a game admin or sponsor key.
 *
 * Creates:
 *  - a fuel variant (type 7, variant 2)
 *  - a character for PLAYER_A that owns the station
 *  - a power station with two 50 MW generators, a fuel bay, and four modules
 *    that need 100 MW together: life support, refinery, factory and lights
 * The station is fuelled, its grid and generators are on, and every module is
 * switched on, so it runs at full load.
 */
import {
  completeRequest,
  componentIdFromName,
  createCharacter,
  depositFuel,
  depositFuelRequirement,
  deriveVariantId,
  enableAdminAction,
  entityNew,
  installFuelBay,
  installGenerator,
  installGenericModule,
  installLayout,
  installPowerGrid,
  interact,
  MASS_UNIT,
  mintAccess,
  operateGridRequirement,
  POWER_SCALE,
  registerVariant,
  setDesiredState,
  setFuelBay,
  setShell,
  shareEntity,
  VALUE_SCALE,
  type VariantKeyInput,
  verifyAdmin,
} from '@evefrontier/world-sdk'
import { Transaction } from '@mysten/sui/transactions'
import {
  execute,
  executeSponsored,
  IN_GAME_IDS,
  loadContext,
  localAccount,
  TENANT,
} from '../lib/context.js'
import { switchGenerator, switchGridOn, withStationCap } from '../lib/grid.js'
import { FUEL_BAY, GENERATORS, MODULES } from '../station.js'

const ctx = loadContext()
const admin = localAccount('ADMIN')
const sponsor = localAccount('SPONSOR')
const { world } = ctx

const GRID = componentIdFromName('power_grid')
const SHELL = '0x5e11'
const FUEL_TYPE = 7n
// Variant ID 0 means "no variant" and can hold no values. The trading post
// registers variant 1 of the same fuel type, so this example uses 2.
const FUEL: VariantKeyInput = {
  tenant: TENANT,
  typeId: FUEL_TYPE,
  variantId: 2n,
}

try {
  await ctx.client.getObject({ objectId: ctx.station })
  console.log('The game setup has already run on this localnet. Nothing to do.')
  process.exit(0)
} catch {
  // Not built yet.
}

// 1. A fuel variant, the owner's character, and the station with its power.
{
  const tx = new Transaction()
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

  const [station, claim] = entityNew(tx, world, {
    inGameId: IN_GAME_IDS.station,
    tenant: TENANT,
  })
  verifyAdmin(tx, world, claim)
  completeRequest(tx, world, station, claim)
  installPowerGrid(tx, world, station)
  // Power needs a Shell aboard to switch anything; the grid stands in as its
  // Command Module.
  installLayout(tx, world, station, [{ sectionId: 1n, moduleIds: [GRID] }])
  setShell(tx, world, station, SHELL, GRID)
  for (const g of GENERATORS) {
    installGenerator(tx, world, station, {
      componentId: g.id,
      fuelType: FUEL_TYPE,
      maxOutputMw: g.maxOutput,
      impulseLimit: 100n * POWER_SCALE,
      volatilityLimit: 1n,
    })
  }
  // Capacity is a volume: 1,000 m³, in nano-m³.
  installFuelBay(tx, world, station, {
    componentId: FUEL_BAY,
    capacity: 1_000n * VALUE_SCALE,
  })
  for (const m of MODULES) {
    // Firm: a module gets all the power it needs, or none.
    installGenericModule(tx, world, station, {
      componentId: m.id,
      typeId: 9n,
      name: m.name,
      data: [1],
      power: { powerReq: m.powerReq, drawKind: 'firm' },
    })
  }
  // The game's own actions for power. Each one checks that the owner signs.
  for (const action of [
    'set_power_grid',
    'set_generator',
    'set_fuel_bay',
    'set_desired_state',
    'set_priority',
  ]) {
    enableAdminAction(tx, world, station, action, [
      operateGridRequirement(tx, world),
    ])
  }
  enableAdminAction(tx, world, station, 'deposit_fuel', [
    depositFuelRequirement(tx, world),
  ])
  shareEntity(tx, world, station)
  await execute(ctx, tx, admin)
  console.log('built the power station')
}

// 2. Ownership: PLAYER_A's wallet holds the character's cap, and the station's
//    cap is kept on the character, as in the game.
{
  const tx = new Transaction()
  mintAccess(tx, world, {
    entity: ctx.character,
    owner: ctx.owner.toSuiAddress(),
    transferable: false,
  })
  mintAccess(tx, world, {
    entity: ctx.station,
    owner: ctx.character,
    transferable: true,
  })
  await execute(ctx, tx, admin)
  console.log('minted the access caps')
}

// 3. The owner fuels the station and switches everything on. The game sponsors
//    these actions.
{
  const tx = new Transaction()
  const station = tx.object(ctx.station)
  await withStationCap(ctx, tx, (cap) => {
    const fuel = interact(tx, world, station, 'deposit_fuel')
    depositFuel(tx, world, station, fuel, cap, {
      fuelBayId: FUEL_BAY,
      variant: deriveVariantId(world, FUEL),
      amount: 10_000n * MASS_UNIT, // 10,000 kg
    })
    completeRequest(tx, world, station, fuel)
    const bay = interact(tx, world, station, 'set_fuel_bay')
    setFuelBay(tx, world, station, bay, cap, FUEL_BAY, true)
    completeRequest(tx, world, station, bay)
    switchGridOn(ctx, tx, cap)
    for (const g of GENERATORS) switchGenerator(ctx, tx, cap, g.id, true)
    for (const m of MODULES) {
      const request = interact(tx, world, station, 'set_desired_state')
      setDesiredState(tx, world, station, request, cap, m.id, true)
      completeRequest(tx, world, station, request)
    }
  })
  await executeSponsored(ctx, tx, ctx.owner, sponsor)
  console.log('fuelled the station and switched everything on')
}
