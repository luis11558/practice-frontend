import { getTranslations } from 'next-intl/server'
import { Button } from '@/components/ui/button'
import { getPublicEnv } from '@/lib/env'
import { signInWithGoogle } from '../actions'

/** ADR-015: renders nothing unless `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED` is on. */
export async function GoogleButton({ next, mode }: { next: string; mode: 'login' | 'register' }) {
  if (!getPublicEnv().NEXT_PUBLIC_AUTH_GOOGLE_ENABLED) return null
  const t = await getTranslations('auth')

  return (
    <>
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next} />
        <Button type="submit" variant="outline" size="lg" className="w-full">
          {mode === 'login' ? t('login.google') : t('register.google')}
        </Button>
      </form>
      <div className="flex items-center gap-3 text-xs text-text-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />
        {t('login.or')}
        <span className="h-px flex-1 bg-border" />
      </div>
    </>
  )
}
