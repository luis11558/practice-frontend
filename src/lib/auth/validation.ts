import { evaluatePassword } from './password'

export type FieldErrorKey =
  | 'required'
  | 'invalidEmail'
  | 'nameTooLong'
  | 'passwordTooShort'
  | 'passwordNeedsLetterAndNumber'
  | 'passwordCommon'
  | 'passwordsMismatch'
  | 'termsRequired'

export type FieldErrors = Partial<Record<string, FieldErrorKey>>
export type Validation<T> = { ok: true; data: T } | { ok: false; fields: FieldErrors }

export const NAME_MAX_LENGTH = 80
const EMAIL_MAX_LENGTH = 254
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function text(form: FormData, key: string): string {
  const value = form.get(key)
  return typeof value === 'string' ? value : ''
}

function checkbox(form: FormData, key: string): boolean {
  return form.get(key) === 'on'
}

function emailError(email: string): FieldErrorKey | undefined {
  if (!email) return 'required'
  if (email.length > EMAIL_MAX_LENGTH || !EMAIL_RE.test(email)) return 'invalidEmail'
  return undefined
}

function passwordError(password: string): FieldErrorKey | undefined {
  if (!password) return 'required'
  const checks = evaluatePassword(password)
  if (!checks.minLength) return 'passwordTooShort'
  if (!checks.letterAndNumber) return 'passwordNeedsLetterAndNumber'
  if (!checks.notCommon) return 'passwordCommon'
  return undefined
}

function collect(entries: [string, FieldErrorKey | undefined][]): FieldErrors {
  const fields: FieldErrors = {}
  for (const [key, error] of entries) if (error) fields[key] = error
  return fields
}

export function validateLogin(form: FormData): Validation<{ email: string; password: string; remember: boolean }> {
  const email = text(form, 'email').trim().toLowerCase()
  const password = text(form, 'password')
  const fields = collect([
    ['email', emailError(email)],
    ['password', password ? undefined : 'required'],
  ])
  if (Object.keys(fields).length) return { ok: false, fields }
  return { ok: true, data: { email, password, remember: checkbox(form, 'remember') } }
}

export function validateRegister(form: FormData): Validation<{ name: string; email: string; password: string }> {
  const name = text(form, 'name').trim()
  const email = text(form, 'email').trim().toLowerCase()
  const password = text(form, 'password')
  const fields = collect([
    ['name', !name ? 'required' : name.length > NAME_MAX_LENGTH ? 'nameTooLong' : undefined],
    ['email', emailError(email)],
    ['password', passwordError(password)],
    ['terms', checkbox(form, 'terms') ? undefined : 'termsRequired'],
  ])
  if (Object.keys(fields).length) return { ok: false, fields }
  return { ok: true, data: { name, email, password } }
}

export function validateForgot(form: FormData): Validation<{ email: string }> {
  const email = text(form, 'email').trim().toLowerCase()
  const error = emailError(email)
  return error ? { ok: false, fields: { email: error } } : { ok: true, data: { email } }
}

export function validateReset(form: FormData): Validation<{ password: string }> {
  const password = text(form, 'password')
  const confirm = text(form, 'confirm')
  const fields = collect([
    ['password', passwordError(password)],
    ['confirm', confirm !== password ? 'passwordsMismatch' : undefined],
  ])
  if (Object.keys(fields).length) return { ok: false, fields }
  return { ok: true, data: { password } }
}
