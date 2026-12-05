'use client'

import { UserMinus } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { AlertDialog } from 'radix-ui'
import { Button } from '@/components/ui/button'

/** Confirmation before removing a friend. Radix traps focus (Cancel first), closes on Escape and returns focus to the trigger. */
export function RemoveFriendDialog({ nickname, onConfirm }: { nickname: string; onConfirm: () => void }) {
  const t = useTranslations('friends.remove')
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>
        <Button variant="ghost" size="icon" aria-label={t('label', { nickname })} title={t('action')}>
          <UserMinus aria-hidden="true" />
        </Button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-card border border-border bg-surface p-6 shadow-card outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none">
          <AlertDialog.Title className="text-lg font-semibold text-balance">
            {t('title', { nickname })}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-pretty text-text-muted">
            {t('body')}
          </AlertDialog.Description>
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel asChild>
              <Button variant="outline">{t('keep')}</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button variant="destructive" onClick={onConfirm}>
                {t('confirm')}
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
