import { cn } from '@/lib/utils'

/** Isotype: open progress ring + "P" whose stem leans like a metronome pendulum. */
export function LogoMark({ className, size = 26 }: { className?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <path d="M16 3a13 13 0 1 1-9.2 22.2" fill="none" stroke="var(--capri)" strokeWidth="3.2" strokeLinecap="round" />
      <path
        d="M12.5 25 15.5 8h4.2a4.6 4.6 0 0 1 0 9.2h-5.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Mark + wordmark ("PRACTICE", semibold, +6% tracking, uppercase). */
export function Logo({ className, showWordmark = true }: { className?: string; showWordmark?: boolean }) {
  return (
    <span className={cn('flex items-center gap-2.5 text-foreground', className)}>
      <LogoMark />
      <span className={cn('text-sm font-semibold tracking-[0.08em] uppercase', !showWordmark && 'sr-only')}>
        PRACTICE
      </span>
    </span>
  )
}
