import { App } from '@capacitor/app'
import { health } from './bridge'
import { SETTLE_MS, syncNow, type SyncResult } from './sync'

/** After the first screen is up, so it never delays opening the app. */
const START_DELAY_MS = 1500
let retry: ReturnType<typeof setTimeout> | undefined

const inSession = () => window.location.pathname.startsWith('/play/')

/** Syncs, and again a minute later while a workout is still arriving and the app is open. */
export async function syncAndFollow(): Promise<SyncResult> {
  clearTimeout(retry)
  const r = await syncNow(health)
  if (r.state === 'done' && r.waiting > 0) retry = setTimeout(sync, SETTLE_MS)
  return r
}

/** Never during a session; the next return to the app tries again. */
function sync(): void {
  if (!inSession()) void syncAndFollow()
}

/** Imports when the app opens and each time it comes back. */
export function startAutoSync(): void {
  setTimeout(sync, START_DELAY_MS)
  void App.addListener('resume', sync)
}
