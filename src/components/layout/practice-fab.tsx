import { Play } from 'lucide-react'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { PRACTICE_HREF } from '@/config/navigation'
import { cn } from '@/lib/utils'

type PracticeFabProps = {
  /** `floating`: bottom-right on tablet/desktop. `dock`: centred and raised inside the mobile bottom nav. */
  placement: 'floating' | 'dock'
}

/** Persistent entry point to /practice. Shows the live timer once an active session exists (later phase). */
export async function PracticeFab({ placement }: PracticeFabProps) {
  const t = await getTranslations('nav')

  return (
    <Link
      href={PRACTICE_HREF}
      aria-label={t('startPractice')}
      className={cn(
        'grid size-16 place-items-center rounded-full bg-primary text-primary-foreground shadow-fab transition-[background-color,transform] duration-150 ease-(--ease) hover:bg-capri-300 active:scale-95 active:bg-capri-600 motion-reduce:transition-none motion-reduce:active:scale-100',
        placement === 'floating' && 'fixed right-7 bottom-7 z-40 max-sm:hidden',
        placement === 'dock' && 'mx-auto -mt-7 border-4 border-background',
      )}
    >
      <Play aria-hidden="true" fill="currentColor" className="size-6" />
    </Link>
  )
}
