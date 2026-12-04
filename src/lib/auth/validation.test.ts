import { describe, expect, it } from 'vitest'
import { validateForgot, validateLogin, validateRegister, validateReset } from './validation'

const form = (entries: Record<string, string>) => {
  const data = new FormData()
  for (const [k, v] of Object.entries(entries)) data.set(k, v)
  return data
}

describe('validateLogin', () => {
  it('trims the email and reads the remember flag', () => {
    const r = validateLogin(form({ email: '  A@b.co ', password: 'x', remember: 'on' }))
    expect(r).toEqual({ ok: true, data: { email: 'a@b.co', password: 'x', remember: true } })
  })

  it('treats a missing remember checkbox as false', () => {
    const r = validateLogin(form({ email: 'a@b.co', password: 'x' }))
    expect(r.ok && r.data.remember).toBe(false)
  })

  it('reports required and invalid fields', () => {
    expect(validateLogin(form({ email: '', password: '' }))).toEqual({
      ok: false,
      fields: { email: 'required', password: 'required' },
    })
    expect(validateLogin(form({ email: 'nope', password: 'x' }))).toEqual({
      ok: false,
      fields: { email: 'invalidEmail' },
    })
  })

  it('does not apply password strength rules to login', () => {
    expect(validateLogin(form({ email: 'a@b.co', password: '1' })).ok).toBe(true)
  })
})

describe('validateRegister', () => {
  const valid = { name: ' Luis ', email: 'l@b.co', password: 'practica2026x', terms: 'on' }

  it('accepts a valid form and trims the name', () => {
    expect(validateRegister(form(valid))).toEqual({
      ok: true,
      data: { name: 'Luis', email: 'l@b.co', password: 'practica2026x' },
    })
  })

  it('requires the terms checkbox', () => {
    expect(validateRegister(form({ ...valid, terms: '' }))).toEqual({ ok: false, fields: { terms: 'termsRequired' } })
  })

  it('requires a name of at most 80 characters', () => {
    expect(validateRegister(form({ ...valid, name: '  ' }))).toMatchObject({ ok: false, fields: { name: 'required' } })
    expect(validateRegister(form({ ...valid, name: 'a'.repeat(81) }))).toMatchObject({
      ok: false,
      fields: { name: 'nameTooLong' },
    })
  })

  it.each([
    ['abc12', 'passwordTooShort'],
    ['abcdefghij', 'passwordNeedsLetterAndNumber'],
    ['password1', 'passwordCommon'],
    ['', 'required'],
  ])('rejects password %j with %s', (password, code) => {
    expect(validateRegister(form({ ...valid, password }))).toEqual({ ok: false, fields: { password: code } })
  })
})

describe('validateForgot', () => {
  it('validates the email', () => {
    expect(validateForgot(form({ email: 'a@b.co' }))).toEqual({ ok: true, data: { email: 'a@b.co' } })
    expect(validateForgot(form({ email: 'x' }))).toEqual({ ok: false, fields: { email: 'invalidEmail' } })
  })
})

describe('validateReset', () => {
  it('requires a valid, confirmed password', () => {
    expect(validateReset(form({ password: 'practica2026x', confirm: 'practica2026x' }))).toEqual({
      ok: true,
      data: { password: 'practica2026x' },
    })
    expect(validateReset(form({ password: 'practica2026x', confirm: 'other' }))).toEqual({
      ok: false,
      fields: { confirm: 'passwordsMismatch' },
    })
    expect(validateReset(form({ password: 'short1', confirm: 'short1' }))).toEqual({
      ok: false,
      fields: { password: 'passwordTooShort' },
    })
  })
})
