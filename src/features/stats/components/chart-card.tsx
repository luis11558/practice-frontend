import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { deltaTone, type DeltaTone } from '@/lib/stats/rules'
import { cn } from '@/lib/utils'

/** A titled card; the heading labels the region so assistive technology can jump between sections. */
export function ChartCard({
  title,
  action,
  className,
  children,
}: {
  title: string
  action?: ReactNode
  className?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className={cn('rounded-card border border-border bg-surface p-4 shadow-card sm:p-5', className)}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-sm font-semibold text-text">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

const TONE_CLASS: Record<DeltaTone, string> = {
  up: 'text-success',
  down: 'text-danger',
  flat: 'text-text-muted',
}

/** Direction is always an icon plus a signed text, never colour alone. */
export function DeltaText({ value, children }: { value: number | null; children: ReactNode }) {
  const tone = deltaTone(value)
  const Icon = tone === 'up' ? ArrowUpRight : tone === 'down' ? ArrowDownRight : ArrowRight
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-medium', TONE_CLASS[tone])}>
      <Icon aria-hidden="true" className="size-3.5" />
      {children}
    </span>
  )
}
