import { z } from 'zod'

/** Treats unset and empty strings the same way, so `.env` templates can leave values blank. */
const blankToUndefined = (value: unknown) => (value === '' ? undefined : value)

const booleanFlag = z.preprocess(
  (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value),
  z.union([z.undefined(), z.literal(['', 'true', '1', 'false', '0'])]).transform((v) => v === 'true' || v === '1'),
)

const optionalUrl = z.preprocess(blankToUndefined, z.url().optional())

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  NEXT_PUBLIC_API_URL: z.url(),
  /** ADR-015: the Google button only shows with this flag on (and the provider configured). */
  NEXT_PUBLIC_AUTH_GOOGLE_ENABLED: booleanFlag,
})

const serverSchema = z.object({
  /** URL the Next server uses to reach Supabase from inside Docker (the browser uses the public URL). */
  SUPABASE_INTERNAL_URL: optionalUrl,
  /** URL the Next server uses to reach the API from inside Docker. */
  API_INTERNAL_URL: optionalUrl,
})

export type PublicEnv = z.infer<typeof publicSchema>
export type ServerEnv = z.infer<typeof serverSchema>

type Source = Record<string, string | undefined>

function parseWith<T extends z.ZodType>(schema: T, source: Source, label: string): z.infer<T> {
  const result = schema.safeParse(source)
  if (!result.success) {
    const lines = result.error.issues.map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    throw new Error(`Invalid ${label} environment variables:\n${lines.join('\n')}`)
  }
  return result.data
}

export function parsePublicEnv(source: Source): PublicEnv {
  return parseWith(publicSchema, source, 'public')
}

export function parseServerEnv(source: Source): ServerEnv {
  return parseWith(serverSchema, source, 'server')
}

/**
 * Public variables are read through static `process.env.NEXT_PUBLIC_*` references so Next can
 * inline them in the browser bundle. Validation is lazy (first use) so `next build` does not
 * require a running Supabase, only the variables themselves.
 */
let cachedPublic: PublicEnv | undefined

export function getPublicEnv(): PublicEnv {
  cachedPublic ??= parsePublicEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_AUTH_GOOGLE_ENABLED: process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED,
  })
  return cachedPublic
}

/** Server-only. Never import this from a Client Component. */
export function getServerEnv(): ServerEnv {
  return parseServerEnv({
    SUPABASE_INTERNAL_URL: process.env.SUPABASE_INTERNAL_URL,
    API_INTERNAL_URL: process.env.API_INTERNAL_URL,
  })
}
