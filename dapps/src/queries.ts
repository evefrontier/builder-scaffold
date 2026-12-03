import {
  fetchEntity, // A world entity and its components, from GraphQL
  fetchEntityOwner, // Who holds an entity's AccessCap
  getObjectWithJson, // Object with JSON contents
  getOwnedObjectsByType, // Objects of type owned by address
  parseEntity, // Typed components from a fetched entity
} from '@evefrontier/dapp-kit'

/**
 * STEP 5 (optional) — When useSmartObject isn't enough.
 * fetchEntity() + parseEntity() for any entity by ID;
 * fetchEntityOwner() for who holds its AccessCap.
 * Other helpers: executeGraphQLQuery, getOwnedObjectsByType, getObjectsByType, getSingletonObjectByType.
 */
async function fetchEntityInfo(entityId: string) {
  // 1. Fetch the raw entity from GraphQL
  const raw = await fetchEntity(entityId)

  if (!raw) {
    console.error('Entity not found')
    return null
  }

  // 2. Parse it into typed components
  const entity = parseEntity(raw)
  console.log('Entity:', entity)

  // 3. Resolve its owner from the AccessCap
  const owner = entity.accessCapId
    ? await fetchEntityOwner(entity.accessCapId)
    : null
  console.log('Owner:', owner)

  return { entity, owner }
}

/** STEP 5 — getObjectWithJson() for object by ID with JSON. */
async function fetchObjectData(objectId: string) {
  const result = await getObjectWithJson(objectId)

  const json = result.data?.object?.asMoveObject?.contents?.json
  const type = result.data?.object?.asMoveObject?.contents?.type?.repr

  console.log('Object type:', type)
  console.log('Object data:', json)

  return json
}

/** STEP 5 — getOwnedObjectsByType() for owned objects by type and wallet address. */
async function fetchUserObjects(walletAddress: string, objectType: string) {
  const result = await getOwnedObjectsByType(walletAddress, objectType)

  const objectAddresses = result.data?.address?.objects?.nodes.map(
    (node) => node.address,
  )

  console.log('Owned object addresses:', objectAddresses)
  return objectAddresses
}

export { fetchEntityInfo, fetchObjectData, fetchUserObjects }
