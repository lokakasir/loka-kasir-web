import { useId, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import Badge from '@/components/ui/Badge'
import Modal from '@/components/ui/Modal'
import NumericInput from '@/components/ui/NumericInput'
import { ActionButton } from '@/components/ui/RowActions'
import SearchableSelect from '@/components/ui/SearchableSelect'
import QueryErrorState from '@/components/ui/QueryErrorState'
import { DataTable } from '@/components/ui/Table'
import VoidReasonModal from '@/components/finance/VoidReasonModal'
import {
  applyReturnCredit, closeReturnCredit, createPurchaseReturn, getPurchaseReturns, getReturnable, voidPurchaseReturn,
  type PurchaseReturn, type ReturnableItem, type ReturnReason,
} from '@/api/pharmacyOps'
import { getBatches } from '@/api/pharmacy'
import { getPurchaseOrders, searchPOProducts } from '@/api/purchaseOrders'
import { getSuppliers } from '@/api/suppliers'
import { useOutletStore } from '@/store/outletStore'
import { newIdempotencyKey } from '@/lib/cashBook'
import { parseNumericInput, validWholeNumberInput } from '@/lib/materialUnits'
import { formatCurrency, formatDate, getErrorMessage, toTitleCase } from '@/lib/utils'
import { formatQuantity } from '@/lib/money'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'

const REASONS: ReturnReason[] = ['EXPIRED', 'DAMAGED', 'WRONG_ITEM', 'RECALL', 'OTHER']
const reasonLabel = (reason: ReturnReason) => t(`apkReturn${reason}` as MessageKey)
const inputClass = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm'

/** `limit` dicatat bersama isiannya: paling banyak sebanyak ini dari batch itu. */
interface LineValue { batchId: string; quantity: string; limit: number }
const overLimit = (v: LineValue) => parseNumericInput(v.quantity) > v.limit

/** Satu barang dari pembelian: pilih batch fisiknya dan jumlah yang dikembalikan. */
function ReturnLine({ item, outletId, value, onChange, loose = false }: {
  item: ReturnableItem
  /** Tanpa pembelian tercatat: batasnya stok, bukan jumlah yang pernah diterima. */
  loose?: boolean
  outletId: string
  value?: LineValue
  onChange: (next: LineValue) => void
}) {
  const fieldId = useId()
  const left = item.received - item.returned
  const batches = useQuery({
    queryKey: ['pharmacy-batches', item.product_id, outletId],
    queryFn: () => getBatches(item.product_id, outletId).then(r => r.data.data ?? []),
  })
  const stocked = (batches.data ?? []).filter(b => b.quantity > 0 && (b.product_variant_id ?? null) === (item.variant_id ?? null))
  // Awalnya batch yang paling dekat kedaluwarsa, bukan "Tanpa batch": retur
  // tanpa batch membiarkan lot yang sudah dikembalikan tetap tampil di papan
  // kedaluwarsa.
  const batchId = value?.batchId ?? [...stocked].sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))[0]?.id ?? ''
  const limitOf = (id: string) => Math.min(left, stocked.find(b => b.id === id)?.quantity ?? left)
  const limit = limitOf(batchId)
  const quantity = value?.quantity ?? ''
  const over = parseNumericInput(quantity) > limit
  return (
    <div className="grid grid-cols-[1fr_6rem] gap-2 py-3 sm:grid-cols-[1fr_14rem_6rem] sm:items-start">
      <div className="col-span-2 sm:col-span-1">
        <p className="text-sm font-medium">{toTitleCase(item.name)}</p>
        <p className="text-xs text-muted-foreground">{t(loose ? 'apkReturnStock' : 'apkReturnLeft', { count: formatQuantity(left) })} · {formatCurrency(item.unit_cost)}</p>
      </div>
      <SearchableSelect size="sm" className="w-full min-w-0" value={batchId} disabled={batches.isPending} onChange={id => onChange({ batchId: id, quantity, limit: limitOf(id) })} clearable={false} label={`${t('pharmBatchCode')} ${toTitleCase(item.name)}`}
        options={[...stocked.map(b => ({ value: b.id, label: `${b.batch_code} · ${formatDate(b.expiry_date)}`, hint: t('apkReturnStock', { count: formatQuantity(b.quantity) }) })), { value: '', label: t('apkReturnNoBatch') }]} />
      <div>
        <NumericInput type="number" min={0} max={limit} className={`${inputClass} text-right ${over ? 'border-red-500' : ''}`} value={quantity} placeholder="0" disabled={left <= 0 || batches.isPending}
          aria-label={`${t('pharmQuantity')} ${toTitleCase(item.name)}`} aria-invalid={over} aria-describedby={over ? `${fieldId}-error` : undefined}
          onChange={e => onChange({ batchId, quantity: e.target.value, limit })} />
        {over && <p id={`${fieldId}-error`} role="alert" className="mt-1 text-right text-xs text-red-600 dark:text-red-400">{t('apkReturnMax', { count: formatQuantity(limit) })}</p>}
      </div>
    </div>
  )
}

function CreateReturnModal({ initialPo, outletId, onClose, onSaved }: { initialPo: string; outletId: string; onClose: () => void; onSaved: () => void }) {
  const fieldId = useId()
  // Satu kunci per formulir: simpan yang ditekan dua kali tidak mengurangi stok dua kali.
  const [key] = useState(newIdempotencyKey)
  const [poId, setPoId] = useState(initialPo)
  // Stok lama sering tidak punya pembelian di sini; returnya tetap harus bisa
  // dicatat, dengan PBF dipilih sendiri dan harga dari harga modal terakhir.
  const [loose, setLoose] = useState(false)
  const [supplierId, setSupplierId] = useState('')
  const [search, setSearch] = useState('')
  const [looseItems, setLooseItems] = useState<ReturnableItem[]>([])
  const suppliers = useQuery({ queryKey: ['suppliers-all'], queryFn: () => getSuppliers({ page: 1, limit: 200 }), enabled: loose })
  const found = useQuery({
    queryKey: ['po-products-search', search, outletId],
    queryFn: () => searchPOProducts({ search, outlet_id: outletId, limit: 20 }),
    enabled: loose && !!search.trim(),
  })
  const choices: ReturnableItem[] = (found.data?.data.data ?? []).flatMap((o): ReturnableItem[] => o.has_variant
    ? o.variants.map(v => ({ purchase_order_item_id: `${o.product_id}:${v.id}`, product_id: o.product_id, variant_id: v.id, name: `${o.name} — ${v.name}`, received: v.stock, returned: 0, unit_cost: v.last_unit_cost ?? v.current_cost ?? 0 }))
    : [{ purchase_order_item_id: o.product_id, product_id: o.product_id, variant_id: null, name: o.name, received: o.stock, returned: 0, unit_cost: o.last_unit_cost ?? o.current_cost ?? 0 }])
  const [reason, setReason] = useState<ReturnReason>('EXPIRED')
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<Record<string, LineValue>>({})
  const orders = useQuery({
    queryKey: ['purchase-orders', 'pharmacy-return'],
    queryFn: () => getPurchaseOrders({ page: 1, limit: 100 }),
    select: r => (r.data.data ?? []).filter(po => po.status === 'received' || po.status === 'partial_received'),
  })
  const items = useQuery({ queryKey: ['pharmacy-returnable', poId], queryFn: () => getReturnable(poId), enabled: !!poId && !loose })
  const rows = loose ? looseItems : poId ? items.data : undefined
  const picked = (rows ?? []).flatMap(item => {
    const line = lines[item.purchase_order_item_id]
    return line && parseNumericInput(line.quantity) > 0 ? [{ item, line, quantity: parseNumericInput(line.quantity) }] : []
  })
  const valid = (!loose || !!supplierId) && picked.length > 0 && picked.every(p => validWholeNumberInput(p.line.quantity, 1) && !overLimit(p.line))
  const total = picked.reduce((sum, p) => sum + p.quantity * p.item.unit_cost, 0)
  const save = useMutation({
    mutationFn: () => createPurchaseReturn({
      ...(loose ? { supplier_id: supplierId } : { purchase_order_id: poId }), reason, note: note.trim(), idempotency_key: key,
      lines: picked.map(p => ({
        ...(loose ? { unit_cost: p.item.unit_cost } : { purchase_order_item_id: p.item.purchase_order_item_id }), product_id: p.item.product_id, variant_id: p.item.variant_id,
        batch_id: p.line.batchId || undefined, quantity: p.quantity,
      })),
    }, outletId),
    onSuccess: saved => { toast.success(t('apkReturnSaved', { number: saved.number })); onSaved() },
    onError: err => toast.error(getErrorMessage(err)),
  })
  return (
    <Modal open onClose={onClose} title={t('apkReturnCreate')} size="lg">
      <div className="space-y-4">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-primary" checked={loose} onChange={e => { setLoose(e.target.checked); setLines({}) }} />
          {t('apkReturnLoose')}
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {loose ? <div>
            <label htmlFor={`${fieldId}-supplier`} className="mb-1 block text-sm font-medium">{t('apkPbf')}</label>
            <SearchableSelect id={`${fieldId}-supplier`} className="w-full" value={supplierId} onChange={setSupplierId} clearable={false} label={t('apkPbf')}
              options={(suppliers.data?.data.data ?? []).map(s => ({ value: s.id, label: s.name }))} />
          </div> : <div>
            <label htmlFor={`${fieldId}-po`} className="mb-1 block text-sm font-medium">{t('apkPurchase')}</label>
            <SearchableSelect id={`${fieldId}-po`} className="w-full" value={poId} onChange={id => { setPoId(id); setLines({}) }} clearable={false} label={t('apkPurchase')}
              options={(orders.data ?? []).map(po => ({ value: po.id, label: `${po.po_number} · ${po.supplier?.name ?? t('poNoSupplier')}`, hint: formatDate(po.order_date) }))} />
          </div>}
          <div>
            <label htmlFor={`${fieldId}-reason`} className="mb-1 block text-sm font-medium">{t('apkReason')}</label>
            <SearchableSelect id={`${fieldId}-reason`} className="w-full" value={reason} onChange={v => setReason(v as ReturnReason)} clearable={false} label={t('apkReason')}
              options={REASONS.map(r => ({ value: r, label: reasonLabel(r) }))} />
          </div>
        </div>
        {loose && (
          <div className="space-y-1">
            <label htmlFor={`${fieldId}-search`} className="mb-1 block text-sm font-medium">{t('apkReturnAddItem')}</label>
            <input id={`${fieldId}-search`} type="search" className={inputClass} value={search} onChange={e => setSearch(e.target.value)} placeholder={t('poSearchProduct')} />
            <QueryErrorState error={found.error} onRetry={found.refetch} />
            {found.isFetching && <p role="status" className="px-3 py-2 text-sm text-muted-foreground">{t('loading')}</p>}
            {found.isSuccess && !found.isFetching && choices.length === 0 && <p role="status" className="px-3 py-2 text-sm text-muted-foreground">{t('tableNoMatch')}</p>}
            {choices.filter(c => !looseItems.some(i => i.purchase_order_item_id === c.purchase_order_item_id)).map(choice => (
              <button key={choice.purchase_order_item_id} type="button" onClick={() => { setLooseItems(prev => [...prev, choice]); setSearch('') }}
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted sm:min-h-9"><span>{choice.name}</span><span className="shrink-0 text-muted-foreground">{t('apkReturnStock', { count: formatQuantity(choice.received) })}</span></button>
            ))}
          </div>
        )}
        <QueryErrorState error={items.error} onRetry={items.refetch} />
        {rows && rows.length + (loose ? 0 : 1) > 0 && (
          <div className="divide-y divide-border rounded-lg border border-border px-3">
            {rows.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">{t('apkReturnNothing')}</p>}
            {rows.map(item => (
              <ReturnLine key={item.purchase_order_item_id} item={item} outletId={outletId} loose={loose}
                value={lines[item.purchase_order_item_id]}
                onChange={next => setLines(prev => ({ ...prev, [item.purchase_order_item_id]: next }))} />
            ))}
          </div>
        )}
        <div>
          <label htmlFor={`${fieldId}-note`} className="mb-1 block text-sm font-medium">{t('labelNote')}</label>
          <input id={`${fieldId}-note`} className={inputClass} value={note} maxLength={500} onChange={e => setNote(e.target.value)} />
        </div>
        <p className="text-sm text-muted-foreground">{t('apkReturnEffect')}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">{formatCurrency(total)}</p>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 text-sm">{t('actionCancel')}</button>
            <button type="button" disabled={!valid || save.isPending} onClick={() => save.mutate()}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{save.isPending ? t('saving') : t('apkReturnSave')}</button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

/** Sisa kredit dipakai memotong hutang pembelian lain dari PBF yang sama. */
function ApplyCreditModal({ target, onClose, onDone }: { target: PurchaseReturn; onClose: () => void; onDone: () => void }) {
  const [poId, setPoId] = useState('')
  const orders = useQuery({
    queryKey: ['purchase-orders', 'pharmacy-credit'],
    queryFn: () => getPurchaseOrders({ page: 1, limit: 100 }),
    select: r => (r.data.data ?? []).filter(po => po.supplier?.id === target.supplier_id && (po.payable_balance ?? 0) > 0),
  })
  const apply = useMutation({
    mutationFn: () => applyReturnCredit(target.id, poId),
    onSuccess: () => { toast.success(t('apkCreditApplied')); onDone() },
    onError: err => toast.error(getErrorMessage(err)),
  })
  return (
    <Modal open onClose={onClose} title={t('apkCreditApply')} size="sm">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">{t('apkCreditApplyHint', { amount: formatCurrency(target.remaining_credit), supplier: target.supplier_name })}</p>
        {orders.data?.length === 0
          ? <p className="text-sm">{t('apkCreditNoOrder')}</p>
          : <SearchableSelect className="w-full" value={poId} onChange={setPoId} clearable={false} label={t('apkPurchase')}
              options={(orders.data ?? []).map(po => ({ value: po.id, label: `${po.po_number} · ${formatCurrency(po.payable_balance ?? 0)}` }))} />}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 text-sm">{t('actionCancel')}</button>
          <button type="button" disabled={!poId || apply.isPending} onClick={() => apply.mutate()} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{t('apkCreditApply')}</button>
        </div>
      </div>
    </Modal>
  )
}

export default function PurchaseReturnsPage() {
  const qc = useQueryClient()
  const outletId = useOutletStore(s => s.selected?.id)
  const [params, setParams] = useSearchParams()
  const poId = params.get('po') ?? ''
  const [creating, setCreating] = useState(Boolean(poId))
  const [applying, setApplying] = useState<PurchaseReturn | null>(null)
  const [reasonFor, setReasonFor] = useState<{ kind: 'void' | 'close'; row: PurchaseReturn } | null>(null)
  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['pharmacy-returns', outletId], queryFn: () => getPurchaseReturns({ outlet_id: outletId }),
  })
  const refresh = () => {
    const prefixes = ['pharmacy', 'purchase-order', 'outlet-stock', 'product', 'supplier-payables', 'purchase-report', 'stock']
    void qc.invalidateQueries({ predicate: q => prefixes.some(p => String(q.queryKey[0]).startsWith(p)) })
  }
  const closeCreate = () => { setCreating(false); if (poId) setParams({}, { replace: true }) }
  const reasonMut = useMutation({
    mutationFn: ({ kind, id, reason }: { kind: 'void' | 'close'; id: string; reason: string }) => kind === 'void' ? voidPurchaseReturn(id, reason) : closeReturnCredit(id, reason),
    onSuccess: () => { toast.success(t('saved')); setReasonFor(null); refresh() },
    onError: err => toast.error(getErrorMessage(err)),
  })

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <Header title={t('apkReturnsTitle')} subtitle={t('apkReturnsSubtitle')} />
      <div className="page-content min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto p-4 md:p-6">
        {outletId
          ? <button type="button" onClick={() => setCreating(true)} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><Plus size={16} />{t('apkReturnCreate')}</button>
          : <p className="text-sm text-muted-foreground">{t('apkPickOutlet')}</p>}
        <DataTable<PurchaseReturn> framed data={data} loading={isLoading} error={error} onRetry={() => void refetch()} emptyMessage={t('apkReturnsEmpty')}
          columns={[
            { key: 'number', label: t('apkReturnNumber'), render: r => (
              <div>
                <p className={`font-medium md:whitespace-nowrap ${r.voided_at ? 'text-muted-foreground line-through' : ''}`}>{r.number}</p>
                <p className="text-xs text-muted-foreground">{formatDate(r.returned_at)}</p>
                {r.voided_at && <p className="text-xs text-red-600 dark:text-red-400">{t('apkVoidedBecause', { reason: r.void_reason ?? '' })}</p>}
              </div>
            ) },
            { key: 'supplier_name', label: t('apkPbf'), render: r => <div><p>{r.supplier_name || '—'}</p>{r.po_number && <p className="text-xs text-muted-foreground">{r.po_number}</p>}</div> },
            { key: 'lines', label: t('pharmProduct'), sortable: false, render: r => (
              <div className="max-w-md text-sm">
                {(r.lines ?? []).map((l, i) => <p key={i}>{toTitleCase(l.name)} · {formatQuantity(l.quantity)}{l.batch_code ? ` · ${l.batch_code}` : ''}</p>)}
                <p className="text-xs text-muted-foreground">{reasonLabel(r.reason)}</p>
              </div>
            ) },
            { key: 'amount', label: t('apkReturnValue'), render: r => <span className="font-semibold">{formatCurrency(r.amount)}</span> },
            { key: 'remaining_credit', label: t('apkCreditLeft'), render: r => r.voided_at ? '—' : r.credit_closed_at
              ? <div><Badge variant="gray">{t('apkCreditClosed')}</Badge><p className="text-xs text-muted-foreground">{r.credit_close_note}</p></div>
              : r.remaining_credit > 0 ? (
                <div>
                  <p className="font-semibold">{formatCurrency(r.remaining_credit)}</p>
                  <div className="-mx-3 flex flex-wrap justify-end md:flex-col md:items-start md:whitespace-nowrap">
                    {r.supplier_id && <ActionButton variant="edit" onClick={() => setApplying(r)}>{t('apkCreditApply')}</ActionButton>}
                    <ActionButton onClick={() => setReasonFor({ kind: 'close', row: r })}>{t('apkCreditClose')}</ActionButton>
                  </div>
                </div>
              ) : <Badge variant="green">{t('apkCreditSettled')}</Badge> },
            { key: 'actions', label: t('labelActions'), render: r => !r.voided_at && (
              <div className="flex flex-wrap gap-1">
                <ActionButton variant="delete" onClick={() => setReasonFor({ kind: 'void', row: r })}>{t('apkVoid')}</ActionButton>
              </div>
            ) },
          ]} />
      </div>
      {creating && outletId && <CreateReturnModal initialPo={poId} outletId={outletId} onClose={closeCreate} onSaved={() => { closeCreate(); refresh() }} />}
      {applying && <ApplyCreditModal target={applying} onClose={() => setApplying(null)} onDone={() => { setApplying(null); refresh() }} />}
      <VoidReasonModal open={reasonFor !== null} onClose={() => setReasonFor(null)} pending={reasonMut.isPending} summary={reasonFor?.row.number}
        title={reasonFor?.kind === 'close' ? t('apkCreditClose') : t('apkReturnVoidTitle')}
        hint={reasonFor?.kind === 'close' ? t('apkCreditCloseHint') : t('apkReturnVoidHint')}
        confirmLabel={reasonFor?.kind === 'close' ? t('apkCreditClose') : t('apkVoid')}
        onConfirm={reason => reasonFor && reasonMut.mutate({ kind: reasonFor.kind, id: reasonFor.row.id, reason })} />
    </div>
  )
}
