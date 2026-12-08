'use client'

import { useState, useEffect, useCallback } from 'react'
import { supabase, type Pelanggan, type Karyawan, type PsUnit } from '@/lib/supabase'
import { formatRupiah, formatDateTime, getStatus } from '@/lib/utils'
import Modal from '@/components/Modal'
import ToastContainer from '@/components/ToastContainer'
import { useToast } from '@/hooks/useToast'
import FormPelanggan from './FormPelanggan'
import KonfirmasiSelesai from './KonfirmasiSelesai'
import Struk from './Struk'
import { useRealtime } from '@/hooks/useRealtime'
import type { StrukData } from './FormPelanggan'

export default function PelangganPage() {
  const [pelangganList, setPelangganList] = useState<Pelanggan[]>([])
  const [karyawanList, setKaryawanList] = useState<Karyawan[]>([])
  const [psUnits, setPsUnits] = useState<PsUnit[]>([])
  const [loading, setLoading] = useState(true)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editData, setEditData] = useState<Pelanggan | null>(null)
  const [selesaiData, setSelesaiData] = useState<Pelanggan | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [filterStatus, setFilterStatus] = useState<string>('semua')
  const [searchKode, setSearchKode] = useState<string>('')
  const [galeriData, setGaleriData] = useState<{ nama: string; urls: string[] } | null>(null)
  const [galeriIdx, setGaleriIdx] = useState(0)
  const [strukData, setStrukData] = useState<StrukData | null>(null)
  const [mobileStruk, setMobileStruk] = useState<StrukData | null>(null)
  const { toasts, addToast, removeToast } = useToast()

  // Normalisasi identitas_url — data lama bisa berupa string, bukan array
  const toUrlArray = (val: string[] | string | null | undefined): string[] => {
    if (!val) return []
    if (Array.isArray(val)) return val
    return [val]
  }

  const fetchData = useCallback(async () => {
    setLoading(true)
    const [{ data: pel }, { data: kar }, { data: ps }, { data: aktif }] = await Promise.all([
      supabase
        .from('pelanggan')
        .select('*, ps_units(*), karyawan(*)')
        .order('created_at', { ascending: false }),
      supabase.from('karyawan').select('*').order('nama'),
      supabase.from('ps_units').select('*').order('nama'),
      supabase.from('pelanggan').select('ps_id').eq('status', 'aktif'),
    ])
    if (pel) setPelangganList(pel)
    if (kar) setKaryawanList(kar)
    if (ps) {
      // Hitung berapa unit sedang dipakai per PS
      const pemakaian: Record<string, number> = {}
      ;(aktif ?? []).forEach((t: { ps_id: string }) => {
        pemakaian[t.ps_id] = (pemakaian[t.ps_id] ?? 0) + 1
      })
      const enriched = (ps as PsUnit[]).map(p => ({
        ...p,
        sedang_dipakai: pemakaian[p.id] ?? 0,
      }))
      setPsUnits(enriched)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Realtime: refresh otomatis saat ada perubahan data
  useRealtime(['pelanggan', 'ps_units', 'karyawan'], () => { fetchData() })

  // Auto-update status setiap menit
  useEffect(() => {
    const interval = setInterval(() => {
      setPelangganList((prev) =>
        prev.map((p) => ({
          ...p,
          status: getStatus(p.jam_selesai, p.jam_dikembalikan),
        }))
      )
    }, 60000)
    return () => clearInterval(interval)
  }, [])

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('pelanggan').delete().eq('id', id)
    if (error) {
      addToast('Gagal menghapus data', 'error')
    } else {
      addToast('Data berhasil dihapus', 'success')
      setDeleteId(null)
      fetchData()
    }
  }

  const handleSelesai = async (pelanggan: Pelanggan) => {
    const now = new Date().toISOString()
    const { error } = await supabase
      .from('pelanggan')
      .update({ status: 'selesai', jam_dikembalikan: now })
      .eq('id', pelanggan.id)
    if (error) {
      addToast('Gagal mengupdate status', 'error')
    } else {
      addToast('PS berhasil dikembalikan ✅', 'success')
      setSelesaiData(null)
      fetchData()
    }
  }

  const filteredList = pelangganList.filter((p) => {
    const status = getStatus(p.jam_selesai, p.jam_dikembalikan)
    if (filterStatus !== 'semua' && status !== filterStatus) return false
    if (searchKode.trim()) {
      const q = searchKode.trim().toLowerCase()
      return (p.kode_transaksi ?? '').toLowerCase().includes(q)
    }
    return true
  })

  const statusBadge = (p: Pelanggan) => {
    const status = getStatus(p.jam_selesai, p.jam_dikembalikan)
    const config = {
      aktif:   { dot: 'bg-green-500', text: 'text-green-700', bg: 'bg-[#E3F6EB]', label: 'Aktif' },
      telat:   { dot: 'bg-red-500',   text: 'text-red-600',   bg: 'bg-[#FEECEA]', label: 'Telat' },
      selesai: { dot: 'bg-gray-400',  text: 'text-gray-500',  bg: 'bg-[#ECEDF4]', label: 'Selesai' },
    }
    const c = config[status]
    return (
      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${c.bg} ${c.text}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${c.dot}`} />
        {c.label}
      </span>
    )
  }

  return (
    <div className="space-y-4 bg-[#F5F6FA] min-h-screen p-4 md:p-6">
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1B1D2A]">Pelanggan</h1>
          <p className="text-gray-400 text-sm mt-0.5">Kelola transaksi rental PS</p>
        </div>
        <button
          onClick={() => { setEditData(null); setIsFormOpen(true) }}
          className="w-11 h-11 flex items-center justify-center bg-[#5B3FF0] hover:bg-indigo-700 text-white rounded-2xl shadow-md transition-colors shrink-0"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
          </svg>
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Aktif',   count: pelangganList.filter(p => getStatus(p.jam_selesai, p.jam_dikembalikan) === 'aktif').length,   color: 'text-green-600', bg: 'bg-[#E3F6EB]' },
          { label: 'Telat',   count: pelangganList.filter(p => getStatus(p.jam_selesai, p.jam_dikembalikan) === 'telat').length,   color: 'text-red-500',   bg: 'bg-[#FEECEA]' },
          { label: 'Selesai', count: pelangganList.filter(p => getStatus(p.jam_selesai, p.jam_dikembalikan) === 'selesai').length, color: 'text-gray-500',  bg: 'bg-[#ECEDF4]' },
        ].map((stat) => (
          <div key={stat.label} className={`${stat.bg} rounded-2xl p-4`}>
            <p className="text-gray-500 text-xs font-medium">{stat.label}</p>
            <p className={`text-3xl font-bold mt-1 ${stat.color}`}>{stat.count}</p>
          </div>
        ))}
      </div>

      {/* Filter */}
      <div className="flex gap-2 overflow-x-auto pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {['semua', 'aktif', 'telat', 'selesai'].map((f) => (
          <button
            key={f}
            onClick={() => setFilterStatus(f)}
            className={`px-5 py-2 rounded-full text-sm font-semibold capitalize transition-colors whitespace-nowrap ${
              filterStatus === f
                ? 'bg-[#5B3FF0] text-white shadow-sm'
                : 'bg-white text-gray-500 hover:bg-gray-100'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Search kode */}
      <div className="relative mt-4">
        <svg className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          type="text"
          value={searchKode}
          onChange={(e) => setSearchKode(e.target.value)}
          placeholder="Cari kode transaksi"
          className="w-full pl-11 pr-4 py-3 bg-white border-0 rounded-2xl text-sm text-[#1B1D2A] placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#5B3FF0]/30 shadow-sm transition-all"
        />
        {searchKode && (
          <button onClick={() => setSearchKode('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* Table */}
      <div className="md:bg-white md:border md:border-gray-200 md:rounded-2xl md:overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full" />
          </div>
        ) : filteredList.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            <svg className="w-12 h-12 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <p>Belum ada transaksi</p>
          </div>
        ) : (
          <>
            {/* Mobile: card list */}
            <div className="md:hidden space-y-3 mt-4">
              {filteredList.map((p) => {
                const status = getStatus(p.jam_selesai, p.jam_dikembalikan)
                const isAktif = status === 'aktif'
                const isTelat = status === 'telat'
                const cardBg = isAktif ? 'bg-[#E3F6EB]' : isTelat ? 'bg-[#FEECEA]' : 'bg-white'
                return (
                  <div key={p.id} className={`${cardBg} rounded-[18px] p-[14px] flex flex-col gap-3 shadow-sm ring-1 ring-[#E4E6EF] box-border`}>

                    {/* Row 1: nama + kode + status */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#1B1D2A] text-base leading-tight">{p.nama}</p>
                        <p className="text-xs text-gray-400 mt-0.5">Kode: {p.kode_transaksi ?? '—'}</p>
                      </div>
                      {statusBadge(p)}
                    </div>

                    {/* Row 2: strip 3 kolom Unit / Durasi / Bayar */}
                    <div className="grid grid-cols-3 gap-2 bg-[#F3F4FA] rounded-xl p-[10px]">
                      {[
                        { label: 'Unit',   value: p.ps_units?.nama ?? '—' },
                        { label: 'Durasi', value: `${p.jumlah_jam} jam` },
                        { label: 'Bayar',  value: p.metode_bayar.toUpperCase() },
                      ].map(({ label, value }) => (
                        <div key={label} className="flex flex-col">
                          <p className="text-[11px] font-semibold text-[#6B7084]">{label}</p>
                          <p className="text-sm font-bold text-[#1B1D2A] mt-0.5">{value}</p>
                        </div>
                      ))}
                    </div>

                    {/* Row 3: harga besar + nama karyawan + aksi */}
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[20px] font-extrabold text-[#1B1D2A] leading-tight">{formatRupiah(p.total)}</p>
                        <p className="text-xs text-[#6B7084] mt-0.5">{p.karyawan?.nama}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {status !== 'selesai' && (
                          <button onClick={() => setSelesaiData(p)}
                            className="w-11 h-11 flex items-center justify-center rounded-xl bg-[#5B3FF0] hover:bg-indigo-700 text-white transition-colors">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                            </svg>
                          </button>
                        )}
                        <button onClick={() => { setEditData(p); setIsFormOpen(true) }}
                          className="w-11 h-11 flex items-center justify-center rounded-xl bg-[#F1F2F8] hover:bg-gray-200 text-[#4B5163] transition-colors">
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => setMobileStruk({
                            kode_transaksi: p.kode_transaksi ?? '—',
                            nama: p.nama, no_telepon: p.no_telepon,
                            ps_nama: p.ps_units?.nama ?? '', jumlah_jam: p.jumlah_jam,
                            jam_mulai: p.jam_mulai, jam_selesai: p.jam_selesai,
                            total: p.total, metode_bayar: p.metode_bayar,
                            uang_dibayar: p.total, kembalian: 0,
                            karyawan_nama: p.karyawan?.nama ?? '', created_at: p.created_at,
                          })}
                          className="w-11 h-11 flex items-center justify-center rounded-xl bg-[#F1F2F8] hover:bg-gray-200 text-[#4B5163] transition-colors">
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                        </button>
                        <button onClick={() => setDeleteId(p.id)}
                          className="w-11 h-11 flex items-center justify-center rounded-xl bg-[#FEECEA] hover:bg-red-100 text-[#B42318] transition-colors">
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Desktop: tabel */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="text-left px-4 py-3 text-gray-500 text-sm font-medium">Pelanggan</th>
                  <th className="text-left px-4 py-3 text-gray-500 text-sm font-medium">Identitas</th>
                  <th className="text-left px-4 py-3 text-gray-500 text-sm font-medium">PS</th>
                  <th className="text-left px-4 py-3 text-gray-500 text-sm font-medium">Waktu</th>
                  <th className="text-left px-4 py-3 text-gray-500 text-sm font-medium">Mulai</th>
                  <th className="text-left px-4 py-3 text-gray-500 text-sm font-medium">Selesai</th>
                  <th className="text-left px-4 py-3 text-gray-500 text-sm font-medium">Total</th>
                  <th className="text-left px-4 py-3 text-gray-500 text-sm font-medium">Bayar</th>
                  <th className="text-left px-4 py-3 text-gray-500 text-sm font-medium">Karyawan</th>
                  <th className="text-left px-4 py-3 text-gray-500 text-sm font-medium">Status</th>
                  <th className="text-left px-4 py-3 text-gray-500 text-sm font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredList.map((p, i) => (
                  <tr key={p.id} className={`border-b border-gray-200 hover:bg-gray-50 transition-colors ${i % 2 === 0 ? '' : 'bg-gray-50'}`}>
                    <td className="px-4 py-3">
                      <div>
                        <p className="text-gray-900 font-medium">{p.nama}</p>
                        <p className="text-gray-400 text-xs">{p.no_telepon}</p>
                      </div>
                    </td>
                    {/* Identitas thumbnail */}
                    <td className="px-4 py-3">
                      {(() => {
                        const urls = toUrlArray(p.identitas_url)
                        return urls.length > 0 ? (
                          <button
                            onClick={() => { setGaleriData({ nama: p.nama, urls }); setGaleriIdx(0) }}
                            className="relative group flex-shrink-0"
                            title="Lihat identitas"
                          >
                            {urls[0].match(/\.(mp4|webm|mov)$/i) ? (
                              <div className="w-10 h-10 rounded-lg bg-white border border-gray-300 flex items-center justify-center group-hover:border-indigo-500 transition-colors">
                                <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.069A1 1 0 0121 8.82v6.36a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                </svg>
                              </div>
                            ) : (
                              <img
                                src={urls[0]}
                                alt="Identitas"
                                className="w-10 h-10 rounded-lg object-cover border border-gray-300 group-hover:border-indigo-500 transition-colors"
                              />
                            )}
                            {urls.length > 1 && (
                              <span className="absolute -top-1.5 -right-1.5 bg-indigo-600 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                                {urls.length}
                              </span>
                            )}
                          </button>
                        ) : (
                          <span className="text-gray-500 text-xs">—</span>
                        )
                      })()}
                    </td>
                    <td className="px-4 py-3 text-indigo-600 font-medium">{p.ps_units?.nama}</td>
                    <td className="px-4 py-3">
                      <span className="bg-indigo-50 text-indigo-700 border border-indigo-300 px-2 py-1 rounded-lg text-sm font-medium">
                        {p.jumlah_jam} jam
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-700 text-sm whitespace-nowrap">
                      {(() => {
                        const d = new Date(p.jam_mulai)
                        return (
                          <div>
                            <p>{new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(d)}</p>
                            <p className="text-gray-700 text-xs">{new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).format(d)}</p>
                          </div>
                        )
                      })()}
                    </td>
                    <td className="px-4 py-3 text-gray-700 text-sm whitespace-nowrap">
                      {(() => {
                        const d = new Date(p.jam_selesai)
                        return (
                          <div>
                            <p>{new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(d)}</p>
                            <p className="text-gray-700 text-xs">{new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).format(d)}</p>
                          </div>
                        )
                      })()}
                    </td>
                    <td className="px-4 py-3 text-gray-900 font-medium">{formatRupiah(p.total)}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded-lg text-xs font-medium ${p.metode_bayar === 'qris' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'}`}>
                        {p.metode_bayar.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-700 text-sm">{p.karyawan?.nama}</td>
                    <td className="px-4 py-3">{statusBadge(p)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        {getStatus(p.jam_selesai, p.jam_dikembalikan) !== 'selesai' && (
                          <button
                            onClick={() => setSelesaiData(p)}
                            title="Tandai Selesai"
                            className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                          </button>
                        )}
                        <button
                          onClick={() => { setEditData(p); setIsFormOpen(true) }}
                          title="Edit"
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => setDeleteId(p.id)}
                          title="Hapus"
                          className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </div>

      {/* Form Modal */}
      <Modal
        isOpen={isFormOpen}
        onClose={() => { setIsFormOpen(false); setEditData(null) }}
        title={editData ? 'Edit Transaksi' : 'Tambah Transaksi Baru'}
        size="lg"
      >
        <FormPelanggan
          editData={editData}
          karyawanList={karyawanList}
          psUnits={psUnits}
          onSuccess={(struk) => {
            setIsFormOpen(false)
            setEditData(null)
            fetchData()
            addToast(editData ? 'Transaksi berhasil diupdate' : 'Transaksi berhasil disimpan ✅', 'success')
            if (struk) setStrukData(struk)
          }}
          onCancel={() => { setIsFormOpen(false); setEditData(null) }}
        />
      </Modal>

      {/* Modal Struk dari form */}
      <Modal isOpen={!!strukData} onClose={() => setStrukData(null)} title="Struk Transaksi" size="sm">
        {strukData && <Struk struk={strukData} onClose={() => setStrukData(null)} />}
      </Modal>

      {/* Modal Struk mobile — dari icon di card */}
      <Modal isOpen={!!mobileStruk} onClose={() => setMobileStruk(null)} title="Struk Transaksi" size="sm">
        {mobileStruk && <Struk struk={mobileStruk} onClose={() => setMobileStruk(null)} />}
      </Modal>

      {/* Konfirmasi Selesai Modal */}
      {selesaiData && (
        <KonfirmasiSelesai
          pelanggan={selesaiData}
          onConfirm={() => handleSelesai(selesaiData)}
          onCancel={() => setSelesaiData(null)}
        />
      )}

      {/* Delete Confirm Modal */}
      <Modal
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        title="Konfirmasi Hapus"
        size="sm"
      >
        <div className="text-center space-y-4">
          <div className="w-14 h-14 bg-red-50 rounded-full flex items-center justify-center mx-auto">
            <svg className="w-7 h-7 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <p className="text-gray-700">Yakin ingin menghapus data ini? Aksi ini tidak bisa dibatalkan.</p>
          <div className="flex gap-3">
            <button onClick={() => setDeleteId(null)} className="flex-1 px-4 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-900 rounded-xl transition-colors">
              Batal
            </button>
            <button onClick={() => deleteId && handleDelete(deleteId)} className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white rounded-xl transition-colors">
              Hapus
            </button>
          </div>
        </div>
      </Modal>

      {/* Galeri Identitas Modal */}
      <Modal
        isOpen={!!galeriData}
        onClose={() => setGaleriData(null)}
        title={`Identitas — ${galeriData?.nama}`}
        size="lg"
      >
        {galeriData && (
          <div className="space-y-4">
            {/* Viewer utama */}
            <div className="relative bg-black rounded-xl overflow-hidden flex items-center justify-center min-h-64">
              {galeriData.urls[galeriIdx].match(/\.(mp4|webm|mov)$/i) ? (
                <video
                  key={galeriData.urls[galeriIdx]}
                  src={galeriData.urls[galeriIdx]}
                  controls
                  className="max-h-96 w-full object-contain"
                />
              ) : (
                <img
                  src={galeriData.urls[galeriIdx]}
                  alt={`Identitas ${galeriIdx + 1}`}
                  className="max-h-96 w-full object-contain"
                />
              )}

              {/* Navigasi prev/next */}
              {galeriData.urls.length > 1 && (
                <>
                  <button
                    onClick={() => setGaleriIdx(i => (i - 1 + galeriData.urls.length) % galeriData.urls.length)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/60 hover:bg-black/80 text-white rounded-full p-2 transition-colors"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>
                  <button
                    onClick={() => setGaleriIdx(i => (i + 1) % galeriData.urls.length)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/60 hover:bg-black/80 text-white rounded-full p-2 transition-colors"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                  {/* Counter */}
                  <span className="absolute bottom-2 right-3 bg-black/60 text-white text-xs px-2 py-1 rounded-full">
                    {galeriIdx + 1} / {galeriData.urls.length}
                  </span>
                </>
              )}
            </div>

            {/* Strip thumbnail */}
            {galeriData.urls.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {galeriData.urls.map((url, i) => (
                  <button
                    key={url}
                    onClick={() => setGaleriIdx(i)}
                    className={`flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-colors ${
                      i === galeriIdx ? 'border-indigo-500' : 'border-gray-200 hover:border-gray-400'
                    }`}
                  >
                    {url.match(/\.(mp4|webm|mov)$/i) ? (
                      <div className="w-full h-full bg-gray-100 flex items-center justify-center">
                        <svg className="w-6 h-6 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </div>
                    ) : (
                      <img src={url} alt={`Thumb ${i + 1}`} className="w-full h-full object-cover" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}


