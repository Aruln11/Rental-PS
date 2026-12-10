'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase, type Karyawan, type Pelanggan } from '@/lib/supabase'
import { formatRupiah, formatDateTime, generateKaryawanId } from '@/lib/utils'
import Modal from '@/components/Modal'
import ToastContainer from '@/components/ToastContainer'
import { useToast } from '@/hooks/useToast'
import { useRealtime } from '@/hooks/useRealtime'

type FilterPendapatan = 'hari_ini' | 'minggu_ini' | 'bulan_ini' | 'semua'
const filterLabel: Record<FilterPendapatan, string> = {
  hari_ini: 'Hari Ini', minggu_ini: 'Minggu Ini', bulan_ini: 'Bulan Ini', semua: 'Semua'
}

export default function KaryawanPage() {
  const [karyawanList, setKaryawanList] = useState<Karyawan[]>([])
  const [loading, setLoading] = useState(true)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editData, setEditData] = useState<Karyawan | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [selectedKaryawan, setSelectedKaryawan] = useState<Karyawan | null>(null)
  const [transaksiKaryawan, setTransaksiKaryawan] = useState<Pelanggan[]>([])
  const [filterPendapatan, setFilterPendapatan] = useState<FilterPendapatan>('bulan_ini')
  const [loadingTransaksi, setLoadingTransaksi] = useState(false)
  const [payingIds, setPayingIds] = useState<Set<string>>(new Set())
  const [payingAll, setPayingAll] = useState(false)
  const { toasts, addToast, removeToast } = useToast()
  const [form, setForm] = useState({ nama: '', no_telepon: '', komisi_persen: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [generatingToken, setGeneratingToken] = useState<string | null>(null)

  const fetchKaryawan = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase.from('karyawan').select('*').order('nama')
    if (data) setKaryawanList(data)
    setLoading(false)
  }, [])

  useEffect(() => { fetchKaryawan() }, [fetchKaryawan])

  // Ref agar callback realtime selalu memakai nilai terbaru
  const selectedKaryawanRef = useRef<Karyawan | null>(null)
  const filterPendapatanRef = useRef<FilterPendapatan>(filterPendapatan)
  selectedKaryawanRef.current = selectedKaryawan
  filterPendapatanRef.current = filterPendapatan

  // Realtime: daftar karyawan & transaksi komisi refresh otomatis
  useRealtime(['karyawan', 'pelanggan'], () => {
    fetchKaryawan()
    const k = selectedKaryawanRef.current
    if (k) fetchTransaksiKaryawan(k.id, filterPendapatanRef.current)
  })

  const generateToken = () => {
    const arr = new Uint8Array(24)
    crypto.getRandomValues(arr)
    return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('')
  }

  const handleGenerateLink = async (k: Karyawan) => {
    setGeneratingToken(k.id)
    const token = generateToken()
    const { error } = await supabase.from('karyawan').update({ link_token: token }).eq('id', k.id)
    if (error) { addToast('Gagal membuat link', 'error') }
    else { await fetchKaryawan(); addToast('Link berhasil dibuat ✅', 'success') }
    setGeneratingToken(null)
  }

  const handleCopyLink = (token: string) => {
    const url = `${window.location.origin}/komisi/${token}`
    navigator.clipboard.writeText(url)
    addToast('Link berhasil disalin 📋', 'success')
  }

  const handleToggleAkses = async (k: Karyawan) => {
    const { error } = await supabase
      .from('karyawan')
      .update({ akses_input: !k.akses_input })
      .eq('id', k.id)
    if (error) { addToast('Gagal mengubah akses', 'error') }
    else {
      fetchKaryawan()
      addToast(!k.akses_input ? `Akses input diaktifkan untuk ${k.nama}` : `Akses input dinonaktifkan`, 'success')
    }
  }

  const fetchTransaksiKaryawan = useCallback(async (karyawanId: string, filter: FilterPendapatan) => {
    setLoadingTransaksi(true)
    let query = supabase.from('pelanggan').select('*, ps_units(*), karyawan(*)').eq('karyawan_id', karyawanId).order('created_at', { ascending: false })
    const now = new Date()
    if (filter === 'hari_ini') query = query.gte('created_at', new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString())
    else if (filter === 'minggu_ini') { const day = now.getDay(); const diff = now.getDate() - day + (day === 0 ? -6 : 1); query = query.gte('created_at', new Date(now.getFullYear(), now.getMonth(), diff).toISOString()) }
    else if (filter === 'bulan_ini') query = query.gte('created_at', new Date(now.getFullYear(), now.getMonth(), 1).toISOString())
    const { data } = await query
    if (data) setTransaksiKaryawan(data as Pelanggan[])
    setLoadingTransaksi(false)
  }, [])

  useEffect(() => {
    if (selectedKaryawan) fetchTransaksiKaryawan(selectedKaryawan.id, filterPendapatan)
  }, [selectedKaryawan, filterPendapatan, fetchTransaksiKaryawan])

  const handleBayarSatu = async (transaksiId: string) => {
    setPayingIds(prev => new Set(prev).add(transaksiId))
    const { error } = await supabase.from('pelanggan').update({ komisi_dibayar: true, komisi_dibayar_at: new Date().toISOString() }).eq('id', transaksiId)
    if (error) { addToast('Gagal membayar komisi', 'error') }
    else { addToast('Komisi berhasil dibayarkan ✅', 'success'); if (selectedKaryawan) fetchTransaksiKaryawan(selectedKaryawan.id, filterPendapatan) }
    setPayingIds(prev => { const s = new Set(prev); s.delete(transaksiId); return s })
  }

  const handleBayarSemua = async () => {
    const belumDibayar = transaksiKaryawan.filter(t => !t.komisi_dibayar)
    if (belumDibayar.length === 0) { addToast('Semua komisi sudah dibayar', 'info'); return }
    setPayingAll(true)
    const { error } = await supabase.from('pelanggan').update({ komisi_dibayar: true, komisi_dibayar_at: new Date().toISOString() }).in('id', belumDibayar.map(t => t.id))
    if (error) { addToast('Gagal membayar komisi', 'error') }
    else { addToast(`${belumDibayar.length} komisi berhasil dibayarkan ✅`, 'success'); if (selectedKaryawan) fetchTransaksiKaryawan(selectedKaryawan.id, filterPendapatan) }
    setPayingAll(false)
  }

  const validate = () => {
    const errs: Record<string, string> = {}
    if (!form.nama.trim()) errs.nama = 'Nama wajib diisi'
    if (!form.no_telepon.trim()) errs.no_telepon = 'No. telepon wajib diisi'
    const k = parseFloat(form.komisi_persen)
    if (isNaN(k) || k < 0 || k > 100) errs.komisi_persen = 'Komisi antara 0-100'
    setErrors(errs); return Object.keys(errs).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); if (!validate()) return; setSaving(true)
    const payload = { nama: form.nama.trim(), no_telepon: form.no_telepon.trim(), komisi_persen: parseFloat(form.komisi_persen) }
    if (editData) {
      const { error } = await supabase.from('karyawan').update(payload).eq('id', editData.id)
      if (error) addToast('Gagal mengupdate karyawan', 'error')
      else { addToast('Karyawan berhasil diupdate', 'success'); closeForm(); fetchKaryawan() }
    } else {
      const { data: freshList } = await supabase.from('karyawan').select('id')
      const id = generateKaryawanId((freshList ?? []).map((k: { id: string }) => k.id))
      const { error } = await supabase.from('karyawan').insert({ id, ...payload })
      if (error) addToast('Gagal menambah karyawan', 'error')
      else { addToast('Karyawan berhasil ditambahkan', 'success'); closeForm(); fetchKaryawan() }
    }
    setSaving(false)
  }

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('karyawan').delete().eq('id', id)
    if (error) addToast('Gagal menghapus karyawan', 'error')
    else { addToast('Karyawan berhasil dihapus', 'success'); setDeleteId(null); fetchKaryawan() }
  }

  const openForm = (data?: Karyawan) => {
    setEditData(data ?? null)
    setForm({ nama: data?.nama ?? '', no_telepon: data?.no_telepon ?? '', komisi_persen: data ? String(data.komisi_persen) : '' })
    setErrors({}); setIsFormOpen(true)
  }
  const closeForm = () => { setIsFormOpen(false); setEditData(null); setForm({ nama: '', no_telepon: '', komisi_persen: '' }); setErrors({}) }

  const inputClass = (field: string) =>
    `w-full bg-white border ${errors[field] ? 'border-red-500' : 'border-gray-300'} rounded-xl px-4 py-2.5 text-gray-900 placeholder-gray-400 focus:outline-none focus:border-indigo-500 transition-colors`

  // Gunakan snapshot komisi per transaksi; fallback ke rate sekarang untuk data lama
  // Komisi hanya dihitung untuk transaksi yang sudah selesai
  const komisiPerTransaksi = (t: Pelanggan) => (t.total * (t.komisi_persen_snapshot ?? selectedKaryawan?.komisi_persen ?? 0)) / 100
  const transaksiSelesai = transaksiKaryawan.filter(t => t.status === 'selesai')
  const totalKomisi = transaksiSelesai.reduce((s, t) => s + komisiPerTransaksi(t), 0)
  const komisiLunas = transaksiSelesai.filter(t => t.komisi_dibayar).reduce((s, t) => s + komisiPerTransaksi(t), 0)
  const komisiPending = totalKomisi - komisiLunas
  const totalTransaksi = transaksiKaryawan.reduce((s, t) => s + t.total, 0)
  const belumDibayarCount = transaksiSelesai.filter(t => !t.komisi_dibayar).length

  return (
    <div className="space-y-5">
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Karyawan</h1>
          <p className="text-gray-500 text-sm mt-0.5">Kelola data karyawan dan komisi</p>
        </div>
        <button onClick={() => openForm()}
          className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-xl font-medium transition-colors shrink-0">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Tambah Karyawan
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full" />
        </div>
      ) : karyawanList.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <svg className="w-12 h-12 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
          <p>Belum ada karyawan</p>
        </div>
      ) : (
        <>
          {/* Mobile cards — tanpa avatar */}
          <div className="md:hidden space-y-2.5">
            {karyawanList.map((k) => (
              <div key={k.id} className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                {/* Info */}
                <div className="flex items-center justify-between px-4 pt-3.5 pb-3">
                  <div>
                    <p className="font-semibold text-gray-900 text-sm">{k.nama}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{k.no_telepon}</p>
                  </div>
                  <span className="bg-green-50 text-green-700 border border-green-200 px-2.5 py-1 rounded-full text-xs font-semibold shrink-0">
                    {k.komisi_persen}%
                  </span>
                </div>

                {/* Link token */}
                <div className="px-4 pb-3">
                  {k.link_token ? (
                    <div className="flex items-center gap-2 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2">
                      <svg className="w-3.5 h-3.5 text-gray-300 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                      </svg>
                      <span className="text-gray-400 text-xs font-mono flex-1 truncate">...{k.link_token.slice(-14)}</span>
                      <button onClick={() => handleCopyLink(k.link_token!)} className="p-1 text-indigo-500 hover:text-indigo-700 transition-colors">
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                      </button>
                      <button onClick={() => handleGenerateLink(k)} disabled={generatingToken === k.id} className="p-1 text-amber-500 hover:text-amber-700 transition-colors">
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => handleGenerateLink(k)} disabled={generatingToken === k.id}
                      className="w-full flex items-center justify-center gap-2 py-2 bg-indigo-50 text-indigo-700 border border-indigo-100 rounded-lg text-xs font-medium hover:bg-indigo-100 transition-colors">
                      {generatingToken === k.id
                        ? <div className="animate-spin w-3 h-3 border-2 border-indigo-600 border-t-transparent rounded-full" />
                        : <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" /></svg>
                      }
                      Buat Link Komisi
                    </button>
                  )}
                </div>

                {/* Akses Input Toggle */}
                <div className="flex items-center justify-between px-4 py-3 border-t border-gray-50">
                  <div>
                    <p className="text-xs font-medium text-gray-700">Izinkan Input Pelanggan</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">Karyawan bisa input transaksi lewat link</p>
                  </div>
                  <button
                    onClick={() => handleToggleAkses(k)}
                    aria-pressed={k.akses_input}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${k.akses_input ? 'bg-indigo-600' : 'bg-gray-200'}`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${k.akses_input ? 'translate-x-5' : 'translate-x-0'}`}
                    />
                  </button>
                </div>

                {/* Actions */}
                <div className="grid grid-cols-3 border-t border-gray-100">
                  <button onClick={() => setSelectedKaryawan(k)}
                    className="flex items-center justify-center gap-1.5 py-2.5 text-amber-600 hover:bg-amber-50 text-xs font-medium transition-colors">
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Komisi
                  </button>
                  <button onClick={() => openForm(k)}
                    className="flex items-center justify-center gap-1.5 py-2.5 text-blue-600 hover:bg-blue-50 text-xs font-medium transition-colors border-x border-gray-100">
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                    Edit
                  </button>
                  <button onClick={() => setDeleteId(k.id)}
                    className="flex items-center justify-center gap-1.5 py-2.5 text-red-500 hover:bg-red-50 text-xs font-medium transition-colors">
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                    Hapus
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block bg-white border border-gray-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50">
                    {['ID', 'Nama', 'No. Telepon', 'Komisi', 'Akses Input', 'Link Komisi', 'Aksi'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-gray-400 text-xs font-medium uppercase tracking-wide">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {karyawanList.map((k) => (
                    <tr key={k.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs bg-gray-100 text-indigo-600 px-2 py-1 rounded-md">{k.id}</span>
                      </td>
                      <td className="px-4 py-3 text-gray-900 font-medium text-sm">{k.nama}</td>
                      <td className="px-4 py-3 text-gray-500 text-sm">{k.no_telepon}</td>
                      <td className="px-4 py-3">
                        <span className="bg-green-50 text-green-700 border border-green-200 px-2.5 py-1 rounded-full text-xs font-semibold">{k.komisi_persen}%</span>
                      </td>
                      <td className="px-4 py-3">
                        <button onClick={() => handleToggleAkses(k)}
                          className={`relative flex-shrink-0 rounded-full transition-colors`}
                          style={{ width: 40, height: 22, background: k.akses_input ? '#4f46e5' : '#e5e7eb' }}
                          title={k.akses_input ? 'Nonaktifkan akses input' : 'Aktifkan akses input'}
                        >
                          <span style={{
                            position: 'absolute', top: 2, left: k.akses_input ? 20 : 2,
                            width: 18, height: 18, background: 'white', borderRadius: '50%',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.15)', transition: 'left 0.15s'
                          }} />
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        {k.link_token ? (
                          <div className="flex items-center gap-1.5">
                            <span className="text-gray-400 text-xs font-mono bg-gray-100 px-2 py-1 rounded-md truncate max-w-[100px]">...{k.link_token.slice(-8)}</span>
                            <button onClick={() => handleCopyLink(k.link_token!)} className="p-1.5 text-indigo-500 hover:bg-indigo-50 rounded-lg transition-colors">
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                            </button>
                            <button onClick={() => handleGenerateLink(k)} disabled={generatingToken === k.id} className="p-1.5 text-amber-500 hover:bg-amber-50 rounded-lg transition-colors">
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                            </button>
                          </div>
                        ) : (
                          <button onClick={() => handleGenerateLink(k)} disabled={generatingToken === k.id}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors">
                            {generatingToken === k.id ? <div className="animate-spin w-3 h-3 border-2 border-white border-t-transparent rounded-full" /> : <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" /></svg>}
                            Buat Link
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button onClick={() => setSelectedKaryawan(k)} title="Komisi" className="p-1.5 text-amber-500 hover:bg-amber-50 rounded-lg transition-colors">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                          </button>
                          <button onClick={() => openForm(k)} title="Edit" className="p-1.5 text-blue-500 hover:bg-blue-50 rounded-lg transition-colors">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                          </button>
                          <button onClick={() => setDeleteId(k.id)} title="Hapus" className="p-1.5 text-red-400 hover:bg-red-50 rounded-lg transition-colors">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Form Modal */}
      <Modal isOpen={isFormOpen} onClose={closeForm} title={editData ? 'Edit Karyawan' : 'Tambah Karyawan'} size="sm">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-gray-500 mb-1.5 font-medium">Nama *</label>
            <input type="text" value={form.nama} onChange={e => setForm({ ...form, nama: e.target.value })} placeholder="Nama lengkap" className={inputClass('nama')} />
            {errors.nama && <p className="text-red-500 text-xs mt-1">{errors.nama}</p>}
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1.5 font-medium">No. Telepon *</label>
            <input type="text" value={form.no_telepon} onChange={e => setForm({ ...form, no_telepon: e.target.value })} placeholder="08xxxxxxxxxx" className={inputClass('no_telepon')} />
            {errors.no_telepon && <p className="text-red-500 text-xs mt-1">{errors.no_telepon}</p>}
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1.5 font-medium">Komisi (%) *</label>
            <input type="number" min="0" max="100" step="0.5" value={form.komisi_persen} onChange={e => setForm({ ...form, komisi_persen: e.target.value })} placeholder="Contoh: 10" className={inputClass('komisi_persen')} />
            {errors.komisi_persen && <p className="text-red-500 text-xs mt-1">{errors.komisi_persen}</p>}
          </div>
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={closeForm} className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl transition-colors font-medium text-sm">Batal</button>
            <button type="submit" disabled={saving} className="flex-1 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl transition-colors font-medium text-sm">
              {saving ? 'Menyimpan...' : editData ? 'Update' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Komisi Modal — redesign */}
      <Modal isOpen={!!selectedKaryawan} onClose={() => setSelectedKaryawan(null)} title={`Komisi — ${selectedKaryawan?.nama}`} size="lg">
        {selectedKaryawan && (
          <div className="space-y-4">

            {/* Filter — segmented */}
            <div className="flex bg-gray-100 rounded-xl p-1">
              {(Object.keys(filterLabel) as FilterPendapatan[]).map(f => (
                <button key={f} onClick={() => setFilterPendapatan(f)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    filterPendapatan === f ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-600'
                  }`}>
                  {filterLabel[f]}
                </button>
              ))}
            </div>

            {/* Summary 4 kotak */}
            <div className="grid grid-cols-4 gap-2">
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 text-center">
                <p className="text-gray-400 text-[10px] mb-1">Transaksi</p>
                <p className="font-bold text-gray-900 text-lg leading-none">{transaksiKaryawan.length}</p>
              </div>
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 text-center">
                <p className="text-gray-400 text-[10px] mb-1">Omset</p>
                <p className="font-semibold text-gray-800 text-xs leading-tight">{formatRupiah(totalTransaksi)}</p>
              </div>
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-100 text-center">
                <p className="text-amber-400 text-[10px] mb-1">Bisa ditarik</p>
                <p className="font-bold text-amber-600 text-xs leading-tight">{formatRupiah(komisiPending)}</p>
                {belumDibayarCount > 0 && <p className="text-amber-300 text-[10px] mt-0.5">{belumDibayarCount}x</p>}
              </div>
              <div className="p-3 bg-green-50 rounded-xl border border-green-100 text-center">
                <p className="text-green-400 text-[10px] mb-1">Sudah ditarik</p>
                <p className="font-bold text-green-600 text-xs leading-tight">{formatRupiah(komisiLunas)}</p>
              </div>
            </div>

            {/* Bayar semua */}
            {belumDibayarCount > 0 && (
              <button onClick={handleBayarSemua} disabled={payingAll}
                className="w-full py-2.5 bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white rounded-xl font-medium text-sm transition-colors flex items-center justify-center gap-2">
                {payingAll
                  ? <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                  : <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                }
                Bayar Semua — {belumDibayarCount} transaksi · {formatRupiah(komisiPending)}
              </button>
            )}

            {/* List transaksi */}
            <div className="rounded-xl border border-gray-100 overflow-hidden">
              {/* Sub-header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                <h3 className="text-sm font-semibold text-gray-800">Riwayat Transaksi</h3>
                <span className="text-xs text-gray-400">{transaksiKaryawan.length} transaksi</span>
              </div>
              {loadingTransaksi ? (
                <div className="flex justify-center py-10">
                  <div className="animate-spin w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full" />
                </div>
              ) : transaksiKaryawan.length === 0 ? (
                <div className="text-center py-10">
                  <p className="text-gray-400 text-sm">Tidak ada transaksi</p>
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto">
                  {transaksiKaryawan.map((t, i) => {
                    const komisiNominal = komisiPerTransaksi(t)
                    const lunas = t.komisi_dibayar
                    return (
                      <div key={t.id} className={`flex items-center gap-3 px-4 py-3.5 ${i > 0 ? 'border-t border-gray-50' : ''} hover:bg-gray-50 transition-colors`}>
                        {/* Status dot */}
                        <div className={`w-2 h-2 rounded-full flex-shrink-0 mt-0.5 ${lunas ? 'bg-green-400' : 'bg-amber-400'}`} />
                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{t.nama}</p>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className="text-xs text-indigo-500 font-medium">{t.ps_units?.nama}</span>
                            <span className="text-gray-200 text-xs">·</span>
                            <span className="text-xs text-gray-400">{formatRupiah(t.total)}</span>
                            <span className="text-gray-200 text-xs">·</span>
                            <span className="text-xs text-gray-400">{formatDateTime(t.created_at)}</span>
                          </div>
                        </div>
                        {/* Komisi & aksi — warna amber sama dengan POV karyawan */}
                        <div className="text-right flex-shrink-0">
                          <p className="text-sm font-bold text-gray-900">{formatRupiah(komisiNominal)}</p>
                          {lunas ? (
                            <span className="text-[10px] font-medium text-green-500">✓ Lunas</span>
                          ) : (
                            <button onClick={() => handleBayarSatu(t.id)} disabled={payingIds.has(t.id)}
                              className="mt-0.5 inline-block px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded text-[10px] font-medium hover:bg-amber-100 disabled:opacity-50 transition-colors">
                              {payingIds.has(t.id) ? '...' : 'Bayar'}
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirm */}
      <Modal isOpen={!!deleteId} onClose={() => setDeleteId(null)} title="Hapus Karyawan" size="sm">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center mx-auto">
            <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <p className="text-gray-700 text-sm">Yakin ingin menghapus karyawan ini?</p>
          <div className="flex gap-2">
            <button onClick={() => setDeleteId(null)} className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl transition-colors font-medium text-sm">Batal</button>
            <button onClick={() => deleteId && handleDelete(deleteId)} className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white rounded-xl transition-colors font-medium text-sm">Hapus</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
