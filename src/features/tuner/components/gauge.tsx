import { needleAngle, IN_TUNE_CENTS, type TuneState } from '@/lib/tuner/notes'
import { cn } from '@/lib/utils'

const CX = 150
const CY = 150
const R = 120

/** Point on the gauge circle; angle 0 is straight up, positive is clockwise. */
function point(angle: number, radius: number): [number, number] {
  const rad = (angle * Math.PI) / 180
  return [CX + radius * Math.sin(rad), CY - radius * Math.cos(rad)]
}

function arc(fromCents: number, toCents: number, radius: number): string {
  const [x1, y1] = point(needleAngle(fromCents), radius)
  const [x2, y2] = point(needleAngle(toCents), radius)
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
}

const TICKS = [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50]

/**
 * ±50 cents arc with a needle. Decorative (`aria-hidden`): the same reading is written as text next to it.
 * The needle eases with a CSS transition, which is switched off under `prefers-reduced-motion`.
 */
export function TunerGauge({
  cents,
  state,
  active,
}: {
  cents: number | null
  state: TuneState | null
  active: boolean
}) {
  const angle = needleAngle(cents ?? 0)
  return (
    <svg viewBox="0 0 300 170" role="presentation" aria-hidden="true" className="h-auto w-full max-w-sm">
      <path d={arc(-50, 50, R)} fill="none" stroke="var(--border)" strokeWidth="10" strokeLinecap="round" />
      <path d={arc(-IN_TUNE_CENTS, IN_TUNE_CENTS, R)} fill="none" stroke="var(--capri)" strokeWidth="10" />
      {TICKS.map((tick) => {
        const major = tick % 50 === 0
        const [x1, y1] = point(needleAngle(tick), R - 12)
        const [x2, y2] = point(needleAngle(tick), R - (major ? 26 : 20))
        return (
          <line
            key={tick}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="var(--text-muted)"
            strokeWidth={major ? 2 : 1}
            strokeLinecap="round"
          />
        )
      })}
      <text
        x={point(-60, R + 2)[0]}
        y={point(-60, R + 2)[1] + 16}
        textAnchor="middle"
        fontSize="13"
        fill="var(--text-muted)"
      >
        ♭
      </text>
      <text
        x={point(60, R + 2)[0]}
        y={point(60, R + 2)[1] + 16}
        textAnchor="middle"
        fontSize="13"
        fill="var(--text-muted)"
      >
        ♯
      </text>
      <g
        className={cn(
          'motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out',
          !active && 'opacity-30',
        )}
        style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${CX}px ${CY}px` }}
      >
        <line
          x1={CX}
          y1={CY}
          x2={CX}
          y2={CY - R + 30}
          stroke={state === 'in-tune' ? 'var(--capri-dark)' : state ? 'var(--warning)' : 'var(--text-muted)'}
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>
      <circle cx={CX} cy={CY} r="7" fill="var(--text)" />
    </svg>
  )
}
