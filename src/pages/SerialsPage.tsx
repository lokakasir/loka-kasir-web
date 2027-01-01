import { useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Chat, ChevronRight } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import SerialInput from '@/components/serials/SerialInput'
import Modal from '@/components/ui/Modal'
import QueryErrorState from '@/components/ui/QueryErrorState'
import { ActionButton, DeleteButton } from '@/components/ui/RowActions'
import { TableSearchInput } from '@/components/ui/TableTools'
import { Button } from '@/components/ui/button'
import { whatsAppNumber, whatsAppUrl } from '@/api/ownerInsights'
import {
  createWarrantyClaim, deleteSerial, getSerialHistory, getSerialProducts, getSerialStock, getSoldUnits, getWarrantyClaims, registerSerials, updateWarrantyClaim,
  type ClaimStatus, type SerialProduct, type SoldUnit, type WarrantyClaim,
} from '@/api/serials'
import { useDebounce } from '@/hooks/useDebounce'
import { usePermissions, PERMS } from '@/hooks/usePermissions'
import { confirmDialog } from '@/lib/confirm'
import { parseSerials, unitName, unitSerials, warrantyText } from '@/lib/serials'
import { formatDate, getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'
import { useAuthStore } from '@/store/authStore'
import { useOutletStore } from '@/store/outletStore'

const input = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground'
const card = 'overflow-hidden rounded-2xl border border-border bg-card'
const sub = 'text-sm text-muted-foreground'
const billLink = (r: { bill_number: string; transaction_id: string }) => `/transactions?search=${encodeURIComponent(r.bill_number)}&id=${encodeURIComponent(r.transaction_id)}`

function useSerialSave(message: string, onDone: () => void) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (run: () => Promise<unknown>) => run(),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['serials'] }); toast.success(message); onDone() },
    onError: e => toast.error(getErrorMessage(e)),
  })
}

/** Keluhan saat klaim dibuat, atau hasil dan alasannya saat ditutup. */
function NoteModal({ title, subtitle, label, hint, message, submit, onClose }: {
  title: string; subtitle: string; label: string; hint: string; message: string
  submit: (note: string) => Promise<unknown>; onClose: () => void
}) {
  const id = useId()
  const [note, setNote] = useState('')
  const save = useSerialSave(message, onClose)
  return (
    <Modal open onClose={onClose} title={title}>
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); save.mutate(() => submit(note.trim())) }}>
        <p className={sub}>{subtitle}</p>
        <div>
          <label htmlFor={id} className="mb-2 block text-sm font-medium">{label}</label>
          <textarea id={id} rows={3} required maxLength={300} autoFocus className={input} value={note} onChange={e => setNote(e.target.value)} placeholder={hint} />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>{t('actionCancel')}</Button>
          <Button type="submit" disabled={save.isPending || !note.trim()}>{t('actionSave')}</Button>
        </div>
      </form>
    </Modal>
  )
}

function StockModal({ product: p, outletId, onClose, onHistory }: { product: SerialProduct; outletId?: string; onClose: () => void; onHistory: (serial: string) => void }) {
  const { can } = usePermissions()
  const canEdit = can(PERMS.INVENTORY_EDIT)
  const canAdd = canEdit || can(PERMS.INVENTORY_STOCK_IN)
  const [text, setText] = useState('')
  const stock = useQuery({
    queryKey: ['serials', 'stock', outletId, p.product_id, p.variant_id],
    queryFn: () => getSerialStock({ outlet_id: outletId, product_id: p.product_id, variant_id: p.variant_id ?? undefined }),
    select: r => r.data.data ?? [],
  })
  const parsed = parseSerials(text)
  const add = useSerialSave('serials' in parsed ? t('snRegistered', { count: parsed.serials.length }) : '', () => setText(''))
  const remove = useSerialSave(t('snDeleted'), () => undefined)
  const submit = () => {
    if ('error' in parsed) { toast.error(parsed.error); return }
    add.mutate(() => registerSerials(outletId, { product_id: p.product_id, variant_id: p.variant_id, serials: parsed.serials }))
  }
  return (
    <Modal open onClose={onClose} title={unitName(p)}>
      <div className="space-y-5">
        {canAdd && (
          <form className="space-y-2" onSubmit={e => { e.preventDefault(); submit() }}>
            <SerialInput value={text} onChange={setText} itemName={unitName(p)} autoFocus />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 flex-1 basis-56 text-xs text-muted-foreground">{t('snRegisterHint')}</p>
              <Button type="submit" disabled={!text.trim() || add.isPending}>{t('snRegister')}</Button>
            </div>
          </form>
        )}
        <section>
          <h3 className="mb-2 text-sm font-semibold">{t('snRegisteredTitle')}</h3>
          {stock.isError ? <QueryErrorState error={stock.error} onRetry={stock.refetch} />
            : stock.isLoading ? <p className={sub}>{t('loading')}</p>
            : !stock.data?.length ? <p className={sub}>{t('snNoneRegistered')}</p> : (
              <ul className={`${card} divide-y divide-border`}>
                {stock.data.map(u => (
                  <li key={u.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <button type="button" onClick={() => onHistory(u.serial)} className="text-sm font-semibold tabular-nums text-left text-foreground hover:underline">{unitSerials(u)}</button>
                      <p className="text-xs text-muted-foreground">{[t('snCameIn', { date: formatDate(u.created_at) }), u.po_number].filter(Boolean).join(' · ')}</p>
                    </div>
                    {canEdit && <DeleteButton onClick={async () => {
                      if (await confirmDialog(t('snDeleteBody', { serial: u.serial }), { confirmLabel: t('actionDelete'), danger: true })) remove.mutate(() => deleteSerial(u.id))
                    }} />}
                  </li>
                ))}
              </ul>
            )}
        </section>
      </div>
    </Modal>
  )
}

function SoldRow({ sold: s, inHistory, onHistory }: { sold: SoldUnit; inHistory?: boolean; onHistory?: (serial: string) => void }) {
  const [claiming, setClaiming] = useState(false)
  const returned = s.status === 'RETURNED'
  const meta = [formatDate(s.sold_at), s.customer_name, s.outlet_name].filter(Boolean).join(' · ')
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
      <div className="min-w-0 flex-1 basis-60">
        {!inHistory && <p className="text-sm font-semibold text-foreground">{unitName(s)}</p>}
        {!inHistory && s.serial && <p className={`${sub} tabular-nums`}>{unitSerials(s)}</p>}
        <p className={inHistory ? 'text-sm font-semibold text-foreground' : sub}>{meta}</p>
        <p className={`text-sm ${s.warranty_active && !returned ? 'font-medium text-success' : 'text-muted-foreground'}`}>
          {returned ? t('snReturned') : warrantyText(s.warranty_until, s.warranty_active)}
        </p>
        {s.open_claims > 0 && <p className="text-sm font-semibold text-warning">{t('snClaimRunning')}</p>}
      </div>
      <div className="-mx-3 flex flex-wrap items-center sm:mr-0">
        {!returned && s.open_claims === 0 && <ActionButton onClick={() => setClaiming(true)}>{t('snClaimCreate')}</ActionButton>}
        {onHistory && s.serial && <ActionButton onClick={() => onHistory(s.serial!)}>{t('snHistory')}</ActionButton>}
        <Link className="inline-flex min-h-10 items-center px-3 text-sm font-medium text-primary hover:underline" to={billLink(s)}>{t('snOpenBill')}</Link>
      </div>
      {claiming && <NoteModal title={t('snClaimCreate')} subtitle={[unitName(s), s.serial, warrantyText(s.warranty_until, s.warranty_active)].filter(Boolean).join(' · ')}
        label={t('snComplaint')} hint={t('snComplaintHint')} message={t('snClaimSaved')}
        submit={complaint => createWarrantyClaim({ unit_id: s.id, complaint })} onClose={() => setClaiming(false)} />}
    </li>
  )
}

function ClaimRow({ claim: c, inHistory }: { claim: WarrantyClaim; inHistory?: boolean }) {
  const store = useAuthStore(s => s.user?.business?.business_name ?? '')
  const [closing, setClosing] = useState<Exclude<ClaimStatus, 'OPEN'> | null>(null)
  const reopen = useSerialSave(t('snClaimReopened'), () => undefined)
  const open = c.status === 'OPEN'
  const tell = () => {
    const name = c.customer_name ? ` ${c.customer_name}` : ''
    const message = open ? t('snWaOpen', { name, item: unitName(c), store }) : t('snWaClosed', { name, item: unitName(c), result: c.resolution, store })
    window.open(whatsAppUrl(whatsAppNumber(c.customer_phone), message), '_blank', 'noopener')
  }
  const rejects = closing === 'REJECTED'
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
      <div className="min-w-0 flex-1 basis-60">
        {!inHistory && <p className="text-sm font-semibold text-foreground">{unitName(c)}</p>}
        {!inHistory && c.serial && <p className={`${sub} tabular-nums`}>{c.serial}</p>}
        <p className="text-sm text-foreground">{c.complaint}</p>
        {!open && <p className={sub}>{t(c.status === 'DONE' ? 'snClaimDoneWith' : 'snClaimRejectedWith', { text: c.resolution })}</p>}
        <p className={sub}>{[t('snClaimedOn', { date: formatDate(c.created_at) }), c.customer_name].filter(Boolean).join(' · ')}</p>
      </div>
      <div className="-mx-3 flex flex-wrap items-center sm:mr-0">
        {open ? <>
          <ActionButton onClick={() => setClosing('DONE')}>{t('snClaimFinish')}</ActionButton>
          <ActionButton onClick={() => setClosing('REJECTED')}>{t('snClaimReject')}</ActionButton>
        </> : <ActionButton onClick={() => reopen.mutate(() => updateWarrantyClaim(c.id, { status: 'OPEN', resolution: c.resolution }))}>{t('snClaimReopen')}</ActionButton>}
        {c.customer_phone && <Button size="sm" variant="outline" className="mx-1" onClick={tell}><Chat />{t('snTellCustomer')}</Button>}
        <Link className="inline-flex min-h-10 items-center px-3 text-sm font-medium text-primary hover:underline" to={billLink(c)}>{t('snOpenBill')}</Link>
      </div>
      {closing && <NoteModal title={t(rejects ? 'snClaimReject' : 'snClaimFinish')} subtitle={[unitName(c), c.complaint].join(' · ')}
        label={t(rejects ? 'snReason' : 'snResolution')} hint={t(rejects ? 'snReasonHint' : 'snResolutionHint')} message={t(rejects ? 'snClaimRejected' : 'snClaimFinished')}
        submit={resolution => updateWarrantyClaim(c.id, { status: closing, resolution })} onClose={() => setClosing(null)} />}
    </li>
  )
}

function HistoryModal({ serial, onClose }: { serial: string; onClose: () => void }) {
  const history = useQuery({ queryKey: ['serials', 'history', serial], queryFn: () => getSerialHistory(serial), select: r => r.data.data })
  const h = history.data
  const sales = h?.sales ?? []
  const claims = h?.claims ?? []
  const visits = h?.visits ?? []
  const name = h?.stock ? unitName(h.stock) : sales[0] ? unitName(sales[0]) : ''
  const section = (title: string, rows: ReactNode[]) => rows.length > 0 && (
    <section><h3 className="mb-2 text-sm font-semibold">{title}</h3><ul className={`${card} divide-y divide-border`}>{rows}</ul></section>
  )
  return (
    <Modal open onClose={onClose} size="lg" title={serial}>
      {history.isError ? <QueryErrorState error={history.error} onRetry={history.refetch} />
        : history.isLoading || !h ? <p className={`py-10 text-center ${sub}`}>{t('loading')}</p>
        : !h.stock && !sales.length && !claims.length && !visits.length ? <p className={`py-10 text-center ${sub}`}>{t('snHistoryEmpty')}</p> : (
          <div className="space-y-5">
            {(name || h.stock) && (
              <div>
                <p className="font-semibold text-foreground">{name}</p>
                {h.stock && <p className={sub}>{[t('snInStock', { outlet: h.stock.outlet_name }), t('snCameIn', { date: formatDate(h.stock.created_at) }), h.stock.po_number].filter(Boolean).join(' · ')}</p>}
              </div>
            )}
            {section(t('snTabSold'), sales.map(s => <SoldRow key={s.id} sold={s} inHistory />))}
            {section(t('snTabClaims'), claims.map(c => <ClaimRow key={c.id} claim={c} inHistory />))}
            {section(t('careHistoryTitle'), visits.map(v => (
              <li key={v.transaction_id} className="px-4 py-3 text-sm">
                <p className="font-medium text-foreground">{v.items?.length ? v.items.join(', ') : v.bill_number}</p>
                <p className="text-muted-foreground">{[formatDate(v.visited_at), v.complaint && t('careComplaint', { text: v.complaint }), v.worker && t('careWorker', { name: v.worker })].filter(Boolean).join(' · ')}</p>
              </li>
            )))}
          </div>
        )}
    </Modal>
  )
}

type Tab = 'stock' | 'sold' | 'claims'

/** Stok per IMEI, barang bergaransi yang terjual, dan klaimnya. */
export default function SerialsPage() {
  const outletId = useOutletStore(s => s.selected?.id)
  const [tab, setTab] = useState<Tab>('stock')
  const [query, setQuery] = useState('')
  const search = useDebounce(query.trim(), 300)
  const [warranty, setWarranty] = useState<'' | 'active' | 'expired'>('')
  const [claimTab, setClaimTab] = useState<'open' | 'closed'>('open')
  const [product, setProduct] = useState<SerialProduct | null>(null)
  const [history, setHistory] = useState<string | null>(null)

  const products = useQuery({ queryKey: ['serials', 'products', outletId], queryFn: () => getSerialProducts(outletId), select: r => r.data.data ?? [], enabled: tab === 'stock' && !search })
  const found = useQuery({ queryKey: ['serials', 'search', search], queryFn: () => getSerialStock({ q: search }), select: r => r.data.data ?? [], enabled: tab === 'stock' && !!search })
  const sold = useQuery({ queryKey: ['serials', 'sold', search, warranty], queryFn: () => getSoldUnits(search, warranty), select: r => r.data.data ?? [], enabled: tab === 'sold', placeholderData: previous => previous })
  const openClaims = useQuery({ queryKey: ['serials', 'claims', 'open'], queryFn: () => getWarrantyClaims('open'), select: r => r.data.data ?? [] })
  const closedClaims = useQuery({ queryKey: ['serials', 'claims', 'closed'], queryFn: () => getWarrantyClaims('closed'), select: r => r.data.data ?? [], enabled: tab === 'claims' && claimTab === 'closed' })
  const waiting = openClaims.data?.length ?? 0

  function list<T>(q: UseQueryResult<T[]>, empty: string, row: (item: T) => ReactNode) {
    if (q.isError) return <QueryErrorState error={q.error} onRetry={q.refetch} />
    return (
      <div className={card}>
        {q.isLoading || !q.data ? <p className={`px-4 py-10 text-center ${sub}`}>{t('loading')}</p>
          : q.data.length === 0 ? <p className={`mx-auto max-w-md px-4 py-10 text-center ${sub}`}>{empty}</p>
          : <ul className="divide-y divide-border">{q.data.map(row)}</ul>}
      </div>
    )
  }
  const tabs: [Tab, string][] = [['stock', t('snTabStock')], ['sold', t('snTabSold')], ['claims', waiting ? t('snTabClaimsCount', { count: waiting }) : t('snTabClaims')]]
  function pills<V extends string>(options: [V, string][], value: V, pick: (v: V) => void) {
    return <div className="flex flex-wrap gap-2">{options.map(([v, label]) => (
      <button key={v} type="button" aria-pressed={v === value} onClick={() => pick(v)}
        className={`min-h-9 rounded-lg border px-3 text-sm ${v === value ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-muted'}`}>{label}</button>
    ))}</div>
  }
  const rowButton = 'flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-muted/50'

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <Header title={t('snMenu')} subtitle={t('snMenuDesc')} />
      <div className="page-content min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex gap-1 rounded-xl bg-muted p-1">
            {tabs.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}
                className={`min-h-9 rounded-lg px-3 text-sm font-medium ${tab === key ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{label}</button>
            ))}
          </div>
          {tab !== 'claims' && <TableSearchInput value={query} onChange={setQuery} placeholder={t(tab === 'stock' ? 'snSearchStock' : 'snSearchSold')} />}
        </div>

        {tab === 'stock' && !search && list(products, t('snStockEmpty'), p => (
          <li key={`${p.product_id}-${p.variant_id ?? ''}`}>
            <button type="button" className={rowButton} onClick={() => setProduct(p)}>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">{unitName(p)}</span>
                <span className={`block ${sub}`}>{t('snStockLine', { stock: p.stock, registered: p.registered })}</span>
                {p.stock !== p.registered && <span className="block text-sm font-semibold text-warning">
                  {p.stock > p.registered ? t('snMissing', { count: p.stock - p.registered }) : t('snTooMany', { count: p.registered - p.stock })}
                </span>}
              </span>
              <ChevronRight className="shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
        {tab === 'stock' && search && list(found, t('snStockNotFound', { query: search }), u => (
          <li key={u.id}>
            <button type="button" className={rowButton} onClick={() => setHistory(u.serial)}>
              <span className="min-w-0">
                <span className="block text-sm font-semibold tabular-nums text-foreground">{unitSerials(u)}</span>
                <span className={`block ${sub}`}>{[unitName(u), u.outlet_name].filter(Boolean).join(' · ')}</span>
              </span>
              <ChevronRight className="shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
        {tab === 'sold' && <>
          {pills([['', t('snWarrantyAll')], ['active', t('snWarrantyActive')], ['expired', t('snWarrantyExpired')]], warranty, setWarranty)}
          {list(sold, search ? t('careNotFound', { query: search }) : t('snSoldEmpty'), s => <SoldRow key={s.id} sold={s} onHistory={setHistory} />)}
        </>}
        {tab === 'claims' && <>
          {pills([['open', t('snClaimsOpen')], ['closed', t('snClaimsClosed')]], claimTab, setClaimTab)}
          {claimTab === 'open' ? list(openClaims, t('snClaimsEmpty'), c => <ClaimRow key={c.id} claim={c} />) : list(closedClaims, t('snClaimsClosedEmpty'), c => <ClaimRow key={c.id} claim={c} />)}
        </>}
      </div>
      {product && !history && <StockModal product={product} outletId={outletId} onClose={() => setProduct(null)} onHistory={setHistory} />}
      {history && <HistoryModal serial={history} onClose={() => setHistory(null)} />}
    </div>
  )
}
