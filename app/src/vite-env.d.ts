/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** Build version, e.g. "0.1.57 · a1b2c3d" (major.minor from package.json, git commit count, short sha). Injected by vite.config.ts. */
declare const __APP_VERSION__: string
/** True only in the Android build. Use it in src/platform and src/health, never in screens. */
declare const __ANDROID__: boolean
