/**
 * The owner's order: which modules to keep powered first when there isn't
 * enough power for all of them. Change it and run `pnpm watch` again.
 *
 * Every module on the station must be listed once. With 50 MW, this order
 * keeps life support (30 MW), skips the refinery (40 MW, which doesn't fit in
 * the 20 MW left), keeps the factory (20 MW), and switches the lights off.
 */
export const ORDER = ['life_support', 'refinery', 'factory', 'lights']
