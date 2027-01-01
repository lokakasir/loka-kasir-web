import { useId, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { deleteCourierAccount, getCourierAccount, saveCourierAccount, type CourierCode } from '@/api/courier'
import { Button } from '@/components/ui/button'
import * as Loka from '@/components/icons/loka'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'
import { errorCodeOf, getErrorMessage } from '@/lib/utils'

const QUERY_KEY = ['courier-account']
const DASHBOARD = 'https://dashboard.biteship.com/integrations'
const COURIERS: { code: CourierCode; name: string }[] = [
  { code: 'gojek', name: 'GoSend' }, { code: 'grab', name: 'Grab' }, { code: 'lalamove', name: 'Lalamove' },
]
const errorKeys: Record<string, MessageKey> = {
  COURIER_KEY_INVALID: 'crrErrKey', COURIER_NOT_ACTIVATED: 'crrErrActivation', COURIER_UNREACHABLE: 'crrErrUnreachable', COURIER_ACTIVE: 'crrErrActive',
}

function errorText(error: unknown) {
  const key = errorKeys[errorCodeOf(error) ?? '']
  return key ? t(key) : getErrorMessage(error)
}

/** Sambungan akun Biteship milik usaha; disimpan sendiri, terpisah dari formulir outlet. */
export default function CourierAccountPanel({ inputCls }: { inputCls: string }) {
  const id = useId()
  const qc = useQueryClient()
  const [key, setKey] = useState('')
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const { data: account, isPending, isError, refetch } = useQuery({ queryKey: QUERY_KEY, queryFn: getCourierAccount })
  const save = useMutation({
    mutationFn: saveCourierAccount,
    onSuccess: (next, sent) => {
      qc.setQueryData(QUERY_KEY, next)
      if (!sent.api_key) return
      setKey('')
      setEditing(false)
      toast.success(t('crrConnected'))
    },
  })
  const remove = useMutation({
    mutationFn: deleteCourierAccount,
    onSuccess: () => { setConfirming(false); void qc.invalidateQueries({ queryKey: QUERY_KEY }) },
  })

  if (isPending) return <p role="status" className="text-xs text-muted-foreground">{t('crrLoading')}</p>
  if (isError || !account) {
    return <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>{t('crrReload')}</Button>
  }

  const busy = save.isPending || remove.isPending
  const failure = save.error ?? remove.error
  const showForm = !account.connected || editing
  const connect = () => { if (key.trim() && !busy) save.mutate({ api_key: key.trim(), couriers: account.couriers }) }
  const copyHook = async (url: string) => {
    try { await navigator.clipboard.writeText(url); toast.success(t('crrCopied')) } catch {
      const field = document.getElementById(`${id}-hook`) as HTMLInputElement | null
      field?.focus()
      field?.select()
      toast.error(t('crrCopyFailed'))
    }
  }
  const toggle = (code: CourierCode) => {
    const next = account.couriers.includes(code) ? account.couriers.filter((c) => c !== code) : [...account.couriers, code]
    if (next.length > 0) save.mutate({ couriers: next })
  }

  return (
    <div className="rounded-xl border border-border bg-card p-3 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-foreground">{t('crrAccount')}</p>
        <span role="status" className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
          {account.connected && (account.test_mode
            ? <Loka.Flask size={14} className="text-amber-700 dark:text-amber-400" />
            : <Loka.CheckCircle size={14} className="text-emerald-600 dark:text-emerald-400" />)}
          {t(!account.connected ? 'crrNotConnected' : account.test_mode ? 'crrConnectedTest' : 'crrConnectedLive')}
        </span>
      </div>
      {account.connected && account.test_mode && <p className="text-xs text-amber-700 dark:text-amber-400">{t('crrTestNote')}</p>}
      {failure && <p role="alert" className="text-xs text-destructive">{errorText(failure)}</p>}

      {showForm ? (
        <div className="space-y-2">
          {!account.connected && (
            <ol className="list-decimal pl-4 text-xs text-muted-foreground space-y-1">
              <li>{t('crrStep1')} <a href={DASHBOARD} target="_blank" rel="noreferrer" className="font-medium text-blue-600 underline dark:text-blue-400">{t('crrOpenBiteship')}</a></li>
              <li>{t('crrStep2')}</li>
              <li>{t('crrStep3')}</li>
            </ol>
          )}
          <label htmlFor={`${id}-key`} className="block text-xs font-medium text-foreground">{t('crrKey')}</label>
          <input
            id={`${id}-key`}
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); connect() } }}
            autoComplete="off"
            spellCheck={false}
            className={inputCls}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={!key.trim() || busy} aria-busy={save.isPending} onClick={connect}>{t(save.isPending ? 'crrChecking' : 'crrConnect')}</Button>
            {editing && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => { setEditing(false); setKey(''); save.reset() }}>{t('actionCancel')}</Button>}
          </div>
        </div>
      ) : (
        <>
          <fieldset disabled={busy}>
            <legend className="text-xs font-medium text-foreground mb-1">{t('crrCouriers')}</legend>
            <div className="flex flex-wrap gap-x-4">
              {COURIERS.map((c) => {
                const checked = account.couriers.includes(c.code)
                return (
                  <label key={c.code} className="min-h-11 inline-flex items-center gap-2 text-sm text-foreground cursor-pointer">
                    <input type="checkbox" checked={checked} disabled={busy || (checked && account.couriers.length === 1)} onChange={() => toggle(c.code)} />
                    {c.name}
                  </label>
                )
              })}
            </div>
            <p className="text-xs text-muted-foreground mt-1">{t('crrCouriersHint')}</p>
          </fieldset>
          {account.webhook_url && (
            <div>
              <label htmlFor={`${id}-hook`} className="block text-xs font-medium text-foreground mb-1">{t('crrWebhook')}</label>
              <div className="flex gap-2">
                <input id={`${id}-hook`} readOnly value={account.webhook_url} onFocus={(e) => e.target.select()} className={`${inputCls} min-w-0`} />
                <Button type="button" variant="outline" onClick={() => void copyHook(account.webhook_url!)}>{t('crrCopy')}</Button>
              </div>
              <p className="text-xs text-muted-foreground mt-1">{t('crrWebhookHint')}</p>
            </div>
          )}
          {confirming ? (
            <div className="space-y-2">
              <p className="text-xs text-foreground">{t('crrDisconnectAsk')}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={() => remove.mutate()}>{t('crrDisconnect')}</Button>
                <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setConfirming(false)}>{t('actionCancel')}</Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => { save.reset(); setEditing(true) }}>{t('crrChangeKey', { hint: account.key_hint ?? '' })}</Button>
              <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => { remove.reset(); setConfirming(true) }}>{t('crrDisconnect')}</Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
