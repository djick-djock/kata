import { lazy, Suspense, type ComponentType } from 'react'

/** Features only the Android build has. Shared screens place them here without knowing which build they run in. */
const WatchSettings: ComponentType | null = __ANDROID__ ? lazy(() => import('../health/WatchSettings')) : null

/** Extra groups on the Settings screen. Nothing on the web. */
export function SettingsExtras() {
  if (!WatchSettings) return null
  return <Suspense fallback={null}><WatchSettings /></Suspense>
}

/** Background work that starts with the app. Nothing on the web. */
export function startExtras(): void {
  if (__ANDROID__) void import('../health/auto-sync').then((m) => m.startAutoSync())
}
