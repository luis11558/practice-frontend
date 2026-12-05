import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Next 16.5 writes AGENTS.md into the project on `next dev`; project instructions live in the backend repo.
  agentRules: false,
  experimental: { agentUpgrade: false },
}

export default withNextIntl(nextConfig)
