import type { PracticeInstrument } from '@/lib/practice/instruments'

/** Native select: best keyboard, screen-reader and mobile behaviour, and a 44px target. */
export function InstrumentSelect({
  id,
  instruments,
  value,
  onChange,
  className,
}: {
  id: string
  instruments: readonly PracticeInstrument[]
  value: string
  onChange: (id: string) => void
  className?: string
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={
        className ??
        'h-11 w-full rounded-[10px] border border-border bg-surface px-3 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring'
      }
    >
      {instruments.map((instrument) => (
        <option key={instrument.id} value={instrument.id}>
          {instrument.name}
        </option>
      ))}
    </select>
  )
}
