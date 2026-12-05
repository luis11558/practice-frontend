import type { ReactNode } from 'react'

type EmptyStateProps = {
  icon: ReactNode
  title: string
  description: string
  hint?: string
  badge?: string
  children?: ReactNode
}

/** Honest placeholder for sections that are not built yet: states the purpose, shows no fake data. */
export function EmptyState({ icon, title, description, hint, badge, children }: EmptyStateProps) {
  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card sm:p-10">
      <div className="flex max-w-xl flex-col items-start gap-4">
        <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-capri-50 text-capri-dark">
          {icon}
        </span>
        {badge ? (
          <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-text-muted">{badge}</span>
        ) : null}
        <h1 className="text-2xl font-semibold text-balance">{title}</h1>
        <p className="text-base text-pretty text-text-muted">{description}</p>
        {hint ? <p className="text-sm text-pretty text-text-muted">{hint}</p> : null}
        {children}
      </div>
    </section>
  )
}
