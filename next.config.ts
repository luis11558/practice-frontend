import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'
import { serviceWorkerHeaders, staticSecurityHeaders } from './src/lib/security/headers'

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Next 16.5 writes AGENTS.md into the project on `next dev`; project instructions live in the backend repo.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Request-independent security headers (the nonce-based CSP is set per request in `src/proxy.ts`).
  async headers() {
    return [
      { source: '/:path*', headers: staticSecurityHeaders({ isProduction: process.env.NODE_ENV === 'production' }) },
      // The worker is served by a route handler under /serwist/ with scope "/" (docs/deploy/05).
      { source: '/serwist/:path*', headers: serviceWorkerHeaders() },
    ]
  },
}

export default withNextIntl(nextConfig)
