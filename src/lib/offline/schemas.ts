import { z } from 'zod'
import { MOODS } from '@/lib/practice/session'

/** Same bounds as the backend `SessionCreate` (schemas.py): a payload the API would reject is never queued. */
const isoInstant = z.iso.datetime({ offset: true })
const text = (max: number) =>
  z
    .string()
    .max(max)
    .refine((v) => !v.includes('\u0000'), 'NUL is not allowed')

export const createBodySchema = z
  .object({
    client_id: z.uuid(),
    instrument_id: z.uuid(),
    mode: z.enum(['stopwatch', 'countdown']),
    source: z.enum(['timer', 'manual']),
    started_at: isoInstant,
    ended_at: isoInstant.optional(),
    measured_seconds: z.number().int().min(0).max(172_800).optional(),
    duration_seconds: z.number().int().min(1).max(86_400),
    target_duration_seconds: z.number().int().min(60).max(43_200).optional(),
    title: text(120).optional(),
    description: text(500).optional(),
    notes: text(5000).optional(),
    mood: z.enum(MOODS).optional(),
    focus_score: z.number().int().min(1).max(5).optional(),
    timezone: z.string().min(1).max(64).optional(),
  })
  .strict()

export type CreateBody = z.infer<typeof createBodySchema>

/** Editable fields of `PATCH /v1/sessions/{id}` (backend `SessionPatch`); `null` clears an optional field. */
export const sessionChangesSchema = z
  .object({
    instrument_id: z.uuid(),
    duration_seconds: z.number().int().min(1).max(86_400),
    title: text(120).nullable(),
    description: text(500).nullable(),
    notes: text(5000).nullable(),
    mood: z.enum(MOODS).nullable(),
    focus_score: z.number().int().min(1).max(5).nullable(),
  })
  .partial()
  .strict()
  .refine((changes) => Object.keys(changes).length > 0, 'at least one change is required')

export const updatePayloadSchema = z.object({
  sessionId: z.uuid(),
  /** The `version` (ETag) the edit was made against; sent as `If-Match`. */
  version: z.number().int().min(1),
  changes: sessionChangesSchema,
})

export type UpdatePayload = z.infer<typeof updatePayloadSchema>

export const outboxErrorSchema = z.object({ code: z.string().max(80), message: z.string().max(300) })
export type OutboxError = z.infer<typeof outboxErrorSchema>

/** What the sync endpoint answers (backend `SessionSyncResponse`). Anything else is treated as a transport failure. */
export const syncResponseSchema = z.object({
  results: z.array(
    z.object({
      index: z.number().int().min(0),
      client_id: z.uuid().nullable(),
      status: z.enum(['created', 'duplicate', 'rejected']),
      error: z
        .object({ code: z.string(), message: z.string(), fields: z.array(z.string()).optional() })
        .nullable()
        .optional(),
    }),
  ),
})

export type SyncResponse = z.infer<typeof syncResponseSchema>
