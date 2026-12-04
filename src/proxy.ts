import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { buildLoginRedirect, isPublicPath } from '@/lib/auth/routes'
import { getPublicEnv, getServerEnv } from '@/lib/env'
import { resolveServerSupabaseUrl, SUPABASE_AUTH_COOKIE_NAME } from '@/lib/supabase/config'

/**
 * Next 16 `proxy` (successor of `middleware`): refreshes the Supabase session cookie with
 * `getClaims()` (local JWKS verification) and redirects anonymous users away from `(app)` routes.
 */
export async function proxy(request: NextRequest) {
  const publicEnv = getPublicEnv()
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
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options)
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
    return redirect
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|woff2?)$).*)',
  ],
}
