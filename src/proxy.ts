import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { buildLoginRedirect, isPublicPath } from '@/lib/auth/routes'
import { getPublicEnv, getServerEnv } from '@/lib/env'
import { buildCsp, generateNonce } from '@/lib/security/headers'
import { applyCookieSecurity, isHttpsRequest } from '@/lib/supabase/cookies'
import { resolveServerSupabaseUrl, SUPABASE_AUTH_COOKIE_NAME } from '@/lib/supabase/config'
import { applySessionMode, SESSION_MODE_COOKIE } from '@/lib/supabase/session-mode'

/**
 * Next 16 `proxy` (successor of `middleware`): refreshes the Supabase session cookie with
 * `getClaims()` (local JWKS verification) and redirects anonymous users away from `(app)` routes.
 * Also issues the per-request CSP nonce: it is forwarded to the app in request headers (Next reads the
 * `Content-Security-Policy` request header to nonce its own scripts; `x-nonce` is read by the root layout)
 * and the policy is sent on every response, including redirects.
 */
export async function proxy(request: NextRequest) {
  const publicEnv = getPublicEnv()
  const nonce = generateNonce()
  const isHttps = isHttpsRequest(request.headers.get('x-forwarded-proto'), request.nextUrl.protocol)
  const csp = buildCsp({
    nonce,
    isProduction: process.env.NODE_ENV === 'production',
    supabaseUrl: publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    apiUrl: publicEnv.NEXT_PUBLIC_API_URL,
    isHttps,
  })
  request.headers.set('x-nonce', nonce)
  request.headers.set('content-security-policy', csp)
  const sessionMode = request.cookies.get(SESSION_MODE_COOKIE)?.value

  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    resolveServerSupabaseUrl({ ...publicEnv, ...getServerEnv() }),
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: { name: SUPABASE_AUTH_COOKIE_NAME },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet, headers) => {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value)
          response = NextResponse.next({ request })
          for (const { name, value, options } of cookiesToSet)
            response.cookies.set(name, value, applyCookieSecurity(applySessionMode(options, sessionMode), isHttps))
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value)
        },
      },
    },
  )

  // Do not run code between createServerClient and getClaims(): it refreshes the session.
  const { data } = await supabase.auth.getClaims()
  const isAuthenticated = Boolean(data?.claims)

  const { pathname, search } = request.nextUrl
  if (!isAuthenticated && !isPublicPath(pathname)) {
    const redirect = NextResponse.redirect(new URL(buildLoginRedirect(pathname, search), request.url))
    // Keep any refreshed/cleared auth cookies on the redirect response.
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie)
    for (const [key, value] of response.headers)
      if (key === 'cache-control' || key === 'expires' || key === 'pragma') redirect.headers.set(key, value)
    redirect.headers.set('Content-Security-Policy', csp)
    return redirect
  }

  response.headers.set('Content-Security-Policy', csp)
  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|sw.js|serwist/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|woff2?)$).*)',
  ],
}
