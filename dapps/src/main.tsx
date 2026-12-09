import React from 'react'
import ReactDOM from 'react-dom/client'
import './main.css'

import { EveFrontierProvider } from '@evefrontier/dapp-kit'
import { Theme } from '@radix-ui/themes'
import { QueryClient } from '@tanstack/react-query'
import App from './App.tsx'

const queryClient = new QueryClient()

/** STEP 1 — EveFrontierProvider(queryClient) wraps App; composes QueryClientProvider (React Query), DAppKitProvider (Mysten Sui client + wallet), VaultProvider (EVE wallet/connection), SmartObjectProvider (GraphQL assembly/context), NotificationProvider (toasts). */
const root = document.getElementById('root')
if (!root) throw new Error('index.html has no #root element')

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <Theme appearance="dark">
      <EveFrontierProvider queryClient={queryClient}>
        <App />
      </EveFrontierProvider>
    </Theme>
  </React.StrictMode>,
)
