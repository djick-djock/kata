import type { CapacitorConfig } from '@capacitor/cli'

/** Kata Android: the same web code in an Android shell. See .scratch/kata-android/spec.md. */
const config: CapacitorConfig = {
  // Never change the id: Android would treat it as another app, without the data.
  appId: 'io.github.djickdjock.kata',
  appName: 'Kata',
  webDir: 'dist-android',
  // Capacitor's log prints what plugins return, which would put health data in the phone's log.
  loggingBehavior: 'none',
}

export default config
