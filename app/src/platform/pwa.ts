import { registerSW } from 'virtual:pwa-register'

/** Registers the service worker (precaches the whole app for offline use). The Android app ships its files, so it has none. */
export function registerServiceWorker(): void {
  if (__ANDROID__) return
  if ('serviceWorker' in navigator) registerSW({ immediate: true })
}
