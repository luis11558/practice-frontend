import type { AuthErrorKey } from './errors'
import type { FieldErrors } from './validation'

/** Result of an auth Server Action, consumed with `useActionState`. Never carries passwords. */
export type AuthFormState =
  | { status: 'idle' }
  | {
      status: 'error'
      error?: AuthErrorKey
      fields?: FieldErrors
      /** Non-secret values to refill the form (React resets uncontrolled inputs after an action). */
      values?: { email?: string; name?: string }
    }
  | { status: 'sent'; email: string }

export const IDLE: AuthFormState = { status: 'idle' }
