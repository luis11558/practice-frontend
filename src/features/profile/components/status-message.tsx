import { AlertCircle, Check } from 'lucide-react'

export type Status = { kind: 'success' | 'error'; text: string } | null

/** Live region for save results. Status is conveyed by icon + text, never by color alone. */
export function StatusMessage({ status }: { status: Status }) {
  return (
    <div aria-live="polite" className="min-h-5">
      {status ? (
        status.kind === 'error' ? (
          <p role="alert" className="flex items-start gap-2 text-sm text-foreground">
            <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger" />
            {status.text}
          </p>
        ) : (
          <p role="status" className="flex items-start gap-2 text-sm text-foreground">
            <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
            {status.text}
          </p>
        )
      ) : null}
    </div>
  )
}
