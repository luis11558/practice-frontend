'use client'

import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { buildAvatarPath, mapProfileError, validateAvatarFile, AVATAR_TYPES } from '@/lib/profile/rules'
import { createClient } from '@/lib/supabase/client'
import { StatusMessage, type Status } from './status-message'

type Pending = { file: File; previewUrl: string }

/** Profile photo: pick → validate → preview → confirm (upload to `avatars/<uid>/…` + save the path) or remove. */
export function AvatarField({
  userId,
  initials,
  avatarPath,
  avatarUrl,
}: {
  userId: string
  initials: string
  avatarPath: string | null
  avatarUrl: string | null
}) {
  const t = useTranslations('profile.avatar')
  const tErr = useTranslations('profile.errors')
  const router = useRouter()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [path, setPath] = useState(avatarPath)
  const [url, setUrl] = useState(avatarUrl)
  const [pending, setPending] = useState<Pending | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<Status>(null)

  // Release the object URL of a discarded preview.
  useEffect(() => {
    const previewUrl = pending?.previewUrl
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [pending])

  function onPick(file: File | undefined) {
    if (!file) return
    setStatus(null)
    const issue = validateAvatarFile(file)
    if (issue) {
      setPending(null)
      setStatus({ kind: 'error', text: t(`errors.${issue}`) })
      return
    }
    setPending({ file, previewUrl: URL.createObjectURL(file) })
  }

  function cancel() {
    setPending(null)
    setStatus(null)
    if (inputRef.current) inputRef.current.value = ''
  }

  async function removeObject(supabase: ReturnType<typeof createClient>, objectPath: string | null) {
    // Best effort: an orphaned object is harmless (the profile no longer points to it).
    if (objectPath)
      await supabase.storage
        .from('avatars')
        .remove([objectPath])
        .catch(() => undefined)
  }

  async function save() {
    if (!pending || busy) return
    setBusy(true)
    setStatus(null)
    const supabase = createClient()
    const newPath = buildAvatarPath(userId, pending.file.type, Date.now())
    try {
      const upload = await supabase.storage
        .from('avatars')
        .upload(newPath, pending.file, { contentType: pending.file.type, cacheControl: '31536000', upsert: false })
      if (upload.error) {
        setStatus({ kind: 'error', text: t('errors.upload') })
        return
      }
      const update = await supabase.from('profiles').update({ avatar_path: newPath }).eq('id', userId)
      if (update.error) {
        await removeObject(supabase, newPath)
        setStatus({ kind: 'error', text: tErr(mapProfileError(update.error)) })
        return
      }
      await removeObject(supabase, path)
      setPath(newPath)
      setUrl(supabase.storage.from('avatars').getPublicUrl(newPath).data.publicUrl)
      setPending(null)
      if (inputRef.current) inputRef.current.value = ''
      setStatus({ kind: 'success', text: t('saved') })
      router.refresh()
    } catch {
      setStatus({ kind: 'error', text: t('errors.upload') })
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!path || busy) return
    setBusy(true)
    setStatus(null)
    const supabase = createClient()
    try {
      const update = await supabase.from('profiles').update({ avatar_path: null }).eq('id', userId)
      if (update.error) {
        setStatus({ kind: 'error', text: tErr(mapProfileError(update.error)) })
        return
      }
      await removeObject(supabase, path)
      setPath(null)
      setUrl(null)
      setStatus({ kind: 'success', text: t('removed') })
      router.refresh()
    } catch {
      setStatus({ kind: 'error', text: tErr('generic') })
    } finally {
      setBusy(false)
    }
  }

  const shown = pending?.previewUrl ?? url

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-4">
        <span
          aria-hidden={shown ? undefined : 'true'}
          className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-capri-50 text-2xl font-semibold text-capri-dark"
        >
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element -- user upload from a public Storage bucket / blob preview
            <img src={shown} alt={pending ? t('previewAlt') : t('currentAlt')} className="size-full object-cover" />
          ) : (
            initials
          )}
        </span>
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={AVATAR_TYPES.join(',')}
            className="sr-only"
            aria-label={t('inputLabel')}
            tabIndex={-1}
            onChange={(event) => onPick(event.target.files?.[0])}
          />
          {pending ? (
            <>
              <Button type="button" onClick={() => void save()} disabled={busy}>
                {busy ? t('saving') : t('use')}
              </Button>
              <Button type="button" variant="ghost" onClick={cancel} disabled={busy}>
                {t('cancel')}
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={busy}>
                {path ? t('change') : t('choose')}
              </Button>
              {path ? (
                <Button type="button" variant="ghost" onClick={() => void remove()} disabled={busy}>
                  {t('remove')}
                </Button>
              ) : null}
            </>
          )}
        </div>
      </div>
      <p className="text-sm text-text-muted">{t('hint')}</p>
      <StatusMessage status={status} />
    </div>
  )
}
