'use client'

import { useState, useEffect, use, useCallback, useRef } from 'react'
import { supabase, type Karyawan, type Pelanggan, type PsUnit } from '@/lib/supabase'
import { formatRupiah, formatDateTime, hitungJamSelesai, getStatus } from '@/lib/utils'
import type { StrukData } from '@/app/pelanggan/FormPelanggan'
import Struk from '@/app/pelanggan/Struk'
import { useRealtime } from '@/hooks/useRealtime'

export const dynamic = 'force-dynamic'

type FilterPendapatan = 'hari_ini' | 'minggu_ini' | 'bulan_ini' | 'semua'
const filterLabel: Record<FilterPendapatan, string> = {
  hari_ini: 'Hari Ini', minggu_ini: 'Minggu Ini', bulan_ini: 'Bulan Ini', semua: 'Semua',
}
type Tab = 'komisi' | 'transaksi'

export default function KomisiPublikPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params)
  const [karyawan, setKaryawan] = useState<Karyawan | null>(null)
  const [transaksi, setTransaksi] = useState<Pelanggan[]>([])
  const [filter, setFilter] = useState<FilterPendapatan>('bulan_ini')
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [tab, setTab] = useState<Tab>('komisi')
  const [psUnits, setPsUnits] = useState<PsUnit[]>([])
  const [myPelanggan, setMyPelanggan] = useState<Pelanggan[]>([])
  const [loadingPelanggan, setLoadingPelanggan] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editPelanggan, setEditPelanggan] = useState<Pelanggan | null>(null)
  const [strukData, setStrukData] = useState<StrukData | null>(null)
  const [showStruk, setShowStruk] = useState(false)
  const [struk4Riwayat, setStruk4Riwayat] = useState<StrukData | null>(null)
  const [form, setForm] = useState({ nama: '', no_telepon: '', ps_id: '', jumlah_jam: '', metode_bayar: 'cash' as 'cash' | 'qris', uang_dibayar: '' })
  const [identitasFiles, setIdentitasFiles] = useState<File[]>([])
  const [identitasPreviews, setIdentitasPreviews] = useState<string[]>([])
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [searchKode, setSearchKode] = useState('')

  useEffect(() => {
    supabase.from('karyawan').select('*').eq('link_token', token).single()
      .then(({ data }) => { if (!data) { setNotFound(true); setLoading(false) } else setKaryawan(data) })
  }, [token])

  const fetchTransaksi = useCallback(async (k: Karyawan, f: FilterPendapatan) => {
    setLoading(true)
    let q = supabase.from('pelanggan').select('*, ps_units(*)').eq('karyawan_id', k.id).order('created_at', { ascending: false })
    const now = new Date()
    if (f === 'hari_ini') q = q.gte('created_at', new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString())
    else if (f === 'minggu_ini') { const d = now.getDay(); q = q.gte('created_at', new Date(now.getFullYear(), now.getMonth(), now.getDate() - d + (d === 0 ? -6 : 1)).toISOString()) }
    else if (f === 'bulan_ini') q = q.gte('created_at', new Date(now.getFullYear(), now.getMonth(), 1).toISOString())
    const { data } = await q
    if (data) setTransaksi(data as Pelanggan[])
    setLoading(false)
  }, [])

  useEffect(() => {
    if (karyawan) fetchTransaksi(karyawan, filter)
  }, [karyawan, filter, fetchTransaksi])

  const fetchInputData = async (k: Karyawan) => {
    setLoadingPelanggan(true)
    const [{ data: ps }, { data: pel }, { data: aktif }] = await Promise.all([
      supabase.from('ps_units').select('*').order('nama'),
      supabase.from('pelanggan').select('*, ps_units(*)').eq('karyawan_id', k.id).order('created_at', { ascending: false }).limit(30),
      supabase.from('pelanggan').select('ps_id').eq('status', 'aktif'),
    ])
    if (ps) {
      const p: Record<string, number> = {}
      ;(aktif ?? []).forEach((t: { ps_id: string }) => { p[t.ps_id] = (p[t.ps_id] ?? 0) + 1 })
      setPsUnits(ps.map((u: PsUnit) => ({ ...u, sedang_dipakai: p[u.id] ?? 0 })))
    }
    if (pel) setMyPelanggan(pel as Pelanggan[])
    setLoadingPelanggan(false)
  }

  useEffect(() => { if (karyawan?.akses_input) fetchInputData(karyawan) }, [karyawan])

  // Ref nilai terbaru untuk callback realtime
  const karyawanRef = useRef<Karyawan | null>(null)
  const filterRef = useRef<FilterPendapatan>(filter)
  karyawanRef.current = karyawan
  filterRef.current = filter

  // Realtime: komisi & transaksi refresh otomatis tanpa reload
  useRealtime(['pelanggan', 'karyawan', 'ps_units'], () => {
    const k = karyawanRef.current
    if (!k) return
    // Refresh data karyawan (rate komisi bisa berubah)
    supabase.from('karyawan').select('*').eq('id', k.id).single()
      .then(({ data }) => { if (data) setKaryawan(data) })
    fetchTransaksi(k, filterRef.current)
    if (k.akses_input) fetchInputData(k)
  })

  const selectedPs = psUnits.find(p => p.id === form.ps_id)
  const jumlahJam = parseInt(form.jumlah_jam) || 0
  const jamMulai = new Date()
  const jamSelesai = jumlahJam > 0 ? hitungJamSelesai(jamMulai, jumlahJam) : null
  const totalBayar = selectedPs ? selectedPs.harga_per_jam * jumlahJam : 0
  const uangDibayar = parseInt(form.uang_dibayar.replace(/\D/g, '')) || 0
  const kembalian = form.metode_bayar === 'cash' ? Math.max(0, uangDibayar - totalBayar) : 0
  const kurang = form.metode_bayar === 'cash' && uangDibayar > 0 && uangDibayar < totalBayar

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (!files.length) return
    setIdentitasFiles(prev => [...prev, ...files])
    setIdentitasPreviews(prev => [...prev, ...files.map(f => URL.createObjectURL(f))])
    e.target.value = ''
  }
  const removeFile = (i: number) => {
    setIdentitasFiles(prev => prev.filter((_, j) => j !== i))
    setIdentitasPreviews(prev => { URL.revokeObjectURL(prev[i]); return prev.filter((_, j) => j !== i) })
  }
  const isVideo = (src: string, file?: File) => file ? file.type.startsWith('video') : /\.(mp4|webm|mov|avi)$/i.test(src)

  // Generate kode transaksi unik format: A[nomorPS]-[urutan 4 digit]
  const generateKodeTransaksi = async (psNama: string): Promise<string> => {
    const nomorPs = psNama.replace(/\D/g, '')
    const prefix = `A${nomorPs}-`
    const { data } = await supabase
      .from('pelanggan')
      .select('kode_transaksi')
      .like('kode_transaksi', `${prefix}%`)
      .order('kode_transaksi', { ascending: false })
      .limit(1)
    let nextNum = 1
    if (data && data.length > 0 && data[0].kode_transaksi) {
      const parsed = parseInt(data[0].kode_transaksi.replace(prefix, ''), 10)
      if (!isNaN(parsed)) nextNum = parsed + 1
    }
    return `${prefix}${String(nextNum).padStart(4, '0')}`
  }

  const resetForm = () => {
    setForm({ nama: '', no_telepon: '', ps_id: '', jumlah_jam: '', metode_bayar: 'cash', uang_dibayar: '' })
    setIdentitasFiles([]); setIdentitasPreviews([]); setFormErrors({})
    setEditPelanggan(null)
  }

  const openEdit = (p: Pelanggan) => {
    setEditPelanggan(p)
    setForm({ nama: p.nama, no_telepon: p.no_telepon, ps_id: p.ps_id, jumlah_jam: String(p.jumlah_jam), metode_bayar: p.metode_bayar, uang_dibayar: '' })
    setFormErrors({})
    setShowForm(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!karyawan) return
    const errs: Record<string, string> = {}
    if (!form.nama.trim()) errs.nama = 'Nama wajib diisi'
    if (!form.no_telepon.trim()) errs.no_telepon = 'No. telepon wajib diisi'
    if (!form.ps_id) errs.ps_id = 'Pilih PS'
    if (!form.jumlah_jam || jumlahJam <= 0) errs.jumlah_jam = 'Jumlah jam harus > 0'
    if (form.metode_bayar === 'cash' && uangDibayar > 0 && uangDibayar < totalBayar) errs.uang_dibayar = 'Uang kurang'
    setFormErrors(errs)
    if (Object.keys(errs).length > 0) return
    setSubmitting(true)
    try {
      let identitas_url: string[] = []
      if (identitasFiles.length > 0) {
        identitas_url = await Promise.all(identitasFiles.map(async file => {
          const ext = file.name.split('.').pop()
          const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
          const { error } = await supabase.storage.from('identitas').upload(fileName, file, { upsert: true })
          if (error) throw error
          return supabase.storage.from('identitas').getPublicUrl(fileName).data.publicUrl
        }))
      }
      const mulai = editPelanggan ? new Date(editPelanggan.jam_mulai) : new Date()
      const selesai = hitungJamSelesai(mulai, jumlahJam)
      const total = (selectedPs?.harga_per_jam ?? 0) * jumlahJam
      const payload = {
        nama: form.nama.trim(), no_telepon: form.no_telepon.trim(),
        identitas_url: identitas_url.length > 0 ? identitas_url : (editPelanggan?.identitas_url ?? null),
        ps_id: form.ps_id, jumlah_jam: jumlahJam,
        jam_mulai: mulai.toISOString(), jam_selesai: selesai.toISOString(),
        total, metode_bayar: form.metode_bayar, karyawan_id: karyawan.id,
        komisi_persen_snapshot: karyawan.komisi_persen,
        status: getStatus(selesai.toISOString(), editPelanggan?.jam_dikembalikan ?? null),
      }
      let error
      if (editPelanggan) {
        // Edit transaksi: snapshot komisi tidak diubah (riwayat tetap)
        const { komisi_persen_snapshot, ...payloadTanpaSnapshot } = payload
        ;({ error } = await supabase.from('pelanggan').update(payloadTanpaSnapshot).eq('id', editPelanggan.id))
      } else {
        const kode_transaksi = await generateKodeTransaksi(selectedPs?.nama ?? '')
        ;({ error } = await supabase.from('pelanggan').insert({ ...payload, kode_transaksi }))
        if (!error) {
          const sd: StrukData = {
            kode_transaksi,
            nama: form.nama.trim(), no_telepon: form.no_telepon.trim(),
            ps_nama: selectedPs?.nama ?? '', jumlah_jam: jumlahJam,
            jam_mulai: mulai.toISOString(), jam_selesai: selesai.toISOString(),
            total, metode_bayar: form.metode_bayar,
            uang_dibayar: form.metode_bayar === 'cash' ? uangDibayar : total,
            kembalian: form.metode_bayar === 'cash' ? kembalian : 0,
            karyawan_nama: karyawan.nama, created_at: mulai.toISOString(),
          }
          setStrukData(sd); setShowStruk(true)
        }
      }
      if (error) throw error
      setShowForm(false); resetForm()
      await fetchInputData(karyawan)
    } catch { alert('Gagal menyimpan, coba lagi') }
    finally { setSubmitting(false) }
  }

  const handleSelesai = async (id: string) => {
    await supabase.from('pelanggan').update({ status: 'selesai', jam_dikembalikan: new Date().toISOString() }).eq('id', id)
    if (karyawan) await fetchInputData(karyawan)
  }

  const buatStrukDariPelanggan = (p: Pelanggan): StrukData => ({
    kode_transaksi: p.kode_transaksi ?? '—',
    nama: p.nama, no_telepon: p.no_telepon,
    ps_nama: p.ps_units?.nama ?? '', jumlah_jam: p.jumlah_jam,
    jam_mulai: p.jam_mulai, jam_selesai: p.jam_selesai,
    total: p.total, metode_bayar: p.metode_bayar,
    uang_dibayar: p.total, kembalian: 0,
    karyawan_nama: karyawan?.nama ?? '', created_at: p.created_at,
  })

  const inputCls = (f: string) =>
    `w-full bg-white border ${formErrors[f] ? 'border-red-400' : 'border-gray-300'} rounded-xl px-4 py-2.5 text-gray-900 placeholder-gray-400 text-sm focus:outline-none focus:border-indigo-500 transition-colors`

  if (notFound) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="text-center space-y-3">
        <div className="w-14 h-14 bg-red-50 border border-red-100 rounded-full flex items-center justify-center mx-auto">
          <svg className="w-7 h-7 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
        </div>
        <p className="text-gray-900 font-semibold">Link tidak valid</p>
        <p className="text-gray-400 text-sm">Link tidak ditemukan atau sudah direset.</p>
      </div>
    </div>
  )

  const totalOmset = transaksi.reduce((s, t) => s + t.total, 0)
  // Gunakan snapshot komisi transaksi; fallback ke rate sekarang untuk data lama yang belum di-backfill
  // Komisi hanya dihitung untuk transaksi yang sudah selesai
  const komisiPerTransaksi = (t: Pelanggan) => (t.total * (t.komisi_persen_snapshot ?? karyawan?.komisi_persen ?? 0)) / 100
  const transaksiSelesai = transaksi.filter(t => t.status === 'selesai')
  const totalKomisi = transaksiSelesai.reduce((s, t) => s + komisiPerTransaksi(t), 0)
  const komisiLunas = transaksiSelesai.filter(t => t.komisi_dibayar).reduce((s, t) => s + komisiPerTransaksi(t), 0)
  const bisaDitarik = totalKomisi - komisiLunas

  /* ── Modal helper ── */
  const ModalStruk = ({ struk, onClose }: { struk: StrukData; onClose: () => void }) => (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/25 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-white border border-gray-200 rounded-t-2xl sm:rounded-xl shadow-xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 flex-shrink-0">
          <h2 className="text-sm font-semibold text-gray-900">Struk Transaksi</h2>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1"><Struk struk={struk} onClose={onClose} /></div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Modal Struk setelah input */}
      {showStruk && strukData && <ModalStruk struk={strukData} onClose={() => setShowStruk(false)} />}
      {/* Modal Struk dari riwayat */}
      {struk4Riwayat && <ModalStruk struk={struk4Riwayat} onClose={() => setStruk4Riwayat(null)} />}

      {/* Modal Form Tambah Transaksi */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/25 backdrop-blur-[2px]" onClick={() => { setShowForm(false); resetForm() }} />
          <div className="relative w-full max-w-lg bg-white border border-gray-200 rounded-t-2xl sm:rounded-xl shadow-xl max-h-[95vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 flex-shrink-0">
              <h2 className="text-sm font-semibold text-gray-900">{editPelanggan ? 'Edit Transaksi' : 'Tambah Transaksi Baru'}</h2>
              <button onClick={() => { setShowForm(false); resetForm() }} className="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <div className="overflow-y-auto flex-1">
              <form onSubmit={handleSubmit} className="p-4 space-y-4">
                {/* Nama & No Telp */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm text-gray-500 mb-1.5">Nama Pelanggan *</label>
                    <input type="text" value={form.nama} onChange={e => setForm({ ...form, nama: e.target.value })} placeholder="Nama lengkap" className={inputCls('nama')} />
                    {formErrors.nama && <p className="text-red-500 text-xs mt-1">{formErrors.nama}</p>}
                  </div>
                  <div>
                    <label className="block text-sm text-gray-500 mb-1.5">No. Telepon *</label>
                    <input type="text" value={form.no_telepon} onChange={e => setForm({ ...form, no_telepon: e.target.value })} placeholder="08xxxxxxxxxx" className={inputCls('no_telepon')} />
                    {formErrors.no_telepon && <p className="text-red-500 text-xs mt-1">{formErrors.no_telepon}</p>}
                  </div>
                </div>
                {/* Upload Identitas */}
                <div>
                  <label className="block text-sm text-gray-500 mb-1.5">Upload Identitas <span className="text-gray-400">(foto/video)</span></label>
                  {identitasPreviews.length > 0 && (
                    <div className="grid grid-cols-3 gap-2 mb-2">
                      {identitasPreviews.map((prev, i) => (
                        <div key={prev} className="relative group rounded-lg overflow-hidden border border-indigo-200">
                          {isVideo(prev, identitasFiles[i]) ? <video src={prev} className="w-full h-20 object-cover" /> : <img src={prev} alt="" className="w-full h-20 object-cover" />}
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <button type="button" onClick={() => removeFile(i)} className="bg-red-600 text-white rounded-full p-1"><svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg></button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <label className="flex items-center gap-3 border-2 border-dashed border-gray-300 rounded-xl px-4 py-3 hover:border-indigo-500 transition-colors cursor-pointer">
                    <svg className="w-5 h-5 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                    <span className="text-gray-400 text-sm">{identitasPreviews.length > 0 ? `${identitasPreviews.length} file — klik untuk tambah` : 'Upload foto/video KTP'}</span>
                    <input type="file" accept="image/*,video/*" multiple capture="environment" onChange={handleFileChange} className="hidden" />
                  </label>
                </div>
                {/* Pilih PS */}
                <div>
                  <label className="block text-sm text-gray-500 mb-1.5">Pilih PS *</label>
                  <div className="grid grid-cols-3 gap-2">
                    {psUnits.map(ps => {
                      const tersedia = Math.max(0, (ps.jumlah_unit ?? 1) - (ps.sedang_dipakai ?? 0))
                      const penuh = tersedia === 0; const sel = form.ps_id === ps.id
                      return (
                        <button key={ps.id} type="button" disabled={penuh} onClick={() => !penuh && setForm({ ...form, ps_id: ps.id })}
                          className={`py-3 rounded-xl border font-medium text-sm transition-all flex flex-col items-center gap-0.5 ${sel ? 'bg-indigo-600 border-indigo-500 text-white' : penuh ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed' : 'bg-white border-gray-300 text-gray-500 hover:border-indigo-400'}`}>
                          <span>{ps.nama}</span>
                          <span className="text-xs opacity-70">{formatRupiah(ps.harga_per_jam)}/jam</span>
                          <span className={`text-[10px] font-semibold ${sel ? 'text-indigo-100' : penuh ? 'text-red-500' : 'text-green-600'}`}>{penuh ? '🔴 Penuh' : `${tersedia}/${ps.jumlah_unit ?? 1}`}</span>
                        </button>
                      )
                    })}
                  </div>
                  {formErrors.ps_id && <p className="text-red-500 text-xs mt-1">{formErrors.ps_id}</p>}
                </div>
                {/* Jumlah Jam */}
                <div>
                  <label className="block text-sm text-gray-500 mb-1.5">Berapa Jam *</label>
                  <input type="number" min="1" max="24" value={form.jumlah_jam} onChange={e => setForm({ ...form, jumlah_jam: e.target.value })} placeholder="Contoh: 3" className={inputCls('jumlah_jam')} />
                  {formErrors.jumlah_jam && <p className="text-red-500 text-xs mt-1">{formErrors.jumlah_jam}</p>}
                </div>
                {/* Preview */}
                {jumlahJam > 0 && selectedPs && (
                  <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 space-y-3">
                    <p className="text-indigo-700 font-medium text-sm">Preview Rental</p>
                    <div className="grid grid-cols-3 gap-3">
                      <div><p className="text-gray-500 text-xs">📅 Mulai</p><p className="text-gray-900 font-medium text-xs">{formatDateTime(jamMulai.toISOString())}</p></div>
                      <div><p className="text-gray-500 text-xs">⏰ Selesai</p><p className="text-gray-900 font-medium text-xs">{jamSelesai ? formatDateTime(jamSelesai.toISOString()) : '-'}</p></div>
                      <div><p className="text-gray-500 text-xs">💰 Total</p><p className="text-indigo-600 font-bold">{formatRupiah(totalBayar)}</p></div>
                    </div>
                    {form.metode_bayar === 'cash' && uangDibayar > 0 && (
                      <div className={`rounded-lg p-3 flex items-center justify-between ${kurang ? 'bg-red-50 border border-red-200' : 'bg-green-50 border border-green-200'}`}>
                        <div><p className="text-gray-500 text-xs">Uang Diterima</p><p className="text-gray-900 font-semibold text-sm">{formatRupiah(uangDibayar)}</p></div>
                        <div className="text-right"><p className="text-gray-500 text-xs">{kurang ? '⚠️ Kurang' : '💵 Kembalian'}</p><p className={`font-bold text-lg ${kurang ? 'text-red-500' : 'text-green-600'}`}>{kurang ? formatRupiah(totalBayar - uangDibayar) : formatRupiah(kembalian)}</p></div>
                      </div>
                    )}
                  </div>
                )}
                {/* Metode */}
                <div>
                  <label className="block text-sm text-gray-500 mb-1.5">Metode Pembayaran *</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['cash', 'qris'] as const).map(m => (
                      <button key={m} type="button" onClick={() => setForm({ ...form, metode_bayar: m, uang_dibayar: '' })}
                        className={`py-2.5 rounded-xl border font-medium text-sm uppercase transition-all ${form.metode_bayar === m ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-white border-gray-300 text-gray-500 hover:border-indigo-400'}`}>{m}</button>
                    ))}
                  </div>
                </div>
                {/* Uang diterima */}
                {form.metode_bayar === 'cash' && totalBayar > 0 && (
                  <div>
                    <label className="block text-sm text-gray-500 mb-1.5">Uang Diterima (Rp)</label>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm">Rp</span>
                      <input type="text" inputMode="numeric"
                        value={form.uang_dibayar ? Number(form.uang_dibayar).toLocaleString('id-ID') : ''}
                        onChange={e => setForm({ ...form, uang_dibayar: e.target.value.replace(/\D/g, '') })}
                        placeholder={`Min. ${totalBayar.toLocaleString('id-ID')}`}
                        className={`w-full bg-white border ${formErrors.uang_dibayar ? 'border-red-400' : 'border-gray-300'} rounded-xl pl-10 pr-4 py-2.5 text-gray-900 placeholder-gray-400 text-sm focus:outline-none focus:border-indigo-500 transition-colors`} />
                    </div>
                    {formErrors.uang_dibayar && <p className="text-red-500 text-xs mt-1">{formErrors.uang_dibayar}</p>}
                    <div className="flex gap-2 mt-2 flex-wrap">
                      {[totalBayar, ...[50000, 100000, 50000 * Math.ceil(totalBayar / 50000)].filter((v, i, a) => v > totalBayar && a.indexOf(v) === i).slice(0, 3)].map(n => (
                        <button key={n} type="button" onClick={() => setForm({ ...form, uang_dibayar: String(n) })}
                          className="px-3 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs rounded-lg transition-colors">{formatRupiah(n)}</button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="flex gap-3 pb-2">
                  <button type="button" onClick={() => { setShowForm(false); resetForm() }} className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-medium text-sm transition-colors">Batal</button>
                  <button type="submit" disabled={submitting}
                    className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl font-medium text-sm transition-colors flex items-center justify-center gap-2">
                    {submitting && <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />}
                    {submitting ? 'Menyimpan...' : editPelanggan ? 'Update' : 'Simpan'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-4 py-3.5 sticky top-0 z-10">
        <div className="max-w-lg mx-auto flex items-center gap-2.5">
          <div className="w-7 h-7 bg-indigo-600 rounded-lg flex items-center justify-center flex-shrink-0">
            <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 4a2 2 0 114 0v1a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-1a2 2 0 100 4h1a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-1a2 2 0 10-4 0v1a1 1 0 01-1 1H7a1 1 0 01-1-1v-3a1 1 0 00-1-1H4a2 2 0 110-4h1a1 1 0 001-1V7a1 1 0 011-1h3a1 1 0 001-1V4z" /></svg>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-gray-400 text-xs leading-none">Rental PS</p>
            <p className="text-gray-900 font-semibold text-sm leading-tight truncate">{karyawan?.nama ?? '...'}</p>
          </div>
          <span className="bg-green-50 text-green-700 border border-green-200 px-2.5 py-1 rounded-full text-xs font-semibold shrink-0">{karyawan?.komisi_persen ?? 0}%</span>
        </div>
        {karyawan?.akses_input && (
          <div className="max-w-lg mx-auto mt-3 flex bg-gray-100 rounded-xl p-1">
            {(['komisi', 'transaksi'] as Tab[]).map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${tab === t ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}>
                {t === 'komisi' ? 'Komisi' : 'Transaksi'}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="max-w-lg mx-auto px-4 py-5 space-y-4">

        {/* ══ TAB KOMISI ══ */}
        {tab === 'komisi' && (
          <>
            <div className="flex bg-white border border-gray-100 rounded-xl p-1">
              {(Object.keys(filterLabel) as FilterPendapatan[]).map(f => (
                <button key={f} onClick={() => setFilter(f)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${filter === f ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}>
                  {filterLabel[f]}
                </button>
              ))}
            </div>
            {loading ? (
              <div className="flex justify-center py-16"><div className="animate-spin w-7 h-7 border-2 border-indigo-500 border-t-transparent rounded-full" /></div>
            ) : (
              <>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { label: 'Transaksi', val: `${transaksi.length}`, cls: 'text-gray-900 text-lg', bg: 'bg-white border-gray-100' },
                    { label: 'Omset', val: formatRupiah(totalOmset), cls: 'text-gray-800 text-xs', bg: 'bg-white border-gray-100' },
                    { label: 'Bisa ditarik', val: formatRupiah(bisaDitarik), cls: 'text-amber-600 text-xs', bg: 'bg-amber-50 border-amber-100' },
                    { label: 'Sudah ditarik', val: formatRupiah(komisiLunas), cls: 'text-green-600 text-xs', bg: 'bg-green-50 border-green-100' },
                  ].map(c => (
                    <div key={c.label} className={`p-3 rounded-xl border text-center ${c.bg}`}>
                      <p className="text-[10px] text-gray-400 mb-1">{c.label}</p>
                      <p className={`font-bold leading-tight ${c.cls}`}>{c.val}</p>
                    </div>
                  ))}
                </div>
                <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                    <h2 className="text-sm font-semibold text-gray-800">Riwayat Transaksi</h2>
                    <span className="text-xs text-gray-400">{transaksi.length} transaksi</span>
                  </div>
                  {transaksi.length === 0 ? (
                    <div className="text-center py-12"><p className="text-gray-400 text-sm">Tidak ada transaksi</p></div>
                  ) : (
                    <div>
                      {transaksi.map((t, i) => {
                        const k = komisiPerTransaksi(t)
                        return (
                          <div key={t.id} className={`flex items-center gap-3 px-4 py-3.5 ${i > 0 ? 'border-t border-gray-50' : ''}`}>
                            <div className={`w-2 h-2 rounded-full flex-shrink-0 mt-0.5 ${t.komisi_dibayar ? 'bg-green-400' : 'bg-amber-400'}`} />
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
                            <div className="text-right flex-shrink-0">
                              <p className="text-sm font-bold text-gray-900">{formatRupiah(k)}</p>
                              <span className={`text-[10px] font-medium ${t.komisi_dibayar ? 'text-green-500' : 'text-amber-500'}`}>{t.komisi_dibayar ? '✓ Lunas' : '○ Menunggu'}</span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* ══ TAB TRANSAKSI ══ */}
        {tab === 'transaksi' && karyawan?.akses_input && (
          <>
            {/* Tombol tambah transaksi */}
            <button onClick={() => setShowForm(true)}
              className="w-full flex items-center justify-center gap-2 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-medium text-sm transition-colors">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
              Tambah Transaksi
            </button>

            {/* Search kode */}
            <div className="relative">
              <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                value={searchKode}
                onChange={(e) => setSearchKode(e.target.value)}
                placeholder="Cari kode transaksi"
                className="w-full pl-9 pr-9 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-indigo-500 transition-colors bg-white"
              />
              {searchKode && (
                <button onClick={() => setSearchKode('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>

            {/* Riwayat transaksi saya */}
            <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                <p className="text-sm font-semibold text-gray-800">Transaksi Saya</p>
                <span className="text-xs text-gray-400">{myPelanggan.length} transaksi</span>
              </div>
              {loadingPelanggan ? (
                <div className="flex justify-center py-8"><div className="animate-spin w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full" /></div>
              ) : myPelanggan.length === 0 ? (
                <p className="text-center text-gray-400 py-8 text-sm">Belum ada transaksi</p>
              ) : (
                <div>
                  {myPelanggan
                    .filter(p => !searchKode.trim() || (p.kode_transaksi ?? '').toLowerCase().includes(searchKode.trim().toLowerCase()))
                    .map((p, i) => {
                    const st = getStatus(p.jam_selesai, p.jam_dikembalikan)
                    return (
                      <div key={p.id} className={`flex items-center gap-3 px-4 py-3.5 ${i > 0 ? 'border-t border-gray-50' : ''}`}>
                        <div className={`w-2 h-2 rounded-full flex-shrink-0 mt-0.5 ${st === 'aktif' ? 'bg-green-400' : st === 'telat' ? 'bg-red-400' : 'bg-gray-300'}`} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{p.nama}</p>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className="text-xs text-indigo-500 font-medium">{p.ps_units?.nama}</span>
                            <span className="text-gray-200 text-xs">·</span>
                            <span className="text-xs text-gray-400">{p.jumlah_jam} jam · {formatRupiah(p.total)}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          {/* Icon edit — hanya tampil jika transaksi belum selesai */}
                          {st !== 'selesai' && (
                            <button onClick={() => openEdit(p)}
                              title="Edit transaksi"
                              className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                              </svg>
                            </button>
                          )}
                          {/* Icon struk */}
                          <button onClick={() => setStruk4Riwayat(buatStrukDariPelanggan(p))}
                            title="Lihat struk"
                            className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                          </button>
                          <div className="text-right">
                            <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${st === 'aktif' ? 'bg-green-50 text-green-700' : st === 'telat' ? 'bg-red-50 text-red-600' : 'bg-gray-100 text-gray-500'}`}>
                              {st === 'aktif' ? 'Aktif' : st === 'telat' ? 'Telat' : 'Selesai'}
                            </span>
                            {st !== 'selesai' && (
                              <button onClick={() => handleSelesai(p.id)} className="block w-full text-[10px] text-indigo-600 hover:underline mt-0.5">Tandai Selesai</button>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        )}

        <p className="text-center text-gray-300 text-xs pb-4">Rental PS · {tab === 'komisi' ? 'Hanya bisa dilihat' : 'Data milik karyawan ini'}</p>
      </div>
    </div>
  )
}
