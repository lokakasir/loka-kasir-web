import { useId, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus, Printer } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import Badge from '@/components/ui/Badge'
import Modal from '@/components/ui/Modal'
import { ActionButton } from '@/components/ui/RowActions'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { DataTable } from '@/components/ui/Table'
import VoidReasonModal from '@/components/finance/VoidReasonModal'
import OrderLetterPrint from '@/components/pharmacy/OrderLetterPrint'
import PrintSheet from '@/components/pharmacy/PrintSheet'
import { createOrderLetters, getOrderLetters, voidOrderLetter, type OrderLetter } from '@/api/pharmacyOps'
import { getPurchaseOrders } from '@/api/purchaseOrders'
import { usePharmacyIdentity } from '@/hooks/usePharmacy'
import { useOutletStore } from '@/store/outletStore'
import { formatDate, getErrorMessage, todayISODate, toTitleCase } from '@/lib/utils'
import { formatQuantity } from '@/lib/money'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'

const typeLabel = (type: OrderLetter['letter_type']) => t(`apkLetter${type}` as MessageKey)
const inputClass = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm'

/** Surat dibuat dari satu pembelian; server memecahnya menurut golongan obat. */
function CreateLetterModal({ initialPo, onClose, onCreated }: { initialPo: string; onClose: () => void; onCreated: (letters: OrderLetter[]) => void }) {
  const fieldId = useId()
  const outletId = useOutletStore(s => s.selected?.id)
  const [poId, setPoId] = useState(initialPo)
  const [date, setDate] = useState(todayISODate)
  const [note, setNote] = useState('')
  const orders = useQuery({
    queryKey: ['purchase-orders', 'pharmacy-letter'],
    queryFn: () => getPurchaseOrders({ page: 1, limit: 100 }),
    select: r => (r.data.data ?? []).filter(po => po.status !== 'cancelled'),
  })
  const create = useMutation({
    mutationFn: () => createOrderLetters({ purchase_order_id: poId, letter_date: date, note: note.trim() }, outletId),
    onSuccess: letters => { toast.success(t('apkLetterCreated', { count: letters.length })); onCreated(letters) },
    onError: err => toast.error(getErrorMessage(err)),
  })
  return (
    <Modal open onClose={onClose} title={t('apkLetterCreate')}>
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">{t('apkLetterSplitHint')}</p>
        <div>
          <label htmlFor={`${fieldId}-po`} className="mb-1 block text-sm font-medium">{t('apkPurchase')}</label>
          <SearchableSelect id={`${fieldId}-po`} className="w-full" value={poId} onChange={setPoId} clearable={false} label={t('apkPurchase')}
            options={(orders.data ?? []).map(po => ({ value: po.id, label: `${po.po_number} · ${po.supplier?.name ?? t('poNoSupplier')} · ${formatDate(po.order_date)}` }))} />
        </div>
        <div>
          <label htmlFor={`${fieldId}-date`} className="mb-1 block text-sm font-medium">{t('apkLetterDate')}</label>
          <input id={`${fieldId}-date`} type="date" className={inputClass} value={date} onChange={e => setDate(e.target.value)} />
        </div>
        <div>
          <label htmlFor={`${fieldId}-note`} className="mb-1 block text-sm font-medium">{t('labelNote')}</label>
          <input id={`${fieldId}-note`} className={inputClass} value={note} maxLength={500} onChange={e => setNote(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 text-sm">{t('actionCancel')}</button>
          <button type="button" disabled={!poId || !date || create.isPending} onClick={() => create.mutate()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
            {create.isPending ? t('saving') : t('apkLetterCreate')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

export default function OrderLettersPage() {
  const qc = useQueryClient()
  const outletId = useOutletStore(s => s.selected?.id)
  const identity = usePharmacyIdentity()
  const [params, setParams] = useSearchParams()
  const poId = params.get('po') ?? ''
  const [creating, setCreating] = useState(Boolean(poId))
  const [printing, setPrinting] = useState<OrderLetter[] | null>(null)
  const [voiding, setVoiding] = useState<OrderLetter | null>(null)
  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['pharmacy-letters', outletId], queryFn: () => getOrderLetters({ outlet_id: outletId }),
  })
  const refresh = () => qc.invalidateQueries({ queryKey: ['pharmacy-letters'] })
  const voidMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => voidOrderLetter(id, reason),
    onSuccess: () => { toast.success(t('apkLetterVoided')); setVoiding(null); void refresh() },
    onError: err => toast.error(getErrorMessage(err)),
  })
  const closeCreate = () => { setCreating(false); if (poId) setParams({}, { replace: true }) }
  const incomplete = !identity.pharmacist_name || !identity.pharmacist_license || !identity.pharmacy_license

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <Header title={t('apkLettersTitle')} subtitle={t('apkLettersSubtitle')} />
      <div className="page-content min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto p-4 md:p-6">
        {incomplete && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/20 dark:text-amber-300">{t('apkIdentityMissing')}</p>}
        <button type="button" onClick={() => setCreating(true)} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
          <Plus size={16} />{t('apkLetterCreate')}
        </button>
        <DataTable<OrderLetter> framed data={data} loading={isLoading} error={error} onRetry={() => void refetch()} emptyMessage={t('apkLettersEmpty')}
          columns={[
            { key: 'number', label: t('apkLetterNumber'), render: l => (
              <div>
                <p className={`font-medium md:whitespace-nowrap ${l.voided_at ? 'text-muted-foreground line-through' : ''}`}>{l.number}</p>
                <p className="text-xs text-muted-foreground">{formatDate(l.letter_date)}</p>
                {l.voided_at && <p className="text-xs text-red-600 dark:text-red-400">{t('apkVoidedBecause', { reason: l.void_reason ?? '' })}</p>}
              </div>
            ) },
            { key: 'letter_type', label: t('apkLetterType'), render: l => <Badge variant={l.letter_type === 'REGULER' ? 'gray' : 'yellow'}>{typeLabel(l.letter_type)}</Badge> },
            { key: 'supplier_name', label: t('apkPbf'), render: l => <div><p>{l.supplier_name || '—'}</p>{l.po_number && <p className="text-xs text-muted-foreground">{l.po_number}</p>}</div> },
            { key: 'lines', label: t('pharmProduct'), sortable: false, render: l => (
              <div className="max-w-md text-sm">
                {l.lines.map((line, i) => <p key={i}>{toTitleCase(line.name)} · {formatQuantity(line.quantity)} {line.unit}{line.pack_size ? ` @ ${formatQuantity(line.pack_size)} ${line.pack_unit ?? ''}` : ''}</p>)}
                {!l.voided_at && !!l.missing?.length && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{t('apkLetterMissing', { fields: l.missing.map(code => t(`apkMissing_${code}` as MessageKey)).join(', ') })}</p>}
              </div>
            ) },
            { key: 'actions', label: t('labelActions'), render: l => (
              <div className="flex flex-wrap gap-1">
                <ActionButton variant="edit" onClick={() => setPrinting([l])}><Printer size={14} className="mr-1" />{t('apkPrint')}</ActionButton>
                {!l.voided_at && <ActionButton variant="delete" onClick={() => setVoiding(l)}>{t('apkVoid')}</ActionButton>}
              </div>
            ) },
          ]} />
      </div>
      {creating && <CreateLetterModal initialPo={poId} onClose={closeCreate} onCreated={letters => { closeCreate(); void refresh(); setPrinting(letters) }} />}
      <VoidReasonModal open={voiding !== null} onClose={() => setVoiding(null)} pending={voidMut.isPending} title={t('apkLetterVoidTitle')}
        hint={t('apkLetterVoidHint')} summary={voiding?.number} confirmLabel={t('apkVoid')}
        onConfirm={reason => voiding && voidMut.mutate({ id: voiding.id, reason })} />
      {printing && <PrintSheet page="size: A4; margin: 15mm;" onDone={() => setPrinting(null)}>{printing.map(l => <OrderLetterPrint key={l.id} letter={l} />)}</PrintSheet>}
    </div>
  )
}
