'use client'

import { Monitor, Moon, Sun } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useTheme } from 'next-themes'
import { useSyncExternalStore } from 'react'
import { cn } from '@/lib/utils'

const OPTIONS = [
  { value: 'system', icon: Monitor, labelKey: 'themeSystem' },
  { value: 'light', icon: Sun, labelKey: 'themeLight' },
  { value: 'dark', icon: Moon, labelKey: 'themeDark' },
] as const

const subscribe = () => () => {}

type ThemeValue = (typeof OPTIONS)[number]['value']

/** `onChange` runs after the theme is applied (e.g. to persist `user_settings.theme`). */
export function ThemeToggle({ onChange }: { onChange?: (theme: ThemeValue) => void }) {
  const t = useTranslations('preferences')
  const { theme, setTheme } = useTheme()
  // next-themes only knows the stored theme on the client: avoid a hydration mismatch on aria-pressed.
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )

  return (
    <div role="group" aria-label={t('theme')} className="inline-flex gap-1 rounded-[10px] bg-surface-2 p-1">
      {OPTIONS.map(({ value, icon: Icon, labelKey }) => {
        const selected = mounted && theme === value
        return (
          <button
            key={value}
            type="button"
            aria-pressed={selected}
            onClick={() => {
              setTheme(value)
              onChange?.(value)
            }}
            className={cn(
              'flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-text-muted transition-colors duration-150 hover:text-foreground motion-reduce:transition-none',
              selected && 'bg-surface text-foreground shadow-card',
            )}
          >
            <Icon aria-hidden="true" className="size-4" />
            {t(labelKey)}
          </button>
        )
      })}
    </div>
  )
}
