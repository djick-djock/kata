export type WakeLockState = 'unsupported' | 'idle' | 'held' | 'failed'

/** The Android app keeps the window awake natively, which does not depend on the WebView. Same shape as the web lock. */
function createNativeWakeLock(onChange: (state: WakeLockState, detail?: string) => void) {
  // Calls run in order, so a quick start and stop never ends with the screen held on.
  let queue: Promise<void> = Promise.resolve()
  const run = (keep: boolean) => {
    queue = queue.then(async () => {
      try {
        const { KeepAwake } = await import('@capacitor-community/keep-awake')
        await (keep ? KeepAwake.keepAwake() : KeepAwake.allowSleep())
        onChange(keep ? 'held' : 'idle')
      } catch (err) {
        onChange('failed', err instanceof Error ? err.message : String(err))
      }
    })
    return queue
  }
  return { supported: true, request: () => run(true), release: () => run(false), dispose: () => run(false) }
}

/** Screen wake lock with feature detection. Re-acquire on visibility return while wanted. */
export function createWakeLock(onChange: (state: WakeLockState, detail?: string) => void) {
  if (__ANDROID__) return createNativeWakeLock(onChange)
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator
  let sentinel: WakeLockSentinel | null = null
  let wanted = false

  const acquire = async () => {
    if (!supported) return onChange('unsupported')
    if (sentinel && !sentinel.released) return
    try {
      sentinel = await navigator.wakeLock.request('screen')
      sentinel.addEventListener('release', () => onChange('idle', wanted ? 'released by system' : undefined))
      onChange('held')
    } catch (err) {
      sentinel = null
      onChange('failed', err instanceof Error ? err.message : String(err))
    }
  }

  const onVisible = () => {
    if (wanted && document.visibilityState === 'visible') void acquire()
  }
  document.addEventListener('visibilitychange', onVisible)

  onChange(supported ? 'idle' : 'unsupported')
  return {
    supported,
    async request() {
      wanted = true
      await acquire()
    },
    async release() {
      wanted = false
      const s = sentinel
      sentinel = null
      if (s) await s.release().catch(() => {})
      onChange(supported ? 'idle' : 'unsupported')
    },
    /** Releases the lock and removes the visibility listener. */
    async dispose() {
      document.removeEventListener('visibilitychange', onVisible)
      await this.release()
    },
  }
}

/** At startup: a page reloaded during a session must not leave the Android window awake. */
export async function resetWakeLock(): Promise<void> {
  if (!__ANDROID__) return
  const { KeepAwake } = await import('@capacitor-community/keep-awake')
  await KeepAwake.allowSleep().catch(() => {})
}
