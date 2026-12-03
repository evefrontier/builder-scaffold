import { useSmartObject } from '@evefrontier/dapp-kit'

export function EntityInfo() {
  /**
   * STEP 4 — useSmartObject() (@evefrontier/dapp-kit) reads the world entity chosen by VITE_OBJECT_ID or the ?itemId= URL param. Returns entity (its parsed components), entityOwner (who holds its AccessCap), loading, error and refetch.
   */
  const { entity, entityOwner, loading, error } = useSmartObject()

  if (loading) return <div>Loading entity...</div>
  if (error) return <div>Error: {error}</div>
  if (!entity) return <div>No entity found</div>

  const owner =
    entityOwner?.character?.metadata?.name || entityOwner?.walletAddress

  return (
    <div>
      <p>Name: {entity.metadata?.name || 'Unnamed'}</p>
      <p>ID: {entity.id}</p>
      {entity.powerGrid && <p>Power: {entity.powerGrid.on ? 'On' : 'Off'}</p>}
      {entity.inventories.map((inventory) => (
        <p key={inventory.componentId}>
          {inventory.name || 'Inventory'}: {inventory.items.length} item types
        </p>
      ))}
      {owner && <p>Owner: {owner}</p>}
    </div>
  )
}
