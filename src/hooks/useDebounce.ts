import { useEffect, useState } from 'react'

/** Nilai yang baru ikut berubah setelah `delay` ms tanpa ketikan lagi. */
export function useDebounce<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return settled
}
