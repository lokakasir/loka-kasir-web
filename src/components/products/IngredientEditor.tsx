import { useQuery } from '@tanstack/react-query'
import { X } from '@/components/icons/loka'
import NumericInput from '@/components/ui/NumericInput'
import SearchableSelect from '@/components/ui/SearchableSelect'
import MaterialUnitSelect from '@/components/raw-materials/MaterialUnitSelect'
import { getRawMaterials } from '@/api/rawMaterials'
import { ingredientCost, ingredientFilled, ingredientsCost, newIngredient, variantKey, withUnit, type IngredientDraft, type VariantRef } from '@/lib/optionIngredients'
import { materialUnitOptions } from '@/lib/materialUnits'
import { cn, formatCurrency, getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'
import type { RawMaterial } from '@/types'

const fieldCls = 'min-h-10 rounded-xl border border-border bg-background px-3 text-right text-sm tabular-nums text-foreground placeholder:text-muted-foreground'

/** Bahan yang terpakai untuk satu produk, variannya, atau satu pilihan ekstra. */
export default function IngredientEditor({ rows, onChange, variants = [], hint, showTotal = false, showErrors = false }: {
  rows: IngredientDraft[]
  onChange: (rows: IngredientDraft[]) => void
  variants?: VariantRef[]
  hint?: string
  showTotal?: boolean
  showErrors?: boolean
}) {
  const { data: materials = [], isLoading, error } = useQuery({
    queryKey: ['raw-materials-selector'],
    queryFn: () => getRawMaterials({ page: 1, limit: 200 }),
    select: (res) => (res.data.data ?? []) as RawMaterial[],
  })
  const options = materials.filter((m) => !rows.some((r) => r.id === m.id))
  const patch = (id: string, next: (r: IngredientDraft) => IngredientDraft) => onChange(rows.map((r) => (r.id === id ? next(r) : r)))
  const invalid = (r: IngredientDraft) => showErrors && !ingredientFilled(r, variants)

  const amount = (r: IngredientDraft, variant?: VariantRef, className = 'w-24') => {
    const key = variant === undefined ? '' : variantKey(variant)
    return (
      <NumericInput min={0} step="any" value={variant === undefined ? r.quantity : (r.variants[key] ?? '')}
        placeholder={variant === undefined ? '0' : r.quantity || '0'}
        aria-label={[t('rmRecipeQtyOf', { name: r.name }), variant?.name].filter(Boolean).join(', ')}
        aria-invalid={variant === undefined && invalid(r) ? true : undefined}
        onChange={(e) => patch(r.id, (x) => variant === undefined
          ? { ...x, quantity: e.target.value }
          : { ...x, variants: { ...x.variants, [key]: e.target.value } })}
        className={cn(fieldCls, className, variant === undefined && invalid(r) && 'border-destructive')} />
    )
  }
  const unit = (r: IngredientDraft) => materialUnitOptions(r.unit).length > 1
    ? <MaterialUnitSelect base={r.unit} factor={r.factor} onChange={(factor) => patch(r.id, (x) => withUnit(x, factor))} />
    : <span className="text-sm text-muted-foreground">{r.unit || '—'}</span>
  const remove = (r: IngredientDraft) => (
    <button type="button" aria-label={t('ingredientRemove', { name: r.name })} onClick={() => onChange(rows.filter((x) => x.id !== r.id))}
      className="flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-destructive">
      <X size={16} />
    </button>
  )
  const problem = (r: IngredientDraft) => invalid(r) && <p className="text-xs text-destructive">{t('ingredientQtyNeeded')}</p>
  const unitCost = (r: IngredientDraft) => r.avgCost > 0
    ? `${formatCurrency(r.avgCost * r.factor)} / ${materialUnitOptions(r.unit).find((o) => o.factor === r.factor)?.label ?? r.unit}`
    : t('bomNoCost')

  return (
    <div className="space-y-3">
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {rows.length > 0 && variants.length > 0 && <p className="text-xs text-muted-foreground">{t('ingredientVariantHint')}</p>}

      {rows.length > 0 && variants.length === 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
              <div className="min-w-0 flex-1 basis-32">
                <p className="break-words text-sm font-medium text-foreground">{r.name}</p>
                <p className="text-xs tabular-nums text-muted-foreground">{r.avgCost > 0 ? formatCurrency(ingredientCost(r)) : t('bomNoCost')}</p>
                {problem(r)}
              </div>
              <div className="flex items-center gap-2">
                {amount(r)}
                <div className="w-24">{unit(r)}</div>
                {remove(r)}
              </div>
            </li>
          ))}
        </ul>
      )}

      {rows.length > 0 && variants.length > 0 && (
        <ul className="divide-y divide-border border-y border-border sm:hidden">
          {rows.map((r) => (
            <li key={r.id} className="space-y-3 py-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-medium text-foreground">{r.name}</p>
                  <p className="text-xs tabular-nums text-muted-foreground">{unitCost(r)}</p>
                  {problem(r)}
                </div>
                {remove(r)}
              </div>
              <div className="flex items-end gap-2">
                <div className="flex-1 space-y-1">
                  <p className="text-xs text-muted-foreground">{t('ingredientAllVariants')}</p>
                  {amount(r, undefined, 'w-full')}
                </div>
                <div className="flex min-h-11 w-28 items-center">{unit(r)}</div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {variants.map((v) => (
                  <div key={variantKey(v)} className="flex min-w-0 flex-col justify-end gap-1">
                    <p className="break-words text-xs text-muted-foreground">{v.name}</p>
                    {amount(r, v, 'w-full')}
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      {showTotal && rows.length > 0 && variants.length > 0 && (
        <dl className="space-y-1 text-sm sm:hidden">
          <dt className="text-muted-foreground">{t('ingredientCostTotal')}</dt>
          {variants.map((v) => (
            <dd key={variantKey(v)} className="flex justify-between gap-3 text-foreground">
              <span className="break-words">{v.name}</span>
              <span className="font-semibold tabular-nums">{formatCurrency(ingredientsCost(rows, v))}</span>
            </dd>
          ))}
        </dl>
      )}

      {rows.length > 0 && variants.length > 0 && (
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b border-border align-bottom">
                <th className="py-2 pr-2 text-left font-medium">{t('bomIngredient')}</th>
                <th className="px-1 py-2 text-left font-medium">{t('labelUnit')}</th>
                <th className="px-1 py-2 text-right font-medium">{t('ingredientAllVariants')}</th>
                {variants.map((v) => <th key={variantKey(v)} className="max-w-24 break-words px-1 py-2 text-right font-medium">{v.name}</th>)}
                <th><span className="sr-only">{t('labelActions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-border">
                  <td className="min-w-32 py-2 pr-2">
                    <p className="break-words font-medium text-foreground">{r.name}</p>
                    <p className="text-xs tabular-nums text-muted-foreground">{unitCost(r)}</p>
                    {problem(r)}
                  </td>
                  <td className="px-1 py-2 min-w-24">{unit(r)}</td>
                  <td className="px-1 py-2 text-right">{amount(r, undefined, 'w-20')}</td>
                  {variants.map((v) => <td key={variantKey(v)} className="px-1 py-2 text-right">{amount(r, v, 'w-20')}</td>)}
                  <td className="py-2"><div className="flex justify-end">{remove(r)}</div></td>
                </tr>
              ))}
              {showTotal && (
                <tr className="tabular-nums">
                  <td className="py-3 text-muted-foreground" colSpan={3}>{t('ingredientCostTotal')}</td>
                  {variants.map((v) => (
                    <td key={variantKey(v)} className="px-1 py-3 text-right font-semibold text-foreground">{formatCurrency(ingredientsCost(rows, v))}</td>
                  ))}
                  <td />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showTotal && rows.length > 0 && variants.length === 0 && (
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="text-muted-foreground">{t('ingredientCostTotal')}</span>
          <span className="font-semibold tabular-nums text-foreground">{formatCurrency(ingredientsCost(rows))}</span>
        </div>
      )}
      {rows.some((r) => r.avgCost === 0) && <p className="text-xs text-amber-700 dark:text-amber-300">{t('bomIncompleteCost')}</p>}
      {error ? <p className="text-xs text-destructive">{getErrorMessage(error)}</p> : (
        <SearchableSelect value="" searchable label={t('rmRecipeAdd')} placeholder={isLoading ? t('loading') : t('rmRecipeAdd')}
          options={options.map((m) => ({ value: m.id, label: m.name, hint: m.unit?.alias || m.unit?.name || '' }))}
          onChange={(id) => {
            const m = materials.find((x) => x.id === id)
            if (m) onChange([...rows, newIngredient(m)])
          }} />
      )}
      {!isLoading && !error && materials.length === 0 && <p className="text-xs text-muted-foreground">{t('extraIngredientsNone')}</p>}
    </div>
  )
}
