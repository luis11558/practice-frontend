import type { MetadataRoute } from 'next'

/**
 * Web app manifest (`/manifest.webmanifest`). Colors are the Bitácora tokens (design/system.md): `--bg` dark for
 * the splash and `--capri` is the brand color of the icons. Name and description stay in Spanish and English-neutral
 * words; the UI itself is localised by next-intl.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'PRACTICE',
    short_name: 'PRACTICE',
    description: 'Cada minuto suma. / Every minute counts.',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0A0E12',
    theme_color: '#0A0E12',
    categories: ['music', 'education', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
    shortcuts: [
      {
        name: 'Practicar / Practice',
        short_name: 'Practicar',
        url: '/practice?source=shortcut',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Metrónomo / Metronome',
        short_name: 'Metrónomo',
        url: '/tools/metronome?source=shortcut',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Afinador / Tuner',
        short_name: 'Afinador',
        url: '/tools/tuner?source=shortcut',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  }
}
