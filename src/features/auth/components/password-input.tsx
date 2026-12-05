'use client'

import { Eye, EyeOff, Lock } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState, type ComponentProps } from 'react'
import { Input } from '@/components/ui/input'

type Props = Omit<ComponentProps<'input'>, 'type'> & {
  /** Reports the current value (used by the register checklist). */
  onValueChange?: (value: string) => void
}

/** Password field with a show/hide toggle (44px target, announced state via aria-pressed). */
export function PasswordInput({ onValueChange, onChange, ...props }: Props) {
  const t = useTranslations('auth.fields')
  const [visible, setVisible] = useState(false)

  return (
    <div className="relative flex items-center">
      <Lock aria-hidden="true" className="pointer-events-none absolute left-3 size-5 text-text-muted" />
      <Input
        {...props}
        type={visible ? 'text' : 'password'}
        autoCapitalize="none"
        spellCheck={false}
        className="pr-12 pl-10"
        onChange={(event) => {
          onChange?.(event)
          onValueChange?.(event.target.value)
        }}
      />
      <button
        type="button"
        aria-label={visible ? t('hidePassword') : t('showPassword')}
        aria-pressed={visible}
        onClick={() => setVisible((v) => !v)}
        className="absolute right-0.5 grid size-10 place-items-center rounded-lg text-text-muted outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        {visible ? <EyeOff aria-hidden="true" className="size-5" /> : <Eye aria-hidden="true" className="size-5" />}
      </button>
    </div>
  )
}
