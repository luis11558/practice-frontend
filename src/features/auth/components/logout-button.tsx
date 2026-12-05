import { getTranslations } from 'next-intl/server'
import { logout } from '../actions'
import { LogoutForm } from './logout-form'

/** Sign-out form (Server Action behind a client wrapper that wipes the device's offline data first). */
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
    <LogoutForm
      action={logout}
      label={t('logout')}
      variant={variant}
      className={className}
      responsiveLabel={responsiveLabel}
    />
  )
}
