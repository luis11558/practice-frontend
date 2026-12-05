'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { isNavItemActive } from '@/config/navigation'
import { cn } from '@/lib/utils'

type NavLinkProps = {
  href: string
  label: string
  icon: ReactNode
  /** `sidebar`: row (label hidden on the tablet rail). `tab`: stacked icon + label for the bottom nav. */
  variant: 'sidebar' | 'tab'
  /** Optional counter (e.g. pending friend requests), positioned over the item. Brings its own accessible text. */
  badge?: ReactNode | undefined
}

export function NavLink({ href, label, icon, variant, badge }: NavLinkProps) {
  const pathname = usePathname()
  const active = isNavItemActive(pathname, href)

  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative flex min-h-11 items-center rounded-lg text-text-muted transition-colors duration-150 hover:text-foreground motion-reduce:transition-none',
        variant === 'sidebar' && 'justify-center gap-3 px-2.5 text-sm hover:bg-surface-2 lg:justify-start',
        variant === 'tab' && 'min-w-11 flex-col justify-center gap-0.5 text-[11px]',
        active && 'font-semibold text-foreground',
        active && variant === 'sidebar' && 'bg-capri-50',
        active && variant === 'tab' && 'text-capri-dark',
      )}
    >
      <span aria-hidden="true" className={cn('flex', active && 'text-capri-dark')}>
        {icon}
      </span>
      <span className={cn(variant === 'sidebar' && 'sr-only lg:not-sr-only')}>{label}</span>
      {badge ? (
        <span
          className={cn(
            'absolute',
            variant === 'tab' && 'top-0 left-1/2 ml-1.5',
            variant === 'sidebar' && 'top-0.5 left-7 lg:top-1/2 lg:right-2.5 lg:left-auto lg:-translate-y-1/2',
          )}
        >
          {badge}
        </span>
      ) : null}
    </Link>
  )
}
