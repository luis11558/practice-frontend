import type { Mood } from '@/lib/practice/session'

// Mouth shapes of the Bitácora mockup (02-resumen): same face, six expressions.
const MOUTH: Record<Mood, string> = {
  excellent: 'M8 14c1 1.6 2.4 2.4 4 2.4s3-.8 4-2.4',
  motivated: 'M8 14.5c1.2 1.2 2.5 1.8 4 1.8s2.8-.6 4-1.8',
  calm: 'M8.5 15c1 .6 2.2.9 3.5.9s2.5-.3 3.5-.9',
  normal: 'M8.5 15.2h7',
  frustrated: 'M8.5 16.4c1-1.2 2.2-1.8 3.5-1.8s2.5.6 3.5 1.8',
  tired: 'M9 15.6c1 .5 2 .6 3 .6',
}

export function MoodFace({ mood, className }: { mood: Mood; className?: string }) {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="9" cy="10" r=".9" fill="currentColor" />
      <circle cx="15" cy="10" r=".9" fill="currentColor" />
      <path d={MOUTH[mood]} />
    </svg>
  )
}
