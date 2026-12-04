const RADIUS = 155
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/** Decorative progress ring (the readable time is the text inside). No CSS transition: nothing to reduce. */
export function TimerRing({ progress, reached }: { progress: number; reached: boolean }) {
  const clamped = Math.min(1, Math.max(0, progress))
  return (
    <svg viewBox="0 0 330 330" aria-hidden="true" className="absolute inset-0 size-full">
      <circle cx="165" cy="165" r={RADIUS} fill="none" strokeWidth="10" className="stroke-surface-2" />
      <circle
        cx="165"
        cy="165"
        r={RADIUS}
        fill="none"
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={`${CIRCUMFERENCE * clamped} ${CIRCUMFERENCE}`}
        transform="rotate(-90 165 165)"
        className={reached ? 'stroke-success' : 'stroke-capri'}
      />
    </svg>
  )
}
