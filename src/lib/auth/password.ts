/**
 * Client-side password feedback (UX only). The server (Supabase Auth, `password_requirements = letters_digits`,
 * minimum 8) is the authority and re-validates everything.
 */
export const PASSWORD_MIN_LENGTH = 8

/** Short denylist of the passwords people reach for first (lowercase). Not a substitute for server checks. */
const COMMON_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  '123123123',
  '11111111',
  '00000000',
  'abc12345',
  'abcd1234',
  'abcdefg1',
  'asdfghjk',
  'asdf1234',
  'iloveyou',
  'iloveyou1',
  'letmein1',
  'monkey123',
  'dragon123',
  'football1',
  'baseball1',
  'welcome1',
  'welcome123',
  'admin123',
  'admin1234',
  'passw0rd',
  'password',
  'password1',
  'password12',
  'password123',
  'password1234',
  'qwerty123',
  'qwerty1234',
  'qwertyuiop',
  'qwerty12',
  'contraseña',
  'contraseña1',
  'contraseña12',
  'contraseña123',
  'contrasena1',
  'contrasena123',
  'practice1',
  'practice123',
  'practica1',
  'practica123',
  'musica123',
  'te amo 123',
  'teamo1234',
  'colombia1',
  'colombia123',
  'mexico123',
  'bienvenido1',
  'bienvenido123',
])

export type PasswordChecks = {
  minLength: boolean
  letterAndNumber: boolean
  notCommon: boolean
  valid: boolean
}

export function evaluatePassword(password: string): PasswordChecks {
  const minLength = password.length >= PASSWORD_MIN_LENGTH
  const letterAndNumber = /\p{L}/u.test(password) && /\p{N}/u.test(password)
  const notCommon = password.length > 0 && !COMMON_PASSWORDS.has(password.toLowerCase())
  return { minLength, letterAndNumber, notCommon, valid: minLength && letterAndNumber && notCommon }
}
