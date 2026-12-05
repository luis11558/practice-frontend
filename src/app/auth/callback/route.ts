import { NextResponse, type NextRequest } from 'next/server'
import { resolvePostAuthPath } from '@/lib/auth/post-auth'
import { createClient } from '@/lib/supabase/server'

/**
 * PKCE code exchange: Google (ADR-015), and the default Supabase email links (signup confirmation,
 * password recovery). The code verifier cookie only exists in the browser that started the flow, so a link
 * opened on another device fails here and lands on /login (the email is already confirmed by then).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const code = searchParams.get('code')
  const failure = NextResponse.redirect(new URL('/login?error=callbackFailed', request.url))
  if (!code) return failure

  try {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) return failure
  } catch {
    return failure
  }
  return NextResponse.redirect(new URL(resolvePostAuthPath(searchParams.get('next')), request.url))
}
