'use client'

import { useEffect, useRef } from 'react'
import { supabase } from '@/lib/supabase'

/**
 * Berlangganan perubahan realtime dari tabel-tabel Supabase.
 * Setiap ada INSERT/UPDATE/DELETE, callback dipanggil (dengan debounce singkat
 * agar beberapa event beruntun hanya memicu satu refresh).
 *
 * Catatan: tabel harus didaftarkan dulu ke publication supabase_realtime:
 *   ALTER PUBLICATION supabase_realtime ADD TABLE pelanggan;
 *   ALTER PUBLICATION supabase_realtime ADD TABLE ps_units;
 *   ALTER PUBLICATION supabase_realtime ADD TABLE karyawan;
 */
export function useRealtime(tables: string[], onChange: () => void, delayMs = 150) {
  const cbRef = useRef(onChange)
  cbRef.current = onChange

  const tableKey = tables.join(',')

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const trigger = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => cbRef.current(), delayMs)
    }

    const channel = supabase.channel(`realtime-${tableKey}`)
    for (const table of tableKey.split(',')) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, trigger)
    }
    channel.subscribe()

    return () => {
      if (timer) clearTimeout(timer)
      supabase.removeChannel(channel)
    }
  }, [tableKey, delayMs])
}
