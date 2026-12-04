import { LogOut } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { logout } from '../actions'

/** Sign-out form (Server Action). `iconOnly` keeps the label for assistive tech (sidebar rail). */
export async function LogoutButton({
  variant = 'outline',
  className,
  responsiveLabel = false,
}: {
  variant?: 'outline' | 'ghost'
  className?: string
  /** Icon-only below `lg`, label from `lg` up (sidebar). */
  responsiveLabel?: boolean
}) {
  const t = await getTranslations('auth')
  return (
    <form action={logout}>
      <Button type="submit" variant={variant} className={cn(className)}>
        <LogOut aria-hidden="true" />
        <span className={cn(responsiveLabel && 'sr-only lg:not-sr-only')}>{t('logout')}</span>
      </Button>
    </form>
  )
}
