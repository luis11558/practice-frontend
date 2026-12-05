// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it } from 'vitest'
import es from '@/messages/es.json'
import { PasswordChecklist } from './password-checklist'
import { PasswordInput } from './password-input'

const wrap = (ui: React.ReactNode) => (
  <NextIntlClientProvider locale="es" messages={es}>
    {ui}
  </NextIntlClientProvider>
)

describe('PasswordInput', () => {
  it('toggles visibility with an accessible, pressed-state button', () => {
    render(wrap(<PasswordInput aria-label="pw" />))
    const input = screen.getByLabelText('pw') as HTMLInputElement
    expect(input.type).toBe('password')

    fireEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }))
    expect(input.type).toBe('text')
    expect(screen.getByRole('button', { name: 'Ocultar contraseña' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('reports value changes', () => {
    let seen = ''
    render(wrap(<PasswordInput aria-label="pw" onValueChange={(v) => (seen = v)} />))
    fireEvent.change(screen.getByLabelText('pw'), { target: { value: 'abc' } })
    expect(seen).toBe('abc')
  })
})

describe('PasswordChecklist', () => {
  const pending = () => screen.getAllByText('pendiente').length
  const met = () => screen.queryAllByText('cumplido').length

  it('starts with every rule pending', () => {
    render(wrap(<PasswordChecklist id="c" password="" />))
    expect(pending()).toBe(3)
    expect(met()).toBe(0)
  })

  it('updates live as the password improves', () => {
    const { rerender } = render(wrap(<PasswordChecklist id="c" password="abcdefgh" />))
    expect(met()).toBe(2) // length + not common; still needs a number
    rerender(wrap(<PasswordChecklist id="c" password="abcdefg1x" />))
    expect(met()).toBe(3)
    expect(screen.queryAllByText('pendiente')).toHaveLength(0)
  })
})
