import { Play } from 'lucide-react'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { Logo } from '@/components/brand/logo'
import { Button } from '@/components/ui/button'
import { FRIENDS_HREF, MAIN_NAV, PRACTICE_HREF, TOOLS_NAV } from '@/config/navigation'
import { FriendsNavBadge } from '@/features/friends/components/friends-nav-badge'
import { LogoutButton } from '@/features/auth/components/logout-button'
import { NavLink } from './nav-link'

/** ≥1024px: 240px sidebar. 640–1023px: 72px rail (icons only, labels kept for assistive tech). Hidden on mobile. */
export async function Sidebar() {
  const t = await getTranslations('nav')

  return (
    <aside className="sticky top-0 hidden h-dvh w-18 shrink-0 flex-col gap-1 border-r border-border bg-surface px-3.5 py-5 sm:flex lg:w-60">
      <Link href="/" aria-label={t('home')} className="mb-4 rounded-lg px-1.5 py-1">
        <Logo showWordmark={false} className="justify-center lg:hidden" />
        <Logo className="hidden lg:flex" />
      </Link>

      <Button asChild className="mb-3 w-full">
        <Link href={PRACTICE_HREF}>
          <Play aria-hidden="true" fill="currentColor" />
          <span className="sr-only lg:not-sr-only">{t('practice')}</span>
        </Link>
      </Button>

      <nav aria-label={t('label')} className="flex flex-1 flex-col gap-1">
        <ul className="flex flex-col gap-1">
          {MAIN_NAV.map(({ href, labelKey, icon: Icon }) => (
            <li key={href}>
              <NavLink
                href={href}
                label={t(labelKey)}
                icon={<Icon className="size-5" />}
                variant="sidebar"
                badge={href === FRIENDS_HREF ? <FriendsNavBadge /> : undefined}
              />
            </li>
          ))}
        </ul>

        <hr className="my-2 border-border lg:hidden" />
        <p
          id="nav-tools-heading"
          className="hidden px-2.5 pt-4 pb-1.5 text-[11px] font-medium tracking-[0.08em] text-text-muted uppercase lg:block"
        >
          {t('tools')}
        </p>
        <ul aria-labelledby="nav-tools-heading" className="flex flex-col gap-1">
          {TOOLS_NAV.map(({ href, labelKey, icon: Icon }) => (
            <li key={href}>
              <NavLink href={href} label={t(labelKey)} icon={<Icon className="size-5" />} variant="sidebar" />
            </li>
          ))}
        </ul>
      </nav>

      <LogoutButton variant="ghost" responsiveLabel className="w-full justify-center lg:justify-start" />
    </aside>
  )
}
