import { useQuery } from '@tanstack/react-query'
import { X } from '@/components/icons/loka'
import NumericInput from '@/components/ui/NumericInput'
import SearchableSelect from '@/components/ui/SearchableSelect'
import MaterialUnitSelect from '@/components/raw-materials/MaterialUnitSelect'
import { getRawMaterials } from '@/api/rawMaterials'
import { ingredientCost, withUnit, type IngredientDraft } from '@/lib/optionIngredients'
import { formatCurrency, getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'
import type { RawMaterial } from '@/types'

/** Bahan baku yang terpakai setiap kali satu pilihan ekstra dipilih. */
export default function OptionIngredients({ rows, onChange }: {
  rows: IngredientDraft[]
  onChange: (rows: IngredientDraft[]) => void
}) {
  const { data: materials = [], isLoading, error } = useQuery({
    queryKey: ['raw-materials-selector'],
    queryFn: () => getRawMaterials({ page: 1, limit: 200 }),
    select: (res) => (res.data.data ?? []) as RawMaterial[],
  })
  const options = materials.filter((m) => !rows.some((r) => r.id === m.id))
  const patch = (id: string, next: (r: IngredientDraft) => IngredientDraft) => onChange(rows.map((r) => (r.id === id ? next(r) : r)))

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{t('extraIngredientsHint')}</p>
      {rows.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
              <div className="min-w-0 flex-1 basis-40">
                <p className="break-words text-sm font-medium text-foreground">{r.name}</p>
                <p className="text-xs text-muted-foreground">{r.avgCost > 0 ? formatCurrency(ingredientCost(r)) : t('bomNoCost')}</p>
              </div>
              <div className="flex items-center gap-2">
                <NumericInput value={r.quantity} min={0} step="any" aria-label={t('rmRecipeQtyOf', { name: r.name })}
                  onChange={(e) => patch(r.id, (x) => ({ ...x, quantity: e.target.value }))}
                  className="min-h-10 w-24 rounded-xl border border-border bg-background px-3 text-right text-sm text-foreground" />
                <div className="w-24">
                  <MaterialUnitSelect base={r.unit} factor={r.factor} onChange={(factor) => patch(r.id, (x) => withUnit(x, factor))} />
                </div>
                <button type="button" aria-label={t('extraIngredientRemove', { name: r.name })} onClick={() => onChange(rows.filter((x) => x.id !== r.id))}
                  className="flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-destructive">
                  <X size={16} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {error ? <p className="text-xs text-destructive">{getErrorMessage(error)}</p> : (
        <SearchableSelect value="" searchable label={t('rmRecipeAdd')} placeholder={isLoading ? t('loading') : t('rmRecipeAdd')}
          options={options.map((m) => ({ value: m.id, label: m.name, hint: m.unit?.alias || m.unit?.name || '' }))}
          onChange={(id) => {
            const m = materials.find((x) => x.id === id)
            if (m) onChange([...rows, { id: m.id, name: m.name, unit: m.unit?.alias || m.unit?.name || '', avgCost: m.avg_cost, quantity: '', factor: 1 }])
          }} />
      )}
      {!isLoading && !error && materials.length === 0 && <p className="text-xs text-muted-foreground">{t('extraIngredientsNone')}</p>}
      {rows.some((r) => r.avgCost === 0) && <p className="text-xs text-amber-700 dark:text-amber-300">{t('bomIncompleteCost')}</p>}
    </div>
  )
}
