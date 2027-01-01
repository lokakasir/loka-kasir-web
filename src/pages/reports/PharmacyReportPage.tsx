import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Header from '@/components/layout/Header'
import { DataTable } from '@/components/ui/Table'
import ReportDateRange from '@/components/reports/ReportDateRange'
import { getControlledLedger, getDrugClassReport, type ControlledLedgerRow, type DrugClassSalesRow } from '@/api/pharmacy'
import { getPareto, getSipnap, type NarcoticsRow, type ParetoRow } from '@/api/pharmacyOps'
import { useOutletStore } from '@/store/outletStore'
import { drugClassAccent } from '@/lib/constants'
import { monthStartISO } from '@/lib/reportRange'
import { formatCurrency, formatDate, todayISODate, toTitleCase } from '@/lib/utils'
import { formatQuantity } from '@/lib/money'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'

const classLabel = (c: string) => (c ? t(`drugClass${c}` as MessageKey) : t('pharmClassUnset'))

type Tab = 'class' | 'controlled' | 'sipnap' | 'pareto'
const TABS: { key: Tab; label: MessageKey }[] = [
  { key: 'class', label: 'pharmReportByClassShort' },
  { key: 'controlled', label: 'pharmReportControlledShort' },
  { key: 'sipnap', label: 'apkSipnapTab' },
  { key: 'pareto', label: 'apkParetoTab' },
]
const PARETO_TONE = {
  A: 'border-green-300 bg-green-50 text-green-800 dark:border-green-500/30 dark:bg-green-500/15 dark:text-green-300',
  B: 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
  C: 'border-border bg-muted text-muted-foreground',
}

/**
 * Laporan Apotek — padanan layar di aplikasi kasir:
 * rekap penjualan per golongan obat, dan catatan keluar narkotika &
 * psikotropika (tanggal, batch, pasien, dokter, nomor resep) yang wajib
 * disimpan apotek untuk pelaporan.
 */
export default function PharmacyReportPage() {
  const outletId = useOutletStore(s => s.selected?.id)
  const [tab, setTab] = useState<Tab>('class')
  const [month, setMonth] = useState(() => todayISODate().slice(0, 7))
  const [range, setRange] = useState({ from: monthStartISO(), to: todayISODate() })
  const params = { outlet_id: outletId, start_date: range.from, end_date: range.to }

  const byClass = useQuery({
    queryKey: ['pharmacy-drug-class', params],
    queryFn: () => getDrugClassReport(params),
    select: r => r.data.data ?? [],
    enabled: tab === 'class',
  })
  const controlled = useQuery({
    queryKey: ['pharmacy-controlled', params],
    queryFn: () => getControlledLedger(params),
    select: r => r.data.data ?? [],
    enabled: tab === 'controlled',
  })
  const sipnap = useQuery({
    queryKey: ['pharmacy-sipnap', outletId, month],
    queryFn: () => getSipnap({ outlet_id: outletId, month }),
    enabled: tab === 'sipnap' && !!month,
  })
  const pareto = useQuery({
    queryKey: ['pharmacy-pareto', params],
    queryFn: () => getPareto(params),
    enabled: tab === 'pareto',
  })
  const subtitle = `${formatDate(range.from)} – ${formatDate(range.to)}`

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('pharmReportTitle')} subtitle={t('pharmReportSubtitle')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-wrap gap-2">
            {TABS.map(({ key: k, label }) => (
              <button key={k} type="button" onClick={() => setTab(k)} data-pharm-tab={k}
                className={`px-3 py-1.5 text-sm rounded-full border ${tab === k ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>
                {t(label)}
              </button>
            ))}
          </div>
          {tab === 'sipnap' ? (
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">{t('apkMonth')}</span>
              <input type="month" value={month} max={todayISODate().slice(0, 7)} onChange={e => setMonth(e.target.value)}
                className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm text-foreground" />
            </label>
          ) : <ReportDateRange from={range.from} to={range.to} maxDate={todayISODate()} onChange={setRange} />}
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          {tab === 'class' ? (
            <DataTable<DrugClassSalesRow>
              data={byClass.data ?? []} loading={byClass.isLoading} error={byClass.error} onRetry={() => void byClass.refetch()}
              emptyMessage={t('pharmReportEmpty')}
              exportOptions={{
                filename: `penjualan-golongan-obat-${range.from}-${range.to}`, title: t('pharmReportByClass'), subtitle,
                rows: rows => rows.map(r => ({
                  [t('pharmDrugClass')]: classLabel(r.drug_class),
                  [t('pharmColItems')]: r.item_count,
                  [t('pharmColQtySold')]: r.quantity_sold,
                  [t('pharmColRevenue')]: r.revenue,
                })),
              }}
              columns={[
                { key: 'drug_class', label: t('pharmDrugClass'), sortValue: r => classLabel(r.drug_class), render: r => (
                  <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${drugClassAccent(r.drug_class)}`}>{classLabel(r.drug_class)}</span>
                ) },
                { key: 'item_count', label: t('pharmColItems'), render: r => formatQuantity(r.item_count) },
                { key: 'quantity_sold', label: t('pharmColQtySold'), render: r => formatQuantity(r.quantity_sold) },
                { key: 'revenue', label: t('pharmColRevenue'), render: r => <span className="font-semibold">{formatCurrency(r.revenue)}</span> },
              ]}
            />
          ) : tab === 'sipnap' ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">{t('apkSipnapHint')}</p>
              <DataTable<NarcoticsRow>
                data={sipnap.data?.rows ?? []} loading={sipnap.isLoading} error={sipnap.error} onRetry={() => void sipnap.refetch()}
                emptyMessage={t('apkSipnapEmpty')}
                exportOptions={{
                  filename: `rekap-sipnap-${month}`, title: t('apkSipnapTitle'), subtitle: month, withTotal: false,
                  rows: rows => rows.map(r => ({
                    [t('pharmProduct')]: r.name, [t('pharmDrugClass')]: classLabel(r.drug_class), [t('pharmActiveIngredient')]: r.active_substance,
                    [t('apkStrengthForm')]: r.strength_form, [t('labelUnit')]: r.unit, [t('apkOpening')]: r.opening, [t('apkInPbf')]: r.received_pbf,
                    [t('apkInOther')]: r.received_other, [t('apkOutSale')]: r.dispensed, [t('apkOutReturn')]: r.returned_pbf, [t('apkOutOther')]: r.other_out, [t('apkClosing')]: r.closing,
                  })),
                }}
                columns={[
                  { key: 'name', label: t('pharmProduct'), render: r => (
                    <div><p className="font-medium">{toTitleCase(r.name)}</p><p className="text-xs text-muted-foreground">{[r.drug_class && classLabel(r.drug_class), r.special_class && t(`apkSpecial${r.special_class}` as MessageKey), r.active_substance, r.strength_form].filter(Boolean).join(' · ')}</p></div>
                  ) },
                  { key: 'opening', label: t('apkOpening'), render: r => formatQuantity(r.opening) },
                  { key: 'received_pbf', label: t('apkInPbf'), render: r => formatQuantity(r.received_pbf) },
                  { key: 'received_other', label: t('apkInOther'), render: r => formatQuantity(r.received_other) },
                  { key: 'dispensed', label: t('apkOutSale'), render: r => formatQuantity(r.dispensed) },
                  { key: 'returned_pbf', label: t('apkOutReturn'), render: r => formatQuantity(r.returned_pbf) },
                  { key: 'other_out', label: t('apkOutOther'), render: r => formatQuantity(r.other_out) },
                  { key: 'closing', label: t('apkClosing'), render: r => <span className="font-semibold">{formatQuantity(r.closing)}</span> },
                ]}
              />
            </div>
          ) : tab === 'pareto' ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">{t('apkParetoHint')}</p>
              <DataTable<ParetoRow>
                data={pareto.data?.rows ?? []} loading={pareto.isLoading} error={pareto.error} onRetry={() => void pareto.refetch()}
                emptyMessage={t('pharmReportEmpty')}
                exportOptions={{
                  filename: `pareto-obat-${range.from}-${range.to}`, title: t('apkParetoTab'), subtitle, withTotal: false,
                  rows: rows => rows.map(r => ({
                    [t('apkParetoClass')]: r.class, [t('pharmProduct')]: r.name, [t('pharmColQtySold')]: r.quantity, [t('pharmColRevenue')]: r.revenue,
                    [t('apkProfit')]: r.profit, [t('apkShare')]: r.share, [t('apkStock')]: r.stock,
                  })),
                }}
                columns={[
                  { key: 'class', label: t('apkParetoClass'), render: r => <span className={`inline-block rounded border px-2 py-0.5 text-xs font-semibold ${PARETO_TONE[r.class]}`}>{r.class}</span> },
                  { key: 'name', label: t('pharmProduct'), render: r => <span className="font-medium">{toTitleCase(r.name)}</span> },
                  { key: 'quantity', label: t('pharmColQtySold'), render: r => formatQuantity(r.quantity) },
                  { key: 'revenue', label: t('pharmColRevenue'), render: r => <div><p className="font-semibold">{formatCurrency(r.revenue)}</p><p className="text-xs text-muted-foreground">{formatQuantity(r.share)}%</p></div> },
                  { key: 'profit', label: t('apkProfit'), render: r => formatCurrency(r.profit) },
                  { key: 'stock', label: t('apkStock'), render: r => formatQuantity(r.stock) },
                ]}
              />
            </div>
          ) : (
            <DataTable<ControlledLedgerRow>
              data={controlled.data ?? []} loading={controlled.isLoading} error={controlled.error} onRetry={() => void controlled.refetch()}
              emptyMessage={t('pharmReportEmpty')}
              exportOptions={{
                filename: `obat-terkontrol-${range.from}-${range.to}`, title: t('pharmReportControlled'), subtitle, withTotal: false,
                rows: rows => rows.map(r => ({
                  [t('pharmColDate')]: formatDate(r.date),
                  [t('pharmColBill')]: r.bill_number,
                  [t('pharmProduct')]: r.product_name,
                  [t('pharmDrugClass')]: classLabel(r.drug_class),
                  [t('pharmBatchCode')]: r.batch_code,
                  [t('pharmExpiryDate')]: r.expiry_date ? formatDate(r.expiry_date) : '',
                  [t('pharmQuantity')]: r.quantity,
                  [t('pharmColPatient')]: r.patient_name,
                  [t('pharmColDoctor')]: r.doctor_name,
                  [t('pharmColPrescription')]: r.prescription_number,
                })),
              }}
              columns={[
                { key: 'date', label: t('pharmColDate'), render: r => <div><p>{formatDate(r.date)}</p><p className="font-mono text-xs text-muted-foreground">{r.bill_number}</p></div> },
                { key: 'product_name', label: t('pharmProduct'), render: r => (
                  <div><p className="font-medium">{toTitleCase(r.product_name)}</p><p className="text-xs text-muted-foreground">{classLabel(r.drug_class)}</p></div>
                ) },
                { key: 'batch_code', label: t('pharmBatchCode'), render: r => (
                  <div><p>{r.batch_code || '—'}</p>{r.expiry_date && <p className="text-xs text-muted-foreground">{formatDate(r.expiry_date)}</p>}</div>
                ) },
                { key: 'quantity', label: t('pharmQuantity'), render: r => formatQuantity(r.quantity) },
                { key: 'patient_name', label: t('pharmColPatient') },
                { key: 'doctor_name', label: t('pharmColDoctor') },
                { key: 'prescription_number', label: t('pharmColPrescription') },
              ]}
            />
          )}
        </div>
      </div>
    </div>
  )
}
