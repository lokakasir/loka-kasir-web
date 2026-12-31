/** Rumus yang sama dengan server (entity.DeliveryRate.FeeFor), untuk contoh di pengaturan. */
export function distanceFee(rate: { fee: number; baseKm: number; perKm: number }, km: number): number {
  const extra = Math.ceil(Math.round((km - rate.baseKm) * 10) / 10)
  return Math.round(rate.fee + Math.max(0, extra) * rate.perKm)
}
