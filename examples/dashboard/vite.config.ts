import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { GRAPHQL_URL, loadContext, RPC_URL } from './src/node/context'
import type { PageConfig } from './src/web/config'

/**
 * The page reads the same configuration as the scripts: the world manifest,
 * the depot's ID, and where to read events. It is read when the dev server
 * starts, so start the local network first.
 */
function pageConfig(): PageConfig {
  const { world, source } = loadContext()
  return {
    rpcUrl: RPC_URL,
    graphqlUrl: GRAPHQL_URL,
    world,
    depot: source.depot,
    reader: source.reader,
    eventPackages: source.eventPackages,
  }
}

export default defineConfig({
  plugins: [react()],
  server: { port: 5174 },
  define: { __PAGE_CONFIG__: JSON.stringify(pageConfig()) },
  resolve: {
    // The world SDK's file-reading helpers import Node modules; see src/web/node-stubs.ts.
    alias: Object.fromEntries(
      ['node:fs', 'node:path', 'node:url'].map((m) => [
        m,
        fileURLToPath(new URL('./src/web/node-stubs.ts', import.meta.url)),
      ]),
    ),
  },
})
