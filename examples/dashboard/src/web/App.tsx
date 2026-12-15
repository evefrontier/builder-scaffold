import { POWER_SCALE } from '@evefrontier/world-sdk'
import { useEffect, useState } from 'react'
import { alerts, formatQuantity } from '../shared/alerts'
import { FUEL_WARNING_HOURS } from '../shared/depot'
import { type Depot, readDepot, toReading } from '../shared/read'
import { source } from './config'

const REFRESH_MS = 5_000

/** Read the depot now and every few seconds. */
function useDepot(): { depot?: Depot; error?: string; readAt?: Date } {
  const [state, setState] = useState<{
    depot?: Depot
    error?: string
    readAt?: Date
  }>({})
  useEffect(() => {
    let stopped = false
    const read = async () => {
      try {
        const depot = await readDepot(source)
        if (!stopped) setState({ depot, readAt: new Date() })
      } catch (error) {
        if (!stopped)
          setState((s) => ({ ...s, error: (error as Error).message }))
      }
    }
    void read()
    const timer = setInterval(read, REFRESH_MS)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [])
  return state
}

export function App() {
  const { depot, error, readAt } = useDepot()
  if (error && !depot)
    return (
      <main>
        <p className="error">Could not read the depot: {error}</p>
      </main>
    )
  if (!depot)
    return (
      <main>
        <p>Reading the depot…</p>
      </main>
    )

  const raised = alerts(
    toReading(depot),
    { fuelWarningHours: FUEL_WARNING_HOURS },
    Date.now(),
  )
  const pool = depot.grid.pools[0]
  return (
    <main>
      <header>
        <h1>Depot</h1>
        <span className="muted">Updated {readAt?.toLocaleTimeString()}</span>
      </header>

      <section className="alerts" aria-live="polite">
        {raised.length === 0 ? (
          <p className="ok">No alerts</p>
        ) : (
          raised.map((a) => (
            <p key={a.message} className={a.level}>
              {a.message}
            </p>
          ))
        )}
      </section>

      <div className="cards">
        <section className="card">
          <h2>Power</h2>
          <p className="big">{depot.grid.on ? 'On' : 'Off'}</p>
          <p className="muted">
            {String(depot.grid.usedMw / POWER_SCALE)} MW used of{' '}
            {String(depot.grid.capacityMw / POWER_SCALE)} MW
          </p>
        </section>
        <section className="card">
          <h2>Fuel</h2>
          <p className="big">
            {pool
              ? `${(Number(pool.quantity) / Number(POWER_SCALE)).toFixed(1)} kg`
              : 'None'}
          </p>
          <p className="muted">
            {pool?.runOutMs
              ? `Runs out ${new Date(Number(pool.runOutMs)).toLocaleString()}`
              : 'Not burning'}
          </p>
        </section>
      </div>

      <section className="card">
        <h2>Stock</h2>
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Quantity</th>
              <th>Minimum</th>
            </tr>
          </thead>
          <tbody>
            {depot.stock.map((s) => (
              <tr
                key={s.name}
                className={s.quantity < s.minimum ? 'low' : undefined}
              >
                <td>{s.name}</td>
                <td>{formatQuantity(s.counted, s.quantity)}</td>
                <td>{formatQuantity(s.counted, s.minimum)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card">
        <h2>Recent events</h2>
        <ul className="events">
          {depot.events.slice(0, 15).map((e, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: events in one transaction share a timestamp and name, and the list only displays text
            <li key={`${e.timestamp}-${i}`}>
              <time>{new Date(e.timestamp).toLocaleTimeString()}</time> {e.name}
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
