import { getPublicEnv } from '@/lib/env'
import { avatarPublicUrl } from '@/lib/profile/rules'
import { cn } from '@/lib/utils'

/** Round photo from the public `avatars` bucket (path from the database, URL from the shared helper) or an initial. */
export function PersonAvatar({
  nickname,
  displayName,
  avatarPath,
  className,
}: {
  nickname: string
  displayName: string | null
  avatarPath: string | null
  className?: string
}) {
  const url = avatarPublicUrl(getPublicEnv().NEXT_PUBLIC_SUPABASE_URL, avatarPath)
  const initial = (displayName ?? nickname).slice(0, 1).toUpperCase()
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-capri-50 text-sm font-semibold text-capri-dark',
        className,
      )}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- user upload from a public Storage bucket
        <img src={url} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        initial
      )}
    </span>
  )
}
