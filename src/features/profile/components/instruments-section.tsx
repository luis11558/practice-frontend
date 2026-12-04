'use client'

import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { InstrumentPicker, type PickerInstrument } from '@/features/instruments/components/instrument-picker'
import { FAMILIES } from '@/features/onboarding/types'
import type { InstrumentSelection } from '@/lib/onboarding/rules'
import {
  buildCustomInstrument,
  buildSetInstrumentsArgs,
  customInstrumentIssue,
  mapProfileError,
  sameSelection,
} from '@/lib/profile/rules'
import { createClient } from '@/lib/supabase/client'
import { StatusMessage, type Status } from './status-message'

const selectClass =
  'h-11 w-full rounded-[10px] border border-border bg-surface px-3 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/60 md:text-sm'

/**
 * Change the primary/secondary instruments (one primary, atomic `set_instruments` RPC) and create
 * custom instruments (own rows, RLS) that can then be selected like any catalog instrument.
 */
export function InstrumentsSection({
  userId,
  items: initialItems,
  initial,
}: {
  userId: string
  items: PickerInstrument[]
  initial: InstrumentSelection
}) {
  const t = useTranslations('profile.instruments')
  const tFamilies = useTranslations('onboarding.instrument.families')
  const tErr = useTranslations('profile.errors')
  const router = useRouter()
  const id = useId()
  const [items, setItems] = useState(initialItems)
  const [selection, setSelection] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<Status>(null)

  const [name, setName] = useState('')
  const [family, setFamily] = useState<string>('other')
  const [attempted, setAttempted] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createStatus, setCreateStatus] = useState<Status>(null)

  const args = buildSetInstrumentsArgs(selection)
  const dirty = !sameSelection(selection, saved)
  const nameIssue = customInstrumentIssue(
    { name, family },
    items.map((item) => item.name),
  )

  async function save() {
    if (!args || !dirty || saving) return
    setSaving(true)
    setStatus(null)
    try {
      const { error } = await createClient().rpc('set_instruments', args)
      if (error) {
        setStatus({ kind: 'error', text: tErr(mapProfileError(error)) })
        return
      }
      setSaved({ primary: args.p_primary, secondary: args.p_secondary })
      setStatus({ kind: 'success', text: t('saved') })
      router.refresh()
    } catch {
      setStatus({ kind: 'error', text: tErr('generic') })
    } finally {
      setSaving(false)
    }
  }

  async function create(event: FormEvent) {
    event.preventDefault()
    setAttempted(true)
    setCreateStatus(null)
    const row = buildCustomInstrument(userId, { name, family })
    if (!row || nameIssue !== null || creating) return
    setCreating(true)
    try {
      const { data, error } = await createClient()
        .from('instruments')
        .insert(row)
        .select('id, name, family, sort_order')
        .single()
      if (error || !data) {
        setCreateStatus({ kind: 'error', text: tErr(mapProfileError(error)) })
        return
      }
      const created = data as { id: string; name: string; family: string; sort_order: number }
      setItems((current) => [...current, { ...created, custom: true }])
      setName('')
      setAttempted(false)
      setCreateStatus({ kind: 'success', text: t('created', { name: created.name }) })
    } catch {
      setCreateStatus({ kind: 'error', text: tErr('generic') })
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <InstrumentPicker selection={selection} onChange={setSelection} items={items} />
        <StatusMessage status={status} />
        <div>
          <Button
            type="button"
            onClick={() => void save()}
            disabled={!args || !dirty || saving}
            aria-disabled={!args || !dirty || saving}
          >
            {saving ? t('saving') : t('save')}
          </Button>
        </div>
      </div>

      <form
        onSubmit={(event) => void create(event)}
        noValidate
        className="flex max-w-lg flex-col gap-4 border-t border-border pt-6"
      >
        <div>
          <h3 className="text-base font-semibold">{t('customTitle')}</h3>
          <p className="text-sm text-text-muted">{t('customHint')}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-name`}>{t('customName')}</Label>
          <Input
            id={`${id}-name`}
            name="customName"
            maxLength={60}
            autoComplete="off"
            value={name}
            aria-invalid={attempted && nameIssue !== null}
            aria-describedby={attempted && nameIssue ? `${id}-name-error` : undefined}
            onChange={(event) => setName(event.target.value)}
          />
          {attempted && nameIssue ? (
            <p id={`${id}-name-error`} className="text-sm text-danger">
              {t(`errors.${nameIssue}`)}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-family`}>{t('customFamily')}</Label>
          <select
            id={`${id}-family`}
            className={selectClass}
            value={family}
            onChange={(event) => setFamily(event.target.value)}
          >
            {FAMILIES.map((value) => (
              <option key={value} value={value}>
                {tFamilies(value)}
              </option>
            ))}
          </select>
        </div>
        <StatusMessage status={createStatus} />
        <div>
          <Button type="submit" variant="outline" disabled={creating} aria-disabled={creating}>
            {creating ? t('creating') : t('create')}
          </Button>
        </div>
      </form>
    </div>
  )
}
