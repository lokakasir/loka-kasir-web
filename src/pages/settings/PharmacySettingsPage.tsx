import { parseNumericInput, validNumericInput } from '@/lib/materialUnits'
import NumericInput from '@/components/ui/NumericInput'
import { useState, useId } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { UserCheck, CalendarX as CalendarX2, ShieldAlert } from '@/components/icons/loka'
import Switch from '@/components/ui/Switch'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import { getPharmacySettings, savePharmacySettings, type PharmacySettings } from '@/api/pharmacy'
import { getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'

/**
 * Formulirnya dipisah dan di-`key` pada jawaban server — pola yang sama
 * dengan halaman Loyalitas.
 *
 * Bukan `useEffect` yang menyalin data ke state: efek seperti itu berjalan
 * lagi setiap kali query menyegarkan dirinya, dan menimpa apa yang sedang
 * diketik pemilik tepat di tengah ia mengetiknya.
 */
function PharmacyForm({ initial }: { initial?: PharmacySettings }) {
  const fieldId = useId()
  const qc = useQueryClient()
  const [name, setName] = useState(initial?.pharmacist_name ?? '')
  const [license, setLicense] = useState(initial?.pharmacist_license ?? '')
  const [sia, setSia] = useState(initial?.pharmacy_license ?? '')
  const [phone, setPhone] = useState(initial?.pharmacist_phone ?? '')
  const [city, setCity] = useState(initial?.pharmacy_city ?? '')
  const [tuslah, setTuslah] = useState(String(initial?.default_tuslah ?? 0))
  const [embalase, setEmbalase] = useState(String(initial?.default_embalase ?? 0))
  const [warningDays, setWarningDays] = useState(String(initial?.expiry_warning_days ?? 30))
  const [blockExpired, setBlockExpired] = useState(initial?.block_expired_sale ?? true)

  const saveMut = useMutation({
    mutationFn: () =>
      savePharmacySettings({
        pharmacist_name: name.trim(),
        pharmacist_license: license.trim(),
        pharmacy_license: sia.trim(),
        pharmacist_phone: phone.trim(),
        pharmacy_city: city.trim(),
        default_tuslah: parseNumericInput(tuslah),
        default_embalase: parseNumericInput(embalase),
        expiry_warning_days: parseNumericInput(warningDays),
        block_expired_sale: blockExpired,
      }),
    onSuccess: () => {
      toast.success(t('pharmSettingsSaved'))
      qc.invalidateQueries({ queryKey: ['pharmacy-settings'] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  return (
    <div className="max-w-2xl bg-card rounded-2xl border border-border p-6 space-y-6">
      <div className="space-y-5">
        <div>
          <label htmlFor={`${fieldId}-1`} className="block text-sm font-medium text-foreground mb-1">
            <span className="flex items-center gap-1.5">
              <UserCheck size={14} className="text-muted-foreground" />
              {t('pharmPharmacistName')}
            </span>
          </label>
          <input id={`${fieldId}-1`}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('pharmPharmacistNameHint')}
            className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label htmlFor={`${fieldId}-2`} className="block text-sm font-medium text-foreground mb-1">
            <span className="flex items-center gap-1.5">
              <ShieldAlert size={14} className="text-muted-foreground" />
              {t('pharmPharmacistLicense')}
            </span>
          </label>
          <input id={`${fieldId}-2`}
            type="text"
            value={license}
            onChange={(e) => setLicense(e.target.value)}
            className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {/* Keduanya satu pasangan: salinan resep tanpa salah satunya tidak sah. */}
          <p className="text-xs text-muted-foreground mt-1">{t('pharmPharmacistHelp')}</p>
        </div>

        <div>
          <label htmlFor={`${fieldId}-4`} className="block text-sm font-medium text-foreground mb-1">
            <span className="flex items-center gap-1.5">
              <ShieldAlert size={14} className="text-muted-foreground" />
              {t('apkSia')}
            </span>
          </label>
          <input id={`${fieldId}-4`}
            type="text"
            value={sia}
            maxLength={80}
            onChange={(e) => setSia(e.target.value)}
            className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="text-xs text-muted-foreground mt-1">{t('apkSiaHint')}</p>
        </div>

        <div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${fieldId}-phone`} className="block text-sm font-medium text-foreground mb-1">{t('apkPharmacistPhone')}</label>
              <input id={`${fieldId}-phone`} type="tel" value={phone} maxLength={30} onChange={(e) => setPhone(e.target.value)}
                className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label htmlFor={`${fieldId}-city`} className="block text-sm font-medium text-foreground mb-1">{t('apkPharmacyCity')}</label>
              <input id={`${fieldId}-city`} type="text" value={city} maxLength={80} onChange={(e) => setCity(e.target.value)}
                className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-1">{t('apkLetterIdentityHint')}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {([['5', 'apkTuslah', 'apkTuslahHint', tuslah, setTuslah], ['6', 'apkEmbalase', 'apkEmbalaseHint', embalase, setEmbalase]] as const).map(([id, label, hint, value, set]) => (
            <div key={id}>
              <label htmlFor={`${fieldId}-${id}`} className="block text-sm font-medium text-foreground mb-1">{t(label)}</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">Rp</span>
                <NumericInput id={`${fieldId}-${id}`} type="number" min={0} step="any" value={value} onChange={(e) => set(e.target.value)}
                  className="w-full border border-border rounded-lg py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <p className="text-xs text-muted-foreground mt-1">{t(hint)}</p>
            </div>
          ))}
        </div>

        <div>
          <label htmlFor={`${fieldId}-3`} className="block text-sm font-medium text-foreground mb-1">
            <span className="flex items-center gap-1.5">
              <CalendarX2 size={14} className="text-muted-foreground" />
              {t('pharmWarningDays')}
            </span>
          </label>
          <NumericInput id={`${fieldId}-3`}
            type="number"
            min={1}
            max={365}
            value={warningDays}
            onChange={(e) => setWarningDays(e.target.value)}
            className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="text-xs text-muted-foreground mt-1">{t('pharmWarningDaysHint')}</p>
        </div>

        <label className="flex items-start gap-3 w-full text-left cursor-pointer">
          <Switch size="sm" className="mt-0.5" checked={blockExpired} label={t('pharmBlockExpired')} onChange={setBlockExpired} />
          <span>
            <span className="block text-sm font-medium text-foreground">{t('pharmBlockExpired')}</span>
            <span className="block text-xs text-muted-foreground mt-0.5">{t('pharmBlockExpiredHint')}</span>
          </span>
        </label>
      </div>

      <button
        type="button"
        disabled={saveMut.isPending || !validNumericInput(tuslah, 0) || !validNumericInput(embalase, 0) || !(validNumericInput(warningDays, 1) && Number.isInteger(parseNumericInput(warningDays)) && Number(warningDays) <= 730)}
        onClick={() => saveMut.mutate()}
        className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-60"
      >
        {t('actionSave')}
      </button>
    </div>
  )
}

/**
 * Pengaturan Apotek — apoteker penanggung jawab dan aturan obat kedaluwarsa.
 *
 * Endpoint-nya sudah lama ada dan dipakai aplikasi kasir, tetapi dashboard
 * tidak pernah punya layarnya: pemilik apotek yang mengganti apoteker
 * penanggung jawab harus membuka HP untuk melakukannya, padahal justru di
 * dashboard-lah ia mengurus hal-hal resmi seperti ini.
 */
export default function PharmacySettingsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['pharmacy-settings'],
    queryFn: getPharmacySettings,
  })
  const settings = data?.data?.data

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('pharmSettingsTitle')} subtitle={t('pharmSettingsSubtitle')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        {isLoading ? (
          <div className="max-w-2xl bg-card rounded-2xl border border-border p-6 animate-pulse space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-2">
                <div className="h-3 bg-muted rounded w-40" />
                <div className="h-9 bg-muted rounded" />
              </div>
            ))}
          </div>
        ) : (
          <PharmacyForm key={settings?.pharmacist_license ?? 'new'} initial={settings} />
        )}
      </div>
    </div>
  )
}
