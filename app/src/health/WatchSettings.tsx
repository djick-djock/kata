import { useCallback, useEffect, useState } from 'react'
import { App } from '@capacitor/app'
import { Sheet } from '../ui/Sheet'
import { health, type HealthBridge, type HealthStatus, type SourceApp } from './bridge'
import { getConnection, onConnectionChange, saveConnection, withSource } from './connection'
import { readFrom } from './import'
import { syncAndFollow } from './auto-sync'
import { blockedRoutes } from './store'
import type { SyncResult } from './sync'

const syncText = (r: SyncResult): { text: string; error: boolean } => {
  switch (r.state) {
    case 'done': {
      const added = r.added === 0 ? 'No new workouts.' : `${r.added} ${r.added === 1 ? 'workout' : 'workouts'} added.`
      return { text: r.waiting > 0 ? `${added} ${r.waiting} still arriving: keep Kata open for a minute.` : added, error: false }
    }
    case 'denied': return { text: 'Kata cannot read your workouts. Give access, then sync again.', error: true }
    case 'busy': return { text: 'Health Connect is busy. Try again in a few minutes.', error: true }
    case 'unavailable': return { text: 'Health Connect is not available right now.', error: true }
    case 'off': return { text: 'Not connected.', error: true }
    case 'failed': return { text: 'Could not read Health Connect. Try again.', error: true }
  }
}

/** "Today 14:12" or "Nov 30, 14:12". */
function syncTime(ms: number | undefined): string {
  if (ms === undefined) return 'Never'
  const d = new Date(ms)
  const time = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
  return d.toDateString() === new Date().toDateString() ? `Today ${time}` : `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${time}`
}

/** The measures Kata may not read, in plain words. Routes have their own text (routeText). */
export function missingText(status: HealthStatus): string | null {
  const g = new Set(status.granted)
  const missing = [
    g.has('distance') ? '' : 'distance',
    g.has('activeCalories') || g.has('totalCalories') ? '' : 'calories',
    g.has('heartRate') ? '' : 'heart rate',
    g.has('speed') ? '' : 'pace',
    g.has('steps') ? '' : 'steps',
    g.has('cadence') ? '' : 'cadence',
    g.has('elevation') ? '' : 'elevation',
  ].filter(Boolean)
  return missing.length ? `No access to ${missing.join(', ')}: new workouts come without.` : null
}

/**
 * Routes cannot be asked for with the other measures: Health Connect gives them in its own settings.
 * Said only once a workout really has a route Kata could not read, so a watch without GPS never shows it.
 */
export function routeText(status: HealthStatus, blocked: number, app = 'Kata'): string | null {
  if (status.granted.includes('route') || blocked <= 0) return null
  const which = blocked === 1 ? '1 workout has a route' : `${blocked} workouts have a route`
  return `${which} ${app} may not read yet. In Health Connect, open App permissions, then ${app}, open Exercise routes and choose Always allow. Then sync again.`
}

/** Steps for allowing the reads by hand, when asking did not give them. `app` is the label Health Connect lists. */
export function stepsText(app: string): string {
  return `In Health Connect, open App permissions, then ${app}, and turn on Allow all.`
}

/**
 * "Change access": ask first; only when reads are still missing afterwards, open Health Connect.
 * `manual` says the owner has to finish by hand.
 */
export async function changeAccess(b: Pick<HealthBridge, 'requestAccess' | 'openAccessSettings'>): Promise<{ status: HealthStatus; manual: boolean }> {
  const status = await b.requestAccess()
  if (!missingText(status)) return { status, manual: false }
  await b.openAccessSettings()
  return { status, manual: true }
}

/** Settings group of the Android build: connect to Health Connect, choose the source, sync. */
export default function WatchSettings() {
  const [status, setStatus] = useState<HealthStatus | null>(null)
  const [conn, setConn] = useState(getConnection)
  const [sources, setSources] = useState<SourceApp[] | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [refused, setRefused] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null)

  const [blocked, setBlocked] = useState(0)
  const [appName, setAppName] = useState('Kata')
  const [manual, setManual] = useState(false)

  const refresh = useCallback(async () => {
    try {
      setStatus(await health.status())
    } catch {
      setStatus({ availability: 'unavailable', granted: [] })
    }
    setBlocked(await blockedRoutes().catch(() => 0))
  }, [])
  useEffect(() => {
    void refresh()
    health.appName().then((a) => setAppName(a.name), () => undefined)
    const off = onConnectionChange(() => {
      setConn(getConnection())
      setMsg(null) // an older result no longer applies
    })
    // Access can change in Android's settings while Kata is in the background.
    const resume = App.addListener('resume', () => void refresh())
    return () => {
      off()
      void resume.then((h) => h.remove())
    }
  }, [refresh])

  const act = async (fn: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setMsg(null)
    try {
      await fn()
    } catch {
      setMsg({ text: 'Health Connect did not answer. Try again.', error: true })
    } finally {
      setBusy(false)
    }
  }

  const findSources = async () => {
    const now = Date.now()
    setSources((await health.listWorkouts({ from: readFrom(now, null), to: now })).sources)
  }
  const sync = async () => {
    setMsg(syncText(await syncAndFollow()))
    setBlocked(await blockedRoutes().catch(() => 0))
  }

  const connect = () => act(async () => {
    const s = await health.requestAccess()
    setStatus(s)
    setRefused(!s.granted.includes('exercise'))
    if (!s.granted.includes('exercise')) return
    saveConnection({ ...getConnection(), on: true })
    if (getConnection().source) await sync()
    else await findSources()
  })
  const choose = (s: SourceApp) => act(async () => {
    saveConnection(withSource(getConnection(), s, Date.now()))
    setChoosing(false)
    await sync()
  })
  const openSettings = () => act(() => health.openAccessSettings())
  const change = () => act(async () => {
    const r = await changeAccess(health)
    setStatus(r.status)
    setManual(r.manual)
  })

  const granted = status?.granted.includes('exercise') ?? false
  const missing = status && missingText(status)
  const routes = status && routeText(status, blocked, appName)
  const needSource = conn.on && granted && !conn.source

  useEffect(() => {
    if (needSource && sources === null) findSources().catch(() => setSources([]))
  }, [needSource, sources])

  if (!status) return null

  const sourceList = sources === null
    ? <p className="setnote">Looking for workouts...</p>
    : sources.length === 0
      ? (
          <>
            <p className="setnote">No workouts in Health Connect in the last 30 days. In your watch app, turn on Health Connect and sync, then check again. In Gadgetbridge: Settings, External Integrations, Health Connect.</p>
            <button type="button" className="btn btn--block" disabled={busy} onClick={() => void act(findSources)}>Check again</button>
          </>
        )
      : sources.map((s) => (
          <button key={s.app} type="button" className="btn btn--block" disabled={busy} onClick={() => void choose(s)}>{s.label}</button>
        ))

  return (
    <section className="setgroup" aria-label="Watch data">
      <h2 className="setgroup__title">Watch data</h2>
      {status.availability === 'unavailable' && <p className="setnote">Health Connect is not available on this phone.</p>}
      {status.availability === 'update' && <p className="setnote">Health Connect is missing or needs an update. Install it from the Play Store, then come back.</p>}

      {status.availability === 'available' && !conn.on && (
        <>
          <div className="setrow"><div className="setrow__text"><strong>Workouts from your watch</strong><span>Read from Health Connect. They stay on this phone.</span></div></div>
          <button type="button" className="btn btn--block" disabled={busy} onClick={() => void connect()}>Connect</button>
          {refused && (
            <>
              <p className="setnote setnote--error" role="alert">Kata needs access to exercise. Connect again, or allow it in Health Connect and come back.</p>
              <button type="button" className="btn btn--block" disabled={busy} onClick={() => void openSettings()}>Open Health Connect access</button>
            </>
          )}
        </>
      )}

      {status.availability === 'available' && conn.on && (
        <>
          {!granted && (
            <>
              <p className="setnote setnote--error" role="alert">Kata can no longer read your workouts. Allow exercise in Health Connect and come back.</p>
              <button type="button" className="btn btn--block" disabled={busy} onClick={() => void openSettings()}>Open Health Connect access</button>
            </>
          )}
          {needSource && (
            <>
              <div className="setrow"><div className="setrow__text"><strong>Choose the source</strong><span>The app that writes your watch's workouts</span></div></div>
              {sourceList}
            </>
          )}
          {conn.source && (
            <>
              <div className="setrow">
                <div className="setrow__text"><strong>Source</strong><span data-testid="watch-source">{conn.source.label}</span></div>
                <button type="button" className="text-btn" disabled={busy || !granted} onClick={() => { setSources(null); setChoosing(true); findSources().catch(() => setSources([])) }}>Change</button>
              </div>
              <div className="setrow">
                <div className="setrow__text">
                  <strong>Last sync</strong>
                  <span data-testid="watch-last">{syncTime(conn.lastSync)}{conn.lastSync !== undefined && ` · ${conn.lastAdded ?? 0} added`}</span>
                </div>
              </div>
              {granted && missing && (
                <p className="setnote">{missing} <button type="button" className="text-btn" disabled={busy} onClick={() => void change()}>Change access</button></p>
              )}
              {granted && missing && manual && <p className="setnote" data-testid="watch-steps">{stepsText(appName)}</p>}
              {granted && routes && (
                <p className="setnote">{routes} <button type="button" className="text-btn" disabled={busy} onClick={() => void openSettings()}>Open Health Connect access</button></p>
              )}
              <button type="button" className="btn btn--block" disabled={busy || !granted} onClick={() => void act(sync)}>{busy ? 'Syncing...' : 'Sync now'}</button>
            </>
          )}
          <button type="button" className="btn btn--block" disabled={busy} onClick={() => { setMsg(null); saveConnection({ ...getConnection(), on: false }) }}>Disconnect</button>
        </>
      )}
      {msg && <p className={`setnote${msg.error ? ' setnote--error' : ''}`} role={msg.error ? 'alert' : 'status'}>{msg.text}</p>}
      {conn.on && <p className="setnote">New workouts also arrive when you open Kata. Disconnecting keeps the ones already here.</p>}

      {choosing && (
        <Sheet title="Change source" onClose={() => setChoosing(false)}>
          <p>Only workouts from now on come from the new source.</p>
          {sourceList}
        </Sheet>
      )}
    </section>
  )
}
