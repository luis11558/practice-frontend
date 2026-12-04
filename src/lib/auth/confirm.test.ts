import { describe, expect, it } from 'vitest'
import { parseConfirmParams } from './confirm'

const p = (q: string) => new URLSearchParams(q)

describe('parseConfirmParams', () => {
  it('accepts token_hash with a known type', () => {
    expect(parseConfirmParams(p('token_hash=abc&type=email&next=/stats'))).toEqual({
      tokenHash: 'abc',
      type: 'email',
      next: '/stats',
    })
  })

  it('sends recovery to /reset-password regardless of next', () => {
    expect(parseConfirmParams(p('token_hash=abc&type=recovery&next=/stats'))).toMatchObject({
      type: 'recovery',
      next: '/reset-password',
    })
  })

  it('sanitises next', () => {
    expect(parseConfirmParams(p('token_hash=abc&type=signup&next=//evil.com'))).toMatchObject({ next: '/' })
  })

  it.each(['', 'token_hash=abc', 'type=email', 'token_hash=abc&type=sms', 'token_hash=&type=email'])(
    'rejects %j',
    (query) => {
      expect(parseConfirmParams(p(query))).toBeNull()
    },
  )
})
