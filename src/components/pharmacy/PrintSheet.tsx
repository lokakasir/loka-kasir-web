import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Area cetak apotek: surat pesanan (A4) dan etiket (kertas label). Polanya sama
 * dengan PrintPortal akuntansi — seluruh dasbor disembunyikan oleh @media
 * print — tetapi tanpa kop laporan dan dengan ukuran kertas pilihan pemanggil.
 */
export default function PrintSheet({ page, children, onDone }: { page: string; children: ReactNode; onDone: () => void }) {
  useEffect(() => {
    const finish = () => onDone()
    window.addEventListener('afterprint', finish, { once: true })
    const frame = requestAnimationFrame(() => window.print())
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('afterprint', finish)
    }
  }, [onDone])
  return createPortal(
    <div id="pharmacy-print-area" className="hidden print:block">
      <style>{`
        @media print {
          body > * { display: none !important; }
          #pharmacy-print-area { display: block !important; background: #fff; color: #000; }
          #pharmacy-print-area > section { break-after: page; }
          #pharmacy-print-area > section:last-child { break-after: auto; }
          @page { ${page} }
        }
      `}</style>
      {children}
    </div>,
    document.body,
  )
}
