function parseOrigin(value: string | null): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.origin : null
  } catch {
    return null
  }
}

/**
 * Public origin of the current request, used for `redirectTo` / `emailRedirectTo`.
 * Supabase additionally validates the URL against `additional_redirect_urls`, so a spoofed header
 * cannot send a user to an unlisted host.
 */
export function resolveOrigin(headers: Headers): string | null {
  const fromOrigin = parseOrigin(headers.get('origin'))
  if (fromOrigin) return fromOrigin

  const forwardedHost = headers.get('x-forwarded-host')
  if (forwardedHost) {
    const proto = headers.get('x-forwarded-proto')?.split(',')[0]?.trim() === 'http' ? 'http' : 'https'
    const fromForwarded = parseOrigin(`${proto}://${forwardedHost.split(',')[0]?.trim()}`)
    if (fromForwarded) return fromForwarded
  }

  return parseOrigin(headers.get('host') ? `http://${headers.get('host')}` : null)
}
