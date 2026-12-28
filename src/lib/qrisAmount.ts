/**
 * QR yang nominalnya sudah terisi (tag 01 = "12"). QR statis toko tidak
 * membawa nominal, jadi pembeli harus diminta mengetiknya.
 */
export const qrisHasAmount = (payload: string | null | undefined) =>
  /^000201010212/.test(payload?.trim() ?? '')
