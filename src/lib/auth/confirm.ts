import type { EmailOtpType } from '@supabase/supabase-js'
import { resolvePostAuthPath } from './post-auth'

const OTP_TYPES: readonly EmailOtpType[] = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email']

export const RESET_PASSWORD_PATH = '/reset-password'

export type ConfirmParams = { tokenHash: string; type: EmailOtpType; next: string }

/** Parses `/auth/confirm?token_hash=…&type=…&next=…`. Returns null when the link is malformed. */
export function parseConfirmParams(params: URLSearchParams): ConfirmParams | null {
  const tokenHash = params.get('token_hash')
  const type = OTP_TYPES.find((t) => t === params.get('type'))
  if (!tokenHash || !type) return null
  // A recovery link always ends on the reset form, never on an arbitrary `next`.
  const next = type === 'recovery' ? RESET_PASSWORD_PATH : resolvePostAuthPath(params.get('next'))
  return { tokenHash, type, next }
}
