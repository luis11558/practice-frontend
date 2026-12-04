import { describe, expect, it } from 'vitest'
import { evaluatePassword } from './password'

describe('evaluatePassword', () => {
  it('passes every rule for a strong password', () => {
    expect(evaluatePassword('practica2026x')).toEqual({
      minLength: true,
      letterAndNumber: true,
      notCommon: true,
      valid: true,
    })
  })

  it('requires 8 characters', () => {
    const result = evaluatePassword('abc12')
    expect(result.minLength).toBe(false)
    expect(result.valid).toBe(false)
  })

  it('accepts exactly 8 characters', () => {
    expect(evaluatePassword('abcdef12').minLength).toBe(true)
  })

  it.each(['abcdefghij', '1234567890'])('requires a letter and a number (%s)', (pw) => {
    expect(evaluatePassword(pw).letterAndNumber).toBe(false)
  })

  it('counts accented letters as letters', () => {
    expect(evaluatePassword('contraseña1').letterAndNumber).toBe(true)
  })

  it.each(['password1', 'Password1', 'qwerty123', 'abc12345', 'contraseña1'])(
    'rejects the common password %s',
    (pw) => {
      const result = evaluatePassword(pw)
      expect(result.notCommon).toBe(false)
      expect(result.valid).toBe(false)
    },
  )

  it('does not call an empty password valid', () => {
    expect(evaluatePassword('')).toEqual({ minLength: false, letterAndNumber: false, notCommon: false, valid: false })
  })
})
