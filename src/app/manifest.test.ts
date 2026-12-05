import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { config } from '@/proxy'
import { isPublicPath } from '@/lib/auth/routes'
import manifest from './manifest'

const root = path.resolve(import.meta.dirname, '../..')
const publicFile = (src: string) => path.join(root, 'public', src.replace(/^\//, ''))

function pngSize(file: string): { width: number; height: number } {
  const data = readFileSync(file)
  expect(data.subarray(1, 4).toString()).toBe('PNG')
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) }
}

describe('web app manifest', () => {
  const m = manifest()

  it('is installable: name, start_url, scope, standalone display and theme/background colors from the tokens', () => {
    expect(m.name).toBe('PRACTICE')
    expect(m.short_name).toBe('PRACTICE')
    expect(m.display).toBe('standalone')
    expect(m.start_url).toBe('/?source=pwa')
    expect(m.scope).toBe('/')
    expect(m.id).toBe('/')
    expect(m.theme_color).toBe('#0A0E12') // --bg (dark) in design/system.md
    expect(m.background_color).toBe('#0A0E12')
  })

  it('declares icons in the required sizes, any and maskable, and every file exists with that size', () => {
    const icons = m.icons ?? []
    const raster = icons.filter((icon) => icon.type === 'image/png')
    expect(raster.some((i) => i.sizes === '192x192' && i.purpose === 'any')).toBe(true)
    expect(raster.some((i) => i.sizes === '512x512' && i.purpose === 'any')).toBe(true)
    expect(raster.some((i) => i.sizes === '512x512' && i.purpose === 'maskable')).toBe(true)
    for (const icon of icons) {
      expect(existsSync(publicFile(icon.src)), icon.src).toBe(true)
      if (icon.type === 'image/png') {
        const [w, h] = (icon.sizes ?? '').split('x').map(Number)
        expect(pngSize(publicFile(icon.src))).toEqual({ width: w, height: h })
      }
    }
  })

  it('has the apple touch icon (180x180) next to them', () => {
    expect(pngSize(publicFile('/icons/apple-touch-icon.png'))).toEqual({ width: 180, height: 180 })
  })

  it('shortcuts open the practice screen and the tools, with existing icons and in-scope URLs', () => {
    const urls = (m.shortcuts ?? []).map((s) => s.url.split('?')[0])
    expect(urls).toEqual(['/practice', '/tools/metronome', '/tools/tuner'])
    for (const shortcut of m.shortcuts ?? []) {
      expect(shortcut.url.startsWith('/')).toBe(true)
      for (const icon of shortcut.icons ?? []) expect(existsSync(publicFile(icon.src))).toBe(true)
    }
  })
})

describe('proxy matcher stays consistent with the PWA files', () => {
  const matcher = new RegExp(`^${config.matcher[0]}$`)

  it('does not run auth on the manifest, the worker, the icons or build output', () => {
    for (const p of [
      '/manifest.webmanifest',
      '/sw.js',
      '/serwist/sw.js',
      '/serwist/sw.js.map',
      '/icons/icon-192.png',
      '/_next/static/chunks/a.js',
    ]) {
      expect(matcher.test(p), p).toBe(false)
    }
  })

  it('still runs on pages, including the offline shell (it needs the CSP nonce)', () => {
    for (const p of ['/', '/practice', '/~offline', '/login']) expect(matcher.test(p), p).toBe(true)
  })

  it('the offline shell is a public path: anonymous requests (the worker precache) are not redirected to login', () => {
    expect(isPublicPath('/~offline')).toBe(true)
    expect(isPublicPath('/practice')).toBe(false)
  })
})
