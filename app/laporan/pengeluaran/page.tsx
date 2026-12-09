'use client'

import { useState, useEffect, useCallback } from 'react'
import { supabase, type Pengeluaran } from '@/lib/supabase'
import { formatRupiah } from '@/lib/utils'

const KATEGORI = [
  { value: 'aset', label: '📦 Pembelian Aset', desc: 'Unit PS, TV, controller' },
  { value: 'servis', label: '🔧 Servis & Perawatan', desc: 'Ganti joystick, kabel, dll' },
  { value: 'perlengkapan', label: '🛒 Perlengkapan', desc: 'Stik tambahan, headset' },
  { value: 'lainnya', label: '📌 Lain-lain', desc: 'Keperluan lainnya' },
]

const kategoriLabel = (val: string) => KATEGORI.find(k => k.value === val)?.label ?? val

export default function PengeluaranPage() {
  const [list, setList] = useState<Pengeluaran[]>([])
  const [loading, setLoading] = useState(true)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editData, setEditData] = useState<Pengeluaran | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [filterKategori, setFilterKategori] = useState('semua')
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({ tanggal: '', kategori: 'aset', keterangan: '', jumlah: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})

  const fetchData = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase.from('pengeluaran').select('*').order('tanggal', { ascending: false })
    if (data) setList(data as Pengeluaran[])
    setLoading(false)
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  const today = new Date().toISOString().split('T')[0]

  const openForm = (data?: Pengeluaran) => {
    setEditData(data ?? null)
    setForm(data
      ? { tanggal: data.tanggal, kategori: data.kategori, keterangan: data.keterangan, jumlah: String(data.jumlah) }
      : { tanggal: today, kategori: 'aset', keterangan: '', jumlah: '' }
    )
    setErrors({})
    setIsFormOpen(true)
  }

  const closeForm = () => { setIsFormOpen(false); setEditData(null) }

  const validate = () => {
    const errs: Record<string, string> = {}
    if (!form.tanggal) errs.tanggal = 'Tanggal wajib diisi'
    if (!form.keterangan.trim()) errs.keterangan = 'Keterangan wajib diisi'
    const j = parseInt(form.jumlah.replace(/\D/g, ''))
    if (!j || j <= 0) errs.jumlah = 'Jumlah harus lebih dari 0'
    setErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validate()) return
    setSaving(true)
    const payload = {
      tanggal: form.tanggal,
      kategori: form.kategori,
      keterangan: form.keterangan.trim(),
      jumlah: parseInt(form.jumlah.replace(/\D/g, '') || '0'),
    }
    let error
    if (editData) {
      ;({ error } = await supabase.from('pengeluaran').update(payload).eq('id', editData.id))
    } else {
      ;({ error } = await supabase.from('pengeluaran').insert(payload))
    }
    setSaving(false)
    if (error) {
      alert(`Gagal menyimpan: ${error.message}`)
      return
    }
    closeForm()
    fetchData()
  }

  const handleDelete = async (id: string) => {
    await supabase.from('pengeluaran').delete().eq('id', id)
    setDeleteId(null)
    fetchData()
  }

  const filtered = list.filter(p => filterKategori === 'semua' || p.kategori === filterKategori)

  const totalPerKategori = KATEGORI.reduce((acc, k) => {
    acc[k.value] = list.filter(p => p.kategori === k.value).reduce((s, p) => s + p.jumlah, 0)
    return acc
  }, {} as Record<string, number>)

  const totalSemua = list.reduce((s, p) => s + p.jumlah, 0)

  const inputCls = (f: string) =>
    `w-full bg-white border ${errors[f] ? 'border-red-500' : 'border-gray-300'} rounded-xl px-4 py-2.5 text-gray-900 placeholder-gray-400 text-sm focus:outline-none focus:border-indigo-500 transition-colors`

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Pengeluaran</h1>
          <p className="text-gray-500 text-sm mt-0.5">Catat semua biaya operasional</p>
        </div>
        <button onClick={() => openForm()}
          className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-xl font-medium transition-colors text-sm">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Tambah
        </button>
      </div>

      {/* Ringkasan per kategori */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {KATEGORI.map(k => (
          <div key={k.value} className="bg-white border border-gray-100 rounded-2xl p-4">
            <p className="text-xs text-gray-400 mb-1">{k.label}</p>
            <p className="text-base font-bold text-gray-900">{formatRupiah(totalPerKategori[k.value] ?? 0)}</p>
          </div>
        ))}
      </div>

      {/* Total */}
      <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 flex items-center justify-between">
        <p className="text-indigo-700 font-medium text-sm">Total Pengeluaran</p>
        <p className="text-indigo-700 font-bold text-lg">{formatRupiah(totalSemua)}</p>
      </div>

      {/* Filter */}
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {['semua', ...KATEGORI.map(k => k.value)].map(f => (
          <button key={f} onClick={() => setFilterKategori(f)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold capitalize whitespace-nowrap transition-colors ${
              filterKategori === f ? 'bg-indigo-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-100'
            }`}>
            {f === 'semua' ? 'Semua' : KATEGORI.find(k => k.value === f)?.label ?? f}
          </button>
        ))}
      </div>

      {/* Daftar */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-400 text-sm">Belum ada pengeluaran</div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map(p => (
            <div key={p.id} className="bg-white border border-gray-100 rounded-2xl p-4 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-gray-900 truncate">{p.keterangan}</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs text-gray-400">{new Date(p.tanggal).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                  <span className="text-gray-200">·</span>
                  <span className="text-xs text-gray-400">{kategoriLabel(p.kategori)}</span>
                </div>
              </div>
              <p className="text-sm font-bold text-gray-900 shrink-0">{formatRupiah(p.jumlah)}</p>
              <div className="flex items-center gap-1 shrink-0">
                <button onClick={() => openForm(p)}
                  className="w-8 h-8 flex items-center justify-center rounded-xl bg-gray-100 hover:bg-blue-50 text-gray-500 hover:text-blue-600 transition-colors">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                </button>
                <button onClick={() => setDeleteId(p.id)}
                  className="w-8 h-8 flex items-center justify-center rounded-xl bg-[#FEECEA] hover:bg-red-100 text-[#B42318] transition-colors">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Form Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/25 backdrop-blur-[2px]" onClick={closeForm} />
          <div className="relative w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <h2 className="font-semibold text-gray-900">{editData ? 'Edit Pengeluaran' : 'Tambah Pengeluaran'}</h2>
              <button onClick={closeForm} className="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs text-gray-500 mb-1.5 font-medium">Tanggal *</label>
                <input type="date" value={form.tanggal} onChange={e => setForm({ ...form, tanggal: e.target.value })} className={inputCls('tanggal')} />
                {errors.tanggal && <p className="text-red-500 text-xs mt-1">{errors.tanggal}</p>}
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1.5 font-medium">Kategori *</label>
                <div className="grid grid-cols-2 gap-2">
                  {KATEGORI.map(k => (
                    <button key={k.value} type="button" onClick={() => setForm({ ...form, kategori: k.value })}
                      className={`py-2.5 px-3 rounded-xl border text-left text-xs font-medium transition-all ${
                        form.kategori === k.value ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-white border-gray-200 text-gray-700 hover:border-indigo-400'
                      }`}>
                      <p>{k.label}</p>
                      <p className={`text-[10px] mt-0.5 ${form.kategori === k.value ? 'text-indigo-200' : 'text-gray-400'}`}>{k.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1.5 font-medium">Keterangan *</label>
                <input type="text" value={form.keterangan} onChange={e => setForm({ ...form, keterangan: e.target.value })}
                  placeholder="Contoh: Beli PS 4 unit #1" className={inputCls('keterangan')} />
                {errors.keterangan && <p className="text-red-500 text-xs mt-1">{errors.keterangan}</p>}
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1.5 font-medium">Jumlah (Rp) *</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm">Rp</span>
                  <input type="text" inputMode="numeric"
                    value={form.jumlah ? Number(form.jumlah.replace(/\D/g, '')).toLocaleString('id-ID') : ''}
                    onChange={e => setForm({ ...form, jumlah: e.target.value.replace(/\D/g, '') })}
                    placeholder="0" className={`${inputCls('jumlah')} pl-10`} />
                </div>
                {errors.jumlah && <p className="text-red-500 text-xs mt-1">{errors.jumlah}</p>}
              </div>
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={closeForm} className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-medium text-sm">Batal</button>
                <button type="submit" disabled={saving} className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl font-medium text-sm">
                  {saving ? 'Menyimpan...' : editData ? 'Update' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Konfirmasi Hapus */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/25" onClick={() => setDeleteId(null)} />
          <div className="relative bg-white rounded-2xl p-6 w-full max-w-sm shadow-xl text-center space-y-4">
            <div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center mx-auto">
              <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <p className="text-gray-700 text-sm">Yakin ingin menghapus pengeluaran ini?</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteId(null)} className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-sm font-medium">Batal</button>
              <button onClick={() => handleDelete(deleteId)} className="flex-1 py-2.5 bg-red-600 hover:bg-red-500 text-white rounded-xl text-sm font-medium">Hapus</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
