import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { CalendarClock, Chat } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import Modal from '@/components/ui/Modal'
import NumericInput from '@/components/ui/NumericInput'
import QueryErrorState from '@/components/ui/QueryErrorState'
import { ActionButton, DeleteButton, EditButton } from '@/components/ui/RowActions'
import { TableSearchInput } from '@/components/ui/TableTools'
import { Button } from '@/components/ui/button'
import { whatsAppNumber, whatsAppUrl } from '@/api/ownerInsights'
import {
  createCareReminder, deleteCareReminder, getCareAssets, getCareHistory, getCareReminders, setCareReminderStatus, updateCareReminder,
  type CareAsset, type CareKind, type CareReminder, type ReminderStatus,
} from '@/api/serviceCare'
import { useDebounce } from '@/hooks/useDebounce'
import { assetText, careKindOf, dueText, inMonths, isDue, reminderMessage } from '@/lib/serviceCare'
import { confirmDialog } from '@/lib/confirm'
import { formatDate, getErrorMessage } from '@/lib/utils'
import { formatQuantity } from '@/lib/money'
import { t } from '@/lib/i18n'
import { useAuthStore } from '@/store/authStore'

const input = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground'
const card = 'overflow-hidden rounded-2xl border border-border bg-card'
const MONTHS = [1, 2, 3, 6]

function useCareMutations() {
  const qc = useQueryClient()
  const store = useAuthStore(s => s.user?.business?.business_name ?? '')
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['care-reminders'] })
    void qc.invalidateQueries({ queryKey: ['care-history'] })
  }
  const onError = (e: unknown) => toast.error(getErrorMessage(e))
  const status = useMutation({
    mutationFn: ({ id, to }: { id: string; to: ReminderStatus; message: string }) => setCareReminderStatus(id, to),
    onSuccess: (_, { message }) => { refresh(); toast.success(message) },
    onError,
  })
  const remove = useMutation({
    mutationFn: deleteCareReminder,
    onSuccess: () => { refresh(); toast.success(t('careReminderDeleted')) },
    onError,
  })
  return {
    refresh,
    send(r: CareReminder) {
      window.open(whatsAppUrl(whatsAppNumber(r.contact_phone), reminderMessage(r, store)), '_blank', 'noopener')
      status.mutate({ id: r.id, to: 'SENT', message: t('careMarkedSent') })
    },
    done: (r: CareReminder) => status.mutate({ id: r.id, to: 'DONE', message: t('careMarkedDone') }),
    async remove(r: CareReminder) {
      if (await confirmDialog(t('careReminderDelete', { title: r.title }), { confirmLabel: t('actionDelete'), danger: true })) remove.mutate(r.id)
    },
  }
}

function ReminderModal({ kind, asset, transactionId, existing, onClose }: {
  kind: CareKind
  asset?: CareAsset
  transactionId?: string
  existing?: CareReminder
  onClose: () => void
}) {
  const id = useId()
  const { refresh } = useCareMutations()
  const vertical = useAuthStore(s => s.user?.business?.business_vertical?.code?.toUpperCase())
  const [title, setTitle] = useState(existing?.title ?? '')
  const [due, setDue] = useState(existing?.due_on.slice(0, 10) ?? inMonths(2))
  const [km, setKm] = useState(existing?.due_km ? String(existing.due_km) : '')
  const [phone, setPhone] = useState(asset?.customer_phone ?? '')
  const ideas = kind === 'IMEI' ? [t('careWarrantyEnds'), t('careBatteryCheck')]
    : vertical === 'CUCI_MOBIL' ? [t('careWash')] : [t('careOilChange'), t('careRegularService')]

  const save = useMutation({
    mutationFn: async (): Promise<unknown> => {
      const dueKm = km ? Number(km) : null
      if (existing) return updateCareReminder(existing.id, { title: title.trim(), due_on: due, due_km: dueKm })
      return createCareReminder({
        kind, key: asset!.key, title: title.trim(), due_on: due, due_km: dueKm ?? undefined,
        transaction_id: transactionId, contact_name: asset!.customer_name || undefined, contact_phone: phone.trim() || undefined,
      })
    },
    onSuccess: () => { refresh(); toast.success(t('careReminderSaved')); onClose() },
    onError: e => toast.error(getErrorMessage(e)),
  })
  const chip = (label: string, active: boolean, pick: () => void) => (
    <button key={label} type="button" aria-pressed={active} onClick={pick}
      className={`min-h-9 rounded-lg border px-3 text-sm ${active ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-muted'}`}>{label}</button>
  )

  return (
    <Modal open onClose={onClose} title={existing ? t('careReminderEdit') : t('careReminderTitle')}>
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); save.mutate() }}>
        <p className="text-sm text-muted-foreground">{existing ? assetText(existing) : assetText({ asset_name: asset!.name, asset_label: asset!.label })}</p>
        <div className="space-y-2">
          <label htmlFor={`${id}-title`} className="block text-sm font-medium">{t('careReminderWhat')}</label>
          <input id={`${id}-title`} className={input} value={title} maxLength={120} required onChange={e => setTitle(e.target.value)} placeholder={t('careReminderWhatHint')} />
          <div className="flex flex-wrap gap-2">{ideas.map(idea => chip(idea, title.trim() === idea, () => setTitle(idea)))}</div>
        </div>
        <div className="space-y-2">
          <label htmlFor={`${id}-due`} className="block text-sm font-medium">{t('labelDate')}</label>
          <input id={`${id}-due`} type="date" className={input} value={due} required onChange={e => setDue(e.target.value)} />
          <div className="flex flex-wrap gap-2">{MONTHS.map(m => chip(t('careMonths', { count: m }), due === inMonths(m), () => setDue(inMonths(m))))}</div>
        </div>
        {kind === 'PLATE' && (
          <div>
            <label htmlFor={`${id}-km`} className="mb-2 block text-sm font-medium">{t('careReminderKm')}</label>
            <NumericInput id={`${id}-km`} type="number" min={1} max={9999999} className={input} value={km} onChange={e => setKm(e.target.value)} />
          </div>
        )}
        {!existing && (
          <div>
            <label htmlFor={`${id}-phone`} className="mb-2 block text-sm font-medium">{t('careReminderPhone')}</label>
            <input id={`${id}-phone`} type="tel" className={input} value={phone} onChange={e => setPhone(e.target.value)} />
            <p className="mt-1 text-xs text-muted-foreground">{t('careReminderPhoneHint')}</p>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>{t('actionCancel')}</Button>
          <Button type="submit" disabled={save.isPending || !title.trim() || !due}>{t('actionSave')}</Button>
        </div>
      </form>
    </Modal>
  )
}

function ReminderRow({ reminder: r, onOpen }: { reminder: CareReminder; onOpen?: () => void }) {
  const { send, done, remove } = useCareMutations()
  const [editing, setEditing] = useState(false)
  const due = isDue(r) && !r.came_back_at
  const state = r.came_back_at ? t('careCameBack', { date: formatDate(r.came_back_at) })
    : r.status === 'SENT' && r.sent_at ? t('careSentOn', { date: formatDate(r.sent_at) })
    // Yang sudah jatuh tempo cukup telatnya; tanggalnya ada di formulir.
    : due ? dueText(r.due_on) : `${formatDate(r.due_on)} · ${dueText(r.due_on)}`
  const subject = [assetText(r), r.contact_name].filter(Boolean).join(' · ')
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0 flex-1 basis-60">
        <p className="text-sm font-semibold text-foreground">{r.title}</p>
        {onOpen && <button type="button" onClick={onOpen} className="text-left text-sm text-muted-foreground hover:text-foreground hover:underline">{subject}</button>}
        <p className={`text-xs ${due ? 'font-semibold text-warning' : 'text-muted-foreground'}`}>
          {[state, r.due_km ? t('careKm', { km: formatQuantity(r.due_km) }) : ''].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="-mx-3 flex flex-wrap items-center sm:mr-0">
        {r.status !== 'DONE' && <>
          <Button size="sm" variant={due ? 'default' : 'outline'} className="mx-3 w-[calc(100%-1.5rem)] sm:mr-1 sm:w-auto" onClick={() => send(r)}><Chat />{t('careSendWa')}</Button>
          <ActionButton onClick={() => done(r)}>{t('careMarkDone')}</ActionButton>
          <EditButton onClick={() => setEditing(true)} />
        </>}
        <DeleteButton onClick={() => void remove(r)} />
      </div>
      {editing && <ReminderModal kind={r.asset_kind} existing={r} onClose={() => setEditing(false)} />}
    </li>
  )
}

function HistoryModal({ kind, assetKey, label, onClose }: { kind: CareKind; assetKey: string; label: string; onClose: () => void }) {
  const [adding, setAdding] = useState(false)
  const history = useQuery({ queryKey: ['care-history', kind, assetKey], queryFn: () => getCareHistory(kind, assetKey), select: r => r.data.data })
  const asset = history.data?.asset
  const visits = history.data?.visits ?? []
  const reminders = history.data?.reminders ?? []
  if (adding && asset) {
    return <ReminderModal kind={kind} asset={asset} transactionId={visits[0]?.transaction_id} onClose={() => setAdding(false)} />
  }
  return (
    <Modal open onClose={onClose} size="lg" title={[label, asset?.name].filter(Boolean).join(' · ')}>
      {history.isError ? <QueryErrorState error={history.error} onRetry={history.refetch} /> : history.isLoading ? <p className="py-10 text-center text-sm text-muted-foreground">{t('loading')}</p> : (
        <div className="space-y-5">
          {asset && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-foreground">{asset.customer_name || t('careNoOwner')}</p>
                <p className="text-sm text-muted-foreground">{[asset.customer_phone, t('careVisits', { count: asset.visit_count })].filter(Boolean).join(' · ')}</p>
              </div>
              <Button variant="outline" onClick={() => setAdding(true)}><CalendarClock />{t('careAddReminder')}</Button>
            </div>
          )}
          {reminders.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">{t('careTabReminders')}</h3>
              <ul className={`${card} divide-y divide-border`}>{reminders.map(r => <ReminderRow key={r.id} reminder={r} />)}</ul>
            </section>
          )}
          <section>
            <h3 className="mb-2 text-sm font-semibold">{t('careHistoryTitle')}</h3>
            {visits.length === 0 ? <p className="text-sm text-muted-foreground">{t('careHistoryEmpty')}</p> : (
              <ul className={`${card} divide-y divide-border`}>
                {visits.map(v => (
                  <li key={v.transaction_id} className="px-4 py-3 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-medium text-foreground">{v.items?.length ? v.items.join(', ') : v.bill_number}</p>
                      <span className="shrink-0 text-muted-foreground">{formatDate(v.visited_at)}</span>
                    </div>
                    {v.complaint && <p className="text-muted-foreground">{t('careComplaint', { text: v.complaint })}</p>}
                    <p className="text-muted-foreground">
                      {[v.kilometers && t('careKm', { km: v.kilometers }), v.worker && t('careWorker', { name: v.worker }), v.warranty && t('careWarranty', { text: v.warranty }), v.outlet_name].filter(Boolean).join(' · ')}
                    </p>
                    <Link className="inline-block py-2 font-medium text-primary hover:underline sm:py-0" to={`/transactions?search=${encodeURIComponent(v.bill_number)}&id=${encodeURIComponent(v.transaction_id)}`}>{t('careOpenBill')}</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Modal>
  )
}

/** Riwayat per plat atau IMEI dan pengingat servis berikutnya. */
export default function ServiceCarePage() {
  const kind = useAuthStore(s => careKindOf(s.user?.business?.business_vertical?.code))
  const imei = kind === 'IMEI'
  const reminders = useQuery({ queryKey: ['care-reminders'], queryFn: getCareReminders, select: r => r.data.data ?? [] })
  const due = (reminders.data ?? []).filter(r => isDue(r)).length
  const [chosen, setChosen] = useState<'assets' | 'reminders' | null>(null)
  // Dibuka di pengingat bila ada yang harus dikirim hari ini.
  const tab = chosen ?? (due > 0 ? 'reminders' : 'assets')
  const [query, setQuery] = useState('')
  const search = useDebounce(query.trim(), 300)
  const assets = useQuery({ queryKey: ['care-assets', kind, search], queryFn: () => getCareAssets(kind, search), select: r => r.data.data ?? [], placeholderData: previous => previous })
  const [open, setOpen] = useState<{ key: string; label: string } | null>(null)

  const groups = [
    { title: t('careGroupDue'), rows: (reminders.data ?? []).filter(r => isDue(r)) },
    { title: t('careGroupUpcoming'), rows: (reminders.data ?? []).filter(r => r.status === 'OPEN' && !isDue(r)) },
    { title: t('careGroupSent'), rows: (reminders.data ?? []).filter(r => r.status === 'SENT') },
  ].filter(g => g.rows.length > 0)
  const tabButton = (key: 'assets' | 'reminders', label: string) => (
    <button type="button" aria-pressed={tab === key} onClick={() => setChosen(key)}
      className={`min-h-9 rounded-lg px-3 text-sm font-medium ${tab === key ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{label}</button>
  )

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <Header title={t('careTitle')} subtitle={t(imei ? 'careMenuImeiDesc' : 'careMenuPlateDesc')} />
      <div className="page-content min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex gap-1 rounded-xl bg-muted p-1">
            {tabButton('assets', t(imei ? 'careTabImei' : 'careTabPlate'))}
            {tabButton('reminders', due > 0 ? t('careTabRemindersCount', { count: due }) : t('careTabReminders'))}
          </div>
          {tab === 'assets' && <TableSearchInput value={query} onChange={setQuery} />}
        </div>

        {tab === 'assets' ? (
          assets.isError ? <QueryErrorState error={assets.error} onRetry={assets.refetch} /> : (
            <div className={card}>
              {assets.isLoading ? <p className="px-4 py-10 text-center text-sm text-muted-foreground">{t('loading')}</p>
                : !assets.data?.length ? <p className="mx-auto max-w-md px-4 py-10 text-center text-sm text-muted-foreground">{search ? t('careNotFound', { query: search }) : t(imei ? 'careEmptyImei' : 'careEmptyPlate')}</p>
                : (
                  <ul className="divide-y divide-border">
                    {assets.data.map(a => (
                      <li key={a.key}>
                        <button type="button" onClick={() => setOpen({ key: a.key, label: a.label })} className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-muted/50">
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold text-foreground">{a.label}</span>
                            <span className="block text-sm text-muted-foreground">{[a.name, a.customer_name].filter(Boolean).join(' · ')}</span>
                          </span>
                          <span className="text-sm text-muted-foreground">
                            {[t('careVisits', { count: a.visit_count }), a.last_visit_at && t('careLastVisit', { date: formatDate(a.last_visit_at) })].filter(Boolean).join(' · ')}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
            </div>
          )
        ) : reminders.isError ? <QueryErrorState error={reminders.error} onRetry={reminders.refetch} /> : groups.length === 0 ? (
          <div className={card}><p className="mx-auto max-w-md px-4 py-10 text-center text-sm text-muted-foreground">{reminders.isLoading ? t('loading') : t('careRemindersEmpty')}</p></div>
        ) : groups.map(g => (
          <section key={g.title}>
            <h2 className="mb-2 text-sm font-semibold text-foreground">{g.title}</h2>
            <ul className={`${card} divide-y divide-border`}>{g.rows.map(r => <ReminderRow key={r.id} reminder={r} onOpen={() => setOpen({ key: r.asset_key, label: r.asset_label })} />)}</ul>
          </section>
        ))}
      </div>
      {open && <HistoryModal kind={kind} assetKey={open.key} label={open.label} onClose={() => setOpen(null)} />}
    </div>
  )
}
