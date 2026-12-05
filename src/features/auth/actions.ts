'use server'

import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { mapAuthError } from '@/lib/auth/errors'
import { resolveOrigin } from '@/lib/auth/origin'
import { resolvePostAuthPath } from '@/lib/auth/post-auth'
import type { AuthFormState } from '@/lib/auth/state'
import { validateForgot, validateLogin, validateRegister, validateReset } from '@/lib/auth/validation'
import { getPublicEnv } from '@/lib/env'
import { createClient } from '@/lib/supabase/server'
import { SESSION_MODE_COOKIE, SESSION_MODE_VALUE } from '@/lib/supabase/session-mode'

function nextOf(form: FormData): string {
  const value = form.get('next')
  return resolvePostAuthPath(typeof value === 'string' ? value : null)
}

async function currentOrigin(): Promise<string | null> {
  return resolveOrigin(await headers())
}

/** `redirect()` throws a control-flow exception: call it outside `try`. */
export async function login(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const parsed = validateLogin(form)
  if (!parsed.ok) {
    return { status: 'error', fields: parsed.fields, values: { email: String(form.get('email') ?? '').trim() } }
  }
  const { email, password, remember } = parsed.data

  const cookieStore = await cookies()
  if (remember) cookieStore.delete(SESSION_MODE_COOKIE)
  else cookieStore.set(SESSION_MODE_COOKIE, SESSION_MODE_VALUE, { path: '/', sameSite: 'lax', httpOnly: true })

  let failure: AuthFormState | undefined
  try {
    const supabase = await createClient({ sessionMode: remember ? '' : SESSION_MODE_VALUE })
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) failure = { status: 'error', error: mapAuthError(error), values: { email } }
  } catch (error) {
    failure = { status: 'error', error: mapAuthError(error), values: { email } }
  }
  if (failure) return failure

  redirect(nextOf(form))
}

export async function register(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const parsed = validateRegister(form)
  const values = { email: String(form.get('email') ?? '').trim(), name: String(form.get('name') ?? '').trim() }
  if (!parsed.ok) return { status: 'error', fields: parsed.fields, values }
  const { name, email, password } = parsed.data

  const origin = await currentOrigin()
  const locale = (await cookies()).get('NEXT_LOCALE')?.value === 'en' ? 'en' : 'es'

  let sessionStarted = false
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        // `display_name` prefills onboarding step 1; `locale` is read by the `handle_new_user` trigger.
        data: { display_name: name, locale },
        ...(origin ? { emailRedirectTo: `${origin}/auth/callback` } : {}),
      },
    })
    // With email confirmation on, an already-registered address returns success with no session (no
    // enumeration). Should the provider ever answer `user_already_exists`, behave the same.
    if (error && error.code !== 'user_already_exists') {
      return { status: 'error', error: mapAuthError(error), values }
    }
    sessionStarted = Boolean(data?.session)
  } catch (error) {
    return { status: 'error', error: mapAuthError(error), values }
  }

  if (sessionStarted) redirect(nextOf(form)) // confirmations disabled (not the case in this project)
  return { status: 'sent', email }
}

export async function requestPasswordReset(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const parsed = validateForgot(form)
  if (!parsed.ok) {
    return { status: 'error', fields: parsed.fields, values: { email: String(form.get('email') ?? '').trim() } }
  }
  const { email } = parsed.data
  const origin = await currentOrigin()

  try {
    const supabase = await createClient()
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      ...(origin ? { redirectTo: `${origin}/auth/callback?next=%2Freset-password` } : {}),
    })
    // Unknown addresses succeed silently, and GoTrue only throttles real users: surfacing the rate limit would
    // reveal which emails are registered, so it is reported as `sent` too. Only transport errors are surfaced.
    if (error && mapAuthError(error) === 'network') {
      return { status: 'error', error: 'network', values: { email } }
    }
  } catch (error) {
    return { status: 'error', error: mapAuthError(error), values: { email } }
  }
  return { status: 'sent', email }
}

export async function resetPassword(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const parsed = validateReset(form)
  if (!parsed.ok) return { status: 'error', fields: parsed.fields }

  try {
    const supabase = await createClient()
    // Identity is verified (JWKS), not just read from the cookie.
    const { data } = await supabase.auth.getClaims()
    if (!data?.claims) return { status: 'error', error: 'invalidLink' }
    const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
    if (error) return { status: 'error', error: mapAuthError(error) }
  } catch (error) {
    return { status: 'error', error: mapAuthError(error) }
  }
  redirect('/')
}

/** Google sign-in (ADR-015): only reachable with `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=true`. */
export async function signInWithGoogle(form: FormData): Promise<void> {
  if (!getPublicEnv().NEXT_PUBLIC_AUTH_GOOGLE_ENABLED) redirect('/login?error=googleDisabled')
  const origin = await currentOrigin()
  if (!origin) redirect('/login?error=generic')

  let target = '/login?error=generic'
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextOf(form))}` },
    })
    target = error ? `/login?error=${mapAuthError(error)}` : (data.url ?? target)
  } catch {
    target = '/login?error=network'
  }
  redirect(target)
}

export async function logout(): Promise<void> {
  try {
    const supabase = await createClient()
    // Local scope: signs out this device only. The offline data of this account (IndexedDB, query cache, active
    // practice, worker caches) is wiped by `LogoutForm` in the browser before this action runs.
    await supabase.auth.signOut({ scope: 'local' })
  } catch {
    // supabase-js clears the local session even when the revoke call fails; we still land on /login.
  }
  ;(await cookies()).delete(SESSION_MODE_COOKIE)
  redirect('/login')
}
