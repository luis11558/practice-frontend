export type CspInput = {
  nonce: string
  isProduction: boolean
  supabaseUrl: string
  apiUrl: string
}

/** 16 random bytes, base64: a fresh value per request (never cached or reused). */
export function generateNonce(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
}

function origins(url: string, websocket = false): string[] {
  const { origin, protocol, host } = new URL(url)
  if (!websocket) return [origin]
  return [`${protocol === 'https:' ? 'wss' : 'ws'}://${host}`]
}

/**
 * Content-Security-Policy with a per-request nonce (set from `src/proxy.ts`).
 * Scripts: nonce + strict-dynamic (no `unsafe-inline`). `unsafe-eval` only in development (React/Turbopack).
 * Styles keep `unsafe-inline`: React style attributes and Tailwind/Next inline styles need it; scripts are the XSS vector.
 */
export function buildCsp({ nonce, isProduction, supabaseUrl, apiUrl }: CspInput): string {
  const scriptSrc = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(isProduction ? [] : ["'unsafe-eval'"])]
  const connectSrc = ["'self'", ...origins(supabaseUrl), ...origins(supabaseUrl, true), ...origins(apiUrl)]

  const directives: [string, string[]][] = [
    ['default-src', ["'self'"]],
    ['script-src', scriptSrc],
    ['style-src', ["'self'", "'unsafe-inline'"]],
    ['img-src', ["'self'", 'blob:', 'data:', ...origins(supabaseUrl)]],
    ['font-src', ["'self'"]],
    ['connect-src', connectSrc],
    ['media-src', ["'self'", 'blob:']],
    ['worker-src', ["'self'", 'blob:']],
    ['manifest-src', ["'self'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
    ['frame-ancestors', ["'none'"]],
  ]
  const parts = directives.map(([name, values]) => `${name} ${values.join(' ')}`)
  if (isProduction) parts.push('upgrade-insecure-requests')
  return parts.join('; ')
}

export type HeaderEntry = { key: string; value: string }

/** Headers that do not depend on the request: applied to every route from `next.config.ts`. */
export function staticSecurityHeaders({ isProduction }: { isProduction: boolean }): HeaderEntry[] {
  const headers: HeaderEntry[] = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    // The tuner (§ audio) needs the microphone on our own origin only.
    {
      key: 'Permissions-Policy',
      value: 'microphone=(self), camera=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    },
  ]
  if (isProduction) headers.push({ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' })
  return headers
}
