import { cn } from '@/lib/utils'

/** A group of toggle buttons where one is pressed (`aria-pressed`). 44px targets. */
export function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T | null
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex flex-wrap gap-2', className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'min-h-11 min-w-11 rounded-[10px] border border-border bg-surface px-3.5 text-sm font-medium text-foreground transition-colors duration-150 outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
            value === option.value && 'border-capri bg-capri-50 font-semibold',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
