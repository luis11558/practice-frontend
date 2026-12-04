import { getTranslations } from 'next-intl/server'
import { FRIENDS_HREF, MAIN_NAV } from '@/config/navigation'
import { FriendsNavBadge } from '@/features/friends/components/friends-nav-badge'
import { NavLink } from './nav-link'
import { PracticeFab } from './practice-fab'

/** <640px: 4 destinations (64px + safe area) with the FAB centred and raised between them. */
export async function BottomNav() {
  const t = await getTranslations('nav')
  const [home, stats, friends, profile] = MAIN_NAV

  const items = [home, stats, 'fab', friends, profile] as const

  return (
    <nav
      aria-label={t('label')}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] sm:hidden"
    >
      <ul className="grid h-16 grid-cols-[1fr_1fr_5rem_1fr_1fr] items-start pt-2">
        {items.map((item) =>
          item === 'fab' ? (
            <li key="fab">
              <PracticeFab placement="dock" />
            </li>
          ) : item ? (
            <li key={item.href} className="flex justify-center">
              <NavLink
                href={item.href}
                label={t(item.labelKey)}
                icon={<item.icon className="size-5" />}
                variant="tab"
                badge={item.href === FRIENDS_HREF ? <FriendsNavBadge /> : undefined}
              />
            </li>
          ) : null,
        )}
      </ul>
    </nav>
  )
}
