import { NextResponse, type NextRequest } from 'next/server'
import { parseConfirmParams } from '@/lib/auth/confirm'
import { createClient } from '@/lib/supabase/server'

/**
 * Email links (signup, recovery, email change): `?token_hash=…&type=…&next=…` → `verifyOtp` → redirect.
 * Works from any device (no PKCE verifier needed). `next` is sanitised in `parseConfirmParams`.
 */
export async function GET(request: NextRequest) {
  const params = parseConfirmParams(request.nextUrl.searchParams)
  if (!params) return NextResponse.redirect(new URL('/login?error=invalidLink', request.url))

  try {
    const supabase = await createClient()
    const { error } = await supabase.auth.verifyOtp({ token_hash: params.tokenHash, type: params.type })
    if (!error) return NextResponse.redirect(new URL(params.next, request.url))
  } catch {
    // fall through to the generic invalid-link state
  }
  const retry = params.type === 'recovery' ? '/forgot-password' : '/login'
  return NextResponse.redirect(new URL(`${retry}?error=invalidLink`, request.url))
}
