import { useEffect, useState, type ReactNode } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Printer } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import Badge from '@/components/ui/Badge'
import Modal from '@/components/ui/Modal'
import { DataTable } from '@/components/ui/Table'
import PrintSheet from '@/components/pharmacy/PrintSheet'
import { LabelPrint, PrescriptionCopyPrint } from '@/components/pharmacy/PrescriptionPrint'
import { getPrescriptions, type Prescription } from '@/api/pharmacyOps'
import { usePharmacyIdentity } from '@/hooks/usePharmacy'
import { useOutletStore } from '@/store/outletStore'
import { formatCurrency, formatDate, toTitleCase } from '@/lib/utils'
import { formatQuantity } from '@/lib/money'
import { t } from '@/lib/i18n'

/** Ukuran halaman server; halaman penuh berarti mungkin masih ada berikutnya. */
const PAGE_SIZE = 30
const buttonClass = 'inline-flex min-h-11 items-center sm:min-h-9 gap-1 rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted disabled:opacity-50'

export default function PrescriptionsPage() {
  const outletId = useOutletStore(s => s.selected?.id)
  const pharmacy = usePharmacyIdentity()
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  useEffect(() => {
    const timer = setTimeout(() => { setQuery(search.trim()); setPage(1) }, 300)
    return () => clearTimeout(timer)
  }, [search])
  const [open, setOpen] = useState<Prescription | null>(null)
  const [printing, setPrinting] = useState<{ page: string; content: ReactNode } | null>(null)
  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['pharmacy-prescriptions', outletId, query, page],
    queryFn: () => getPrescriptions({ outlet_id: outletId, search: query || undefined, page }),
    placeholderData: keepPreviousData,
  })
  const printLabels = (p: Prescription, index?: number) => setPrinting({
    page: 'size: 60mm 40mm; margin: 1mm;',
    content: p.lines.filter((_, i) => index === undefined || i === index).map((line, i) => <LabelPrint key={i} prescription={p} line={line} pharmacy={pharmacy} />),
  })

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <Header title={t('apkRxTitle')} subtitle={t('apkRxSubtitle')} />
      <div className="page-content min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto p-4 md:p-6">
        <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t('apkRxSearch')} aria-label={t('apkRxSearch')}
          className="w-full max-w-md rounded-lg border border-border bg-background px-3 py-2 text-sm" />
        <DataTable<Prescription> framed serverPaginated data={data} loading={isLoading} error={error} onRetry={() => void refetch()} emptyMessage={t(query ? 'tableNoMatch' : 'apkRxEmpty')} onRowClick={setOpen}
          columns={[
            { key: 'number', label: t('pharmColPrescription'), render: p => <div><p className="font-medium">{p.number || p.bill_number}</p>{p.number && <p className="text-xs text-muted-foreground">{p.bill_number}</p>}</div> },
            { key: 'created_at', label: t('pharmColDate'), render: p => formatDate(p.created_at) },
            { key: 'patient_name', label: t('pharmColPatient'), render: p => p.patient_name || '—' },
            { key: 'doctor_name', label: t('pharmColDoctor'), render: p => p.doctor_name || '—' },
            { key: 'lines', label: 'R/', render: p => <div className="flex items-center gap-2">{formatQuantity(p.lines.length)}{p.lines.some(l => l.kind === 'COMPOUND') && <Badge variant="blue">{t('apkRxCompound')}</Badge>}</div> },
            { key: 'fee', label: t('apkRxFee'), render: p => formatCurrency(p.tuslah + p.embalase) },
          ]} />
        {(page > 1 || data.length === PAGE_SIZE) && (
          <div className="flex items-center justify-end gap-2">
            <button type="button" className={buttonClass} disabled={page === 1} onClick={() => setPage(p => p - 1)}>{t('apkPrev')}</button>
            <span className="text-sm text-muted-foreground">{page}</span>
            <button type="button" className={buttonClass} disabled={data.length < PAGE_SIZE} onClick={() => setPage(p => p + 1)}>{t('apkNext')}</button>
          </div>
        )}
      </div>
      {open && (
        <Modal open onClose={() => setOpen(null)} title={t('apkRxDetail', { number: open.number || open.bill_number })} size="lg">
          <div className="space-y-4">
            <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {([
                [t('pharmColPatient'), [open.patient_name, open.patient_age].filter(Boolean).join(' · ')],
                [t('pharmColDoctor'), [open.doctor_name, open.doctor_license].filter(Boolean).join(' · ')],
                [t('apkAddress'), open.patient_address], [t('apkPhone'), open.patient_phone],
                [t('apkRxDate'), open.prescribed_on ? formatDate(open.prescribed_on) : ''], [t('labelNote'), open.note],
              ] as const).filter(([, value]) => value).map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd>{value}</dd></div>)}
            </dl>
            <div className="divide-y divide-border rounded-lg border border-border">
              {open.lines.map((line, i) => (
                <div key={i} className="flex flex-wrap items-start justify-between gap-3 p-3">
                  <div className="text-sm">
                    <p className="font-medium">{toTitleCase(line.name)} · {formatQuantity(line.quantity)} {line.unit}</p>
                    {line.kind === 'COMPOUND' && <p className="text-muted-foreground">{line.components.map(c => `${toTitleCase(c.name)}${c.dose ? ` ${c.dose}` : ''} (${formatQuantity(c.quantity)})`).join(' + ')}</p>}
                    <p>{[line.signa, line.instruction].filter(Boolean).join(', ') || '—'}</p>
                    {line.external_use && <Badge variant="blue">{t('apkRxExternal')}</Badge>}
                  </div>
                  <button type="button" className={buttonClass} onClick={() => printLabels(open, i)}><Printer size={14} />{t('apkRxLabel')}</button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              {open.lines.length > 1 && <button type="button" className={buttonClass} onClick={() => printLabels(open)}><Printer size={14} />{t('apkRxAllLabels')}</button>}
              <button type="button" className={buttonClass} onClick={() => setPrinting({ page: 'size: A5; margin: 10mm;', content: <PrescriptionCopyPrint prescription={open} pharmacy={pharmacy} /> })}><Printer size={14} />{t('apkRxCopy')}</button>
            </div>
          </div>
        </Modal>
      )}
      {printing && <PrintSheet page={printing.page} onDone={() => setPrinting(null)}>{printing.content}</PrintSheet>}
    </div>
  )
}
