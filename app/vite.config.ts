import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

// Build identity shown in Settings: <major.minor from package.json>.<git commit count>, plus the short sha.
// Every commit on main yields a higher number, so an installed PWA shows which build it runs.
// Without git (or history), fall back to the package.json version.
function git(args: string): string | null {
  try {
    return execSync(`git ${args}`, { cwd: fileURLToPath(new URL('.', import.meta.url)),stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim() || null
  } catch {
    return null
  }
}
const commitCount = git('rev-list --count HEAD')
const shortSha = git('rev-parse --short HEAD')
const [major, minor] = version.split('.')
const appVersion = commitCount ? `${major}.${minor}.${commitCount}` : version
const appVersionLabel = shortSha ? `${appVersion} · ${shortSha}` : appVersion

// Base path is configurable: VITE_BASE=/other/ npm run build. Default suits GitHub Pages.
const base = process.env.VITE_BASE ?? '/kata/'

/** Kata Light must not ship Android code: the web build fails if any of it ends up in the bundle. */
const noAndroidCode: Plugin = {
  name: 'kata-no-android-code',
  apply: 'build',
  generateBundle(_, bundle) {
    const found = Object.values(bundle).flatMap((f) =>
      f.type === 'chunk' ? Object.keys(f.modules).filter((id) => f.modules[id].renderedLength > 0 && /\/src\/health\/|\/node_modules\/@capacitor/.test(id)) : [],
    )
    if (found.length) this.error(`Android code in the web bundle:\n${found.join('\n')}`)
  },
}

// `--mode android` builds the code for the Android shell (app/android): root base, no service worker, own output.
export default defineConfig(({ mode }) => ({
  base: mode === 'android' ? '/' : base,
  build: { outDir: mode === 'android' ? 'dist-android' : 'dist' },
  define: { __APP_VERSION__: JSON.stringify(appVersionLabel), __ANDROID__: JSON.stringify(mode === 'android') },
  plugins: [
    react(),
    mode === 'android' ? null : noAndroidCode,
    VitePWA({
      disable: mode === 'android',
      registerType: 'autoUpdate',
      injectRegister: false, // registered explicitly in src/platform/pwa.ts
      includeAssets: ['favicon.svg'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
        navigateFallback: `${base}index.html`,
        // The spike may live under <base>spike/ on the same origin: never serve the app shell for it.
        navigateFallbackDenylist: [new RegExp(`^${base}spike/`)],
      },
      manifest: {
        name: 'Kata',
        short_name: 'Kata',
        description: 'Build routines and press play',
        display: 'standalone',
        start_url: base,
        scope: base,
        background_color: '#F5F3EE',
        theme_color: '#F5F3EE',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { include: ['src/**/*.test.{ts,tsx}'], setupFiles: ['src/test/setup.ts'] },
}))
