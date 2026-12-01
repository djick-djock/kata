import { useEffect, useRef } from 'react'

type BackHandler = () => void
const handlers: BackHandler[] = []

/** Runs the most recently opened handler. False when nothing is open. */
export function runBackHandler(): boolean {
  const top = handlers[handlers.length - 1]
  if (!top) return false
  top()
  return true
}

/** While mounted, the Android back button calls this instead of navigating. The last one mounted wins. No effect on the web. */
export function useBackHandler(onBack: BackHandler, active = true): void {
  const ref = useRef(onBack)
  useEffect(() => {
    ref.current = onBack
  })
  useEffect(() => {
    if (!active) return
    const handler = () => ref.current()
    handlers.push(handler)
    return () => {
      handlers.splice(handlers.indexOf(handler), 1)
    }
  }, [active])
}

/** Android back button: close what is open, else go back, else (Home, or nothing to go back to) leave the app. */
export async function registerBackButton(): Promise<void> {
  if (!__ANDROID__) return
  const { App } = await import('@capacitor/app')
  await App.addListener('backButton', ({ canGoBack }) => {
    if (runBackHandler()) return
    if (canGoBack && window.location.pathname !== '/') window.history.back()
    else void App.minimizeApp()
  })
}
