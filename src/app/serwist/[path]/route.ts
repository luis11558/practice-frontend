import { createSerwistRoute } from '@serwist/turbopack'
import { randomUUID } from 'node:crypto'
import { OFFLINE_URL } from '@/lib/offline/sw-policy'

/**
 * Builds `src/app/sw.ts` with esbuild and serves it at `/serwist/sw.js` (scope `/`). The precache list is the
 * hashed build output plus `public/`; `/~offline` is added explicitly. Revision changes on every build.
 */
export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  additionalPrecacheEntries: [{ url: OFFLINE_URL, revision: randomUUID() }],
  swSrc: 'src/app/sw.ts',
  useNativeEsbuild: true,
  globPatterns: ['.next/static/**/*.{js,css,woff2,json,webmanifest}', 'public/**/*.{png,svg,ico}'],
})
