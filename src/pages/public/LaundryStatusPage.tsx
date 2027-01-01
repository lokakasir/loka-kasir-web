import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getOrderStatus, type PublicOrderStatus } from '@/api/laundry'
import * as Loka from '@/components/icons/loka'
import { fieldValueText } from '@/lib/fieldValue'
import { activeLocale, t } from '@/lib/i18n'
import { formatMoney } from '@/lib/money'
import { displayedText as titleCase } from '@/lib/textCase'
import { PoweredByLoka, PublicHeader, PublicLoading, PublicNotice } from './PublicChrome'
import { usePublicLocale } from './publicLocale'
import { waNumber, waUrl } from './publicWhatsApp'

const card = 'rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200/70'

const when = (iso: string) =>
  new Intl.DateTimeFormat(activeLocale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

const stepText = (step: string) =>
  step === 'wash' ? t('ldStepWash') : step === 'iron' ? t('ldStepIron') : step === 'pack' ? t('ldStepPack') : t('ldStepWork')

/** Halaman status satu cucian, dibuka pelanggan dari tautan di WhatsApp. */
export default function LaundryStatusPage() {
  usePublicLocale()
  const { token = '' } = useParams()
  const order = useQuery({
    queryKey: ['laundry-status', token],
    queryFn: async () => (await getOrderStatus(token)).data.data,
    enabled: !!token,
    retry: 1,
    refetchInterval: 60_000,
  })
  const name = order.data?.business_name
  useEffect(() => {
    if (!name) return
    const before = document.title
    document.title = `${t('ldStatusTitle')} · ${titleCase(name)}`
    return () => { document.title = before }
  }, [name])

  if (order.isLoading) return <PublicLoading />
  if (!order.data) return <PublicNotice role="alert" icon={Loka.Clipboard} title={t('ldStatusMissing')} body={t('ldStatusMissingBody')} />
  return <Status order={order.data} />
}

interface Stage { key: string; label: string; at?: string | null }

function stagesOf(o: PublicOrderStatus): { stages: Stage[]; current: number } {
  const work = o.steps.length ? o.steps : ['work']
  const delivered = o.trip?.kind === 'delivery'
  const stages: Stage[] = [
    { key: 'received', label: t('ldStageReceived'), at: o.received_at },
    ...work.map((step) => ({ key: step, label: stepText(step) })),
    { key: 'ready', label: t(delivered ? 'ldStageReadyDelivery' : 'ldStageReady'), at: o.ready_at },
    { key: 'picked_up', label: t(delivered ? 'ldStageDelivered' : 'ldStagePickedUp'), at: o.picked_up_at },
  ]
  const current =
    o.status === 'picked_up' ? stages.length - 1
      : o.status === 'completed' ? stages.length - 2
        : o.status === 'processing' ? Math.max(1, stages.findIndex((s) => s.key === o.work_step))
          : 0
  return { stages, current }
}

function headline(o: PublicOrderStatus): string {
  const delivery = o.trip?.kind === 'delivery' ? o.trip.status : null
  if (o.status === 'canceled') return t('ldHeadCanceled')
  if (o.status === 'picked_up') return t(delivery === 'done' ? 'ldHeadDelivered' : 'ldHeadPickedUp')
  if (o.status === 'completed') return t(delivery === 'on_the_way' ? 'ldHeadOnTheWay' : delivery ? 'ldHeadReadyDelivery' : 'ldHeadReady')
  if (o.status === 'processing') return o.work_step ? t('ldHeadStep', { step: stepText(o.work_step).toLowerCase() }) : t('ldHeadWorking')
  return t('ldHeadReceived')
}

function Status({ order }: { order: PublicOrderStatus }) {
  const { stages, current } = stagesOf(order)
  const canceled = order.status === 'canceled'
  const over = order.status === 'picked_up' || canceled
  const phone = waNumber(order.outlet_phone)
  const shop = titleCase(order.business_name)
  return (
    <div className="min-h-screen bg-gray-50">
      <PublicHeader name={shop} subtitle={order.outlet_address || titleCase(order.outlet_name)} motif={Loka.Clipboard} />
      <div className="relative mx-auto -mt-4 max-w-2xl space-y-3 px-4 pb-8">
        <section className={card} aria-live="polite">
          <p className="text-sm text-gray-600">
            {order.customer_name ? `${titleCase(order.customer_name)}, ` : ''}{t('ldBill', { bill: order.bill_number })}
          </p>
          <h2 data-laundry-status={order.status} className={`mt-1 text-xl font-semibold leading-snug text-balance ${canceled ? 'text-red-700' : 'text-gray-900'}`}>{headline(order)}</h2>
          {!over && order.status !== 'completed' && order.due && (
            <p className="mt-1 text-sm text-gray-700">{t('ldDue', { when: fieldValueText(order.due) })}</p>
          )}
          {!over && order.trip && order.trip.kind === 'delivery' && (
            <p className="mt-1 text-sm text-gray-700">{t('ldDeliveryAt', { when: when(order.trip.scheduled_at) })}</p>
          )}
        </section>

        {!canceled && (
          <ol className={`${card} space-y-0`}>
            {stages.map((stage, i) => {
              const done = i < current || order.status === 'picked_up'
              const active = i === current && !done
              return (
                <li key={stage.key} aria-current={active ? 'step' : undefined} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < stages.length - 1 && <span aria-hidden className={`absolute left-[11px] top-6 bottom-0 w-0.5 ${i < current ? 'bg-blue-600' : 'bg-gray-200'}`} />}
                  <span aria-hidden className={`relative mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${done ? 'bg-blue-600 text-white' : active ? 'bg-white ring-2 ring-blue-600' : 'bg-gray-100 ring-1 ring-gray-200'}`}>
                    {done ? <Loka.Check size={14} /> : active ? <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> : null}
                  </span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <p className={`text-sm ${active ? 'font-semibold text-gray-900' : done ? 'text-gray-900' : 'text-gray-500'}`}>{stage.label}</p>
                    {stage.at && <p className="text-xs text-gray-500">{when(stage.at)}</p>}
                  </div>
                </li>
              )
            })}
          </ol>
        )}

        <section className={card}>
          <h3 className="text-sm font-semibold text-gray-900">{t('ldItems')}</h3>
          <ul className="mt-2 space-y-1.5">
            {order.items.map((item, i) => (
              <li key={i} className="flex justify-between gap-3 text-sm text-gray-700">
                <span className="min-w-0 break-words">{titleCase(item.name)}</span>
                <span className="shrink-0 tabular-nums">{new Intl.NumberFormat(activeLocale(), { maximumFractionDigits: 2 }).format(item.quantity)} {item.unit || '×'}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 border-t border-gray-100 pt-3 text-sm">
            <p className="flex justify-between gap-3 font-semibold text-gray-900"><span>{t('ldTotal')}</span><span className="tabular-nums">{formatMoney(order.total)}</span></p>
            {!canceled && (order.unpaid > 0
              ? <p className="mt-1 flex justify-between gap-3 text-amber-800"><span>{t('ldUnpaid')}</span><span className="tabular-nums">{formatMoney(order.unpaid)}</span></p>
              : <p className="mt-1 text-emerald-700">{t('ldPaid')}</p>)}
          </div>
        </section>

        {order.photos.length > 0 && (
          <section className={card}>
            <h3 className="text-sm font-semibold text-gray-900">{t('ldPhotos')}</h3>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {order.photos.map((url, i) => (
                <a key={url} href={url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl bg-gray-100 active:opacity-80">
                  <img src={url} alt={t('ldPhotoAlt', { n: i + 1 })} loading="lazy" className="aspect-square w-full object-cover" />
                </a>
              ))}
            </div>
          </section>
        )}

        {phone && (
          <a href={waUrl(phone, t('ldAskMessage', { bill: order.bill_number }))} target="_blank" rel="noreferrer"
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-green-800 ring-1 ring-gray-200 active:bg-gray-50">
            <Loka.Whatsapp size={18} />{t('ldAskShop')}
          </a>
        )}
        <PoweredByLoka />
      </div>
    </div>
  )
}
