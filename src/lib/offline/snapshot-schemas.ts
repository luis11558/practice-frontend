import { z } from 'zod'

/** Shapes of the per-user snapshots the offline shell reads back. Anything that does not match is treated as "no data". */

export const practiceSnapshotSchema = z.object({
  instruments: z.array(z.object({ id: z.string(), name: z.string(), family: z.string(), isPrimary: z.boolean() })),
  defaultInstrumentId: z.string().nullable(),
  defaultMode: z.enum(['stopwatch', 'countdown']),
  defaultCountdownSeconds: z.number().int().min(60).max(43_200),
  keepScreenAwake: z.boolean(),
})

/** `settings` is repaired field by field with `parseMetronomeSettings` after this check. */
export const metronomeSnapshotSchema = z.object({ settings: z.unknown(), keepScreenAwake: z.boolean() })

export const tunerSnapshotSchema = z.object({
  a4Hz: z.number(),
  naming: z.enum(['english', 'latin']),
  keepScreenAwake: z.boolean(),
  instruments: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      isPrimary: z.boolean(),
      tunings: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          midiNotes: z.array(z.number().int().min(0).max(127)).max(12),
          isDefault: z.boolean(),
          custom: z.boolean(),
        }),
      ),
    }),
  ),
})

export const profileSnapshotSchema = z.object({ displayName: z.string().nullable(), nickname: z.string().nullable() })
