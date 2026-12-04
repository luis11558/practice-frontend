'use client'

import { useTranslations } from 'next-intl'
import { TICKS_PER_BEAT, type Level, type Subdivision } from '@/lib/metronome/rules'
import { cn } from '@/lib/utils'
import type { BeatPosition } from '../hooks'

const RING: Record<Level, string> = {
  strong: 'border-[3px] border-capri',
  normal: 'border-2 border-border',
  soft: 'border-2 border-dashed border-text-muted',
  mute: 'border-2 border-border opacity-50',
}

/**
 * One button per beat: shows the accent and lights up on the current beat. Pressing it cycles the accent.
 * Lighting is a color change (and a small scale only when motion is allowed), so it works with reduced motion.
 */
export function BeatRow({
  accents,
  subdivision,
  position,
  onCycle,
}: {
  accents: readonly Level[]
  subdivision: Subdivision
  position: BeatPosition
  onCycle: (beat: number) => void
}) {
  const t = useTranslations('metronome')
  const perBeat = TICKS_PER_BEAT[subdivision]
  return (
    <div role="group" aria-label={t('beats.group')} className="flex flex-wrap justify-center gap-x-4 gap-y-3">
      {accents.map((level, beat) => {
        const active = position?.beat === beat
        return (
          <button
            key={beat}
            type="button"
            onClick={() => onCycle(beat)}
            aria-label={t('beats.item', { n: beat + 1, level: t(`levels.${level}`) })}
            data-active={active ? 'true' : undefined}
            className="flex min-h-11 min-w-11 flex-col items-center gap-2 rounded-[10px] px-1 text-xs text-text-muted outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden="true"
              className={cn(
                'block size-10 rounded-full bg-surface sm:size-11',
                RING[level],
                active && level !== 'mute' && 'bg-capri',
                active && 'motion-safe:scale-110 motion-safe:transition-transform motion-safe:duration-75',
              )}
            />
            {perBeat > 1 ? (
              <span aria-hidden="true" className="flex gap-1">
                {Array.from({ length: perBeat }, (_, sub) => (
                  <i
                    key={sub}
                    className={cn(
                      'block size-1.5 rounded-full bg-border',
                      active && position?.sub === sub && 'bg-capri-dark',
                    )}
                  />
                ))}
              </span>
            ) : null}
            <span aria-hidden="true">{t(`levels.${level}`)}</span>
          </button>
        )
      })}
    </div>
  )
}
