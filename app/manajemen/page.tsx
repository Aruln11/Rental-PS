'use client'

import { useState, useEffect, useCallback } from 'react'
import { supabase, type PsUnit } from '@/lib/supabase'
import { formatRupiah } from '@/lib/utils'
import Modal from '@/components/Modal'
import ToastContainer from '@/components/ToastContainer'
import { useToast } from '@/hooks/useToast'
import { useRealtime } from '@/hooks/useRealtime'

export default function ManajemenPage() {
  const [psUnits, setPsUnits] = useState<(PsUnit & { sedang_dipakai?: number })[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<string | null>(null)
  const [editHarga, setEditHarga] = useState<Record<string, string>>({})
  const [editUnit, setEditUnit] = useState<Record<string, string>>({})
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState({ nama: '', harga_per_jam: '', jumlah_unit: '1' })
  const [formError, setFormError] = useState<Record<string, string>>({})
  const [formSaving, setFormSaving] = useState(false)
  const { toasts, addToast, removeToast } = useToast()

  const fetchPsUnits = useCallback(async () => {
    setLoading(true)
    const [{ data: psData }, { data: transaksiAktif }] = await Promise.all([
      supabase.from('ps_units').select('*').order('nama'),
      supabase.from('pelanggan').select('ps_id').eq('status', 'aktif'),
    ])
    if (psData) {
      const pemakaian: Record<string, number> = {}
      ;(transaksiAktif ?? []).forEach((t: { ps_id: string }) => {
        pemakaian[t.ps_id] = (pemakaian[t.ps_id] ?? 0) + 1
      })
      const enriched = (psData as PsUnit[]).map(ps => ({ ...ps, sedang_dipakai: pemakaian[ps.id] ?? 0 }))
      setPsUnits(enriched as PsUnit[])
      const harga: Record<string, string> = {}
      const unit: Record<string, string> = {}
      enriched.forEach(ps => { harga[ps.id] = String(ps.harga_per_jam); unit[ps.id] = String(ps.jumlah_unit ?? 1) })
      setEditHarga(harga); setEditUnit(unit)
    }
    setLoading(false)
  }, [])

  useEffect(() => { fetchPsUnits() }, [fetchPsUnits])

  // Realtime: refresh otomatis saat PS diubah/ditambah/dihapus atau transaksi berubah
  useRealtime(['ps_units', 'pelanggan'], () => { fetchPsUnits() })

  const handleSave = async (ps: PsUnit) => {
    const newHarga = parseInt(editHarga[ps.id])
    const newUnit = parseInt(editUnit[ps.id])
    if (isNaN(newHarga) || newHarga < 0) { addToast('Harga tidak valid', 'error'); return }
    if (isNaN(newUnit) || newUnit < 1) { addToast('Jumlah unit minimal 1', 'error'); return }
    setSaving(ps.id)
    const { error } = await supabase.from('ps_units').update({ harga_per_jam: newHarga, jumlah_unit: newUnit }).eq('id', ps.id)
    if (error) { addToast(`Gagal update ${ps.nama}`, 'error') }
    else { addToast(`${ps.nama} berhasil diupdate ✅`, 'success'); setExpandedId(null); fetchPsUnits() }
    setSaving(null)
  }

  const handleTambah = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!form.nama.trim()) errs.nama = 'Nama wajib diisi'
    if (!form.harga_per_jam || parseInt(form.harga_per_jam) < 0) errs.harga_per_jam = 'Harga tidak valid'
    if (!form.jumlah_unit || parseInt(form.jumlah_unit) < 1) errs.jumlah_unit = 'Minimal 1 unit'
    setFormError(errs)
    if (Object.keys(errs).length > 0) return
    setFormSaving(true)
    const { error } = await supabase.from('ps_units').insert({
      nama: form.nama.trim(),
      harga_per_jam: parseInt(form.harga_per_jam),
      jumlah_unit: parseInt(form.jumlah_unit),
    })
    if (error) { addToast('Gagal menambah PS: ' + (error.message ?? ''), 'error') }
    else { addToast(`${form.nama} berhasil ditambahkan ✅`, 'success'); setIsFormOpen(false); setForm({ nama: '', harga_per_jam: '', jumlah_unit: '1' }); fetchPsUnits() }
    setFormSaving(false)
  }

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('ps_units').delete().eq('id', id)
    if (error) { addToast('Gagal menghapus PS', 'error') }
    else { addToast('PS berhasil dihapus', 'success'); setDeleteId(null); fetchPsUnits() }
  }

  const psAccentColors = [
    'bg-indigo-500', 'bg-blue-500', 'bg-violet-500',
    'bg-sky-500', 'bg-teal-500', 'bg-cyan-500',
  ]

  const inputClass = (field: string) =>
    `w-full bg-white border ${formError[field] ? 'border-red-400' : 'border-gray-200'} rounded-xl px-4 py-2.5 text-gray-900 placeholder-gray-400 focus:outline-none focus:border-indigo-500 transition-colors text-sm`

  return (
    <div className="space-y-5">
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Manajemen</h1>
          <p className="text-gray-500 text-sm mt-0.5">Kelola unit PS dan harga sewa per jam</p>
        </div>
        <button onClick={() => setIsFormOpen(true)}
          className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-xl font-medium transition-colors shrink-0 text-sm">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Tambah PS
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full" />
        </div>
      ) : psUnits.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <p className="text-sm">Belum ada PS</p>
        </div>
      ) : (
        <>
          {/* Mobile — compact card list */}
          <div className="md:hidden space-y-2.5">
            {psUnits.map((ps, i) => {
              const total = ps.jumlah_unit ?? 1
              const dipakai = ps.sedang_dipakai ?? 0
              const tersedia = Math.max(0, total - dipakai)
              const isExpanded = expandedId === ps.id
              const accent = psAccentColors[i % psAccentColors.length]

              return (
                <div key={ps.id} className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                  {/* Top row */}
                  <div className="flex items-center gap-3 px-4 py-3.5">
                    {/* Accent dot */}
                    <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${accent}`} />

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900 text-sm">{ps.nama}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-gray-500">{formatRupiah(ps.harga_per_jam)}/jam</span>
                        <span className="text-gray-200 text-xs">·</span>
                        <span className="text-xs text-gray-400">{total} unit</span>
                      </div>
                    </div>

                    {/* Status pill */}
                    <span className={`text-xs font-medium px-2.5 py-1 rounded-full shrink-0 ${
                      tersedia === 0
                        ? 'bg-red-50 text-red-600 border border-red-100'
                        : 'bg-green-50 text-green-700 border border-green-100'
                    }`}>
                      {tersedia === 0 ? 'Penuh' : `${tersedia} tersedia`}
                    </span>
                  </div>

                  {/* Edit panel — collapsible */}
                  {isExpanded && (
                    <div className="px-4 pb-4 space-y-3 border-t border-gray-50">
                      <div className="pt-3 grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-gray-400 mb-1.5">Harga/Jam (Rp)</label>
                          <input type="number" min="0" step="1000"
                            value={editHarga[ps.id] ?? ''}
                            onChange={(e) => setEditHarga({ ...editHarga, [ps.id]: e.target.value })}
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-gray-900 text-sm focus:outline-none focus:border-indigo-500 transition-colors"
                            placeholder="15000" />
                        </div>
                        <div>
                          <label className="block text-xs text-gray-400 mb-1.5">Jumlah Unit</label>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => setEditUnit({ ...editUnit, [ps.id]: String(Math.max(1, parseInt(editUnit[ps.id] || '1') - 1)) })}
                              className="w-8 h-9 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg flex items-center justify-center text-sm font-bold transition-colors flex-shrink-0">−</button>
                            <input type="number" min="1"
                              value={editUnit[ps.id] ?? '1'}
                              onChange={(e) => setEditUnit({ ...editUnit, [ps.id]: e.target.value })}
                              className="flex-1 w-0 bg-white border border-gray-200 rounded-xl px-2 py-2 text-gray-900 text-sm text-center focus:outline-none focus:border-indigo-500 transition-colors" />
                            <button
                              onClick={() => setEditUnit({ ...editUnit, [ps.id]: String(parseInt(editUnit[ps.id] || '1') + 1) })}
                              className="w-8 h-9 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg flex items-center justify-center text-sm font-bold transition-colors flex-shrink-0">+</button>
                          </div>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <button onClick={() => setExpandedId(null)}
                          className="flex-1 py-2 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl text-xs font-medium transition-colors">
                          Batal
                        </button>
                        <button onClick={() => handleSave(ps)} disabled={saving === ps.id}
                          className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-medium transition-colors flex items-center justify-center gap-1.5">
                          {saving === ps.id
                            ? <div className="animate-spin w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full" />
                            : <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
                          }
                          Simpan
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Action bar */}
                  <div className="grid grid-cols-3 border-t border-gray-100">
                    <button onClick={() => setExpandedId(isExpanded ? null : ps.id)}
                      className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors ${isExpanded ? 'text-indigo-600 bg-indigo-50' : 'text-indigo-600 hover:bg-indigo-50'}`}>
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                      {isExpanded ? 'Tutup' : 'Edit'}
                    </button>
                    <div className="flex items-center justify-center py-2.5 border-x border-gray-100">
                      <div className="text-center">
                        <p className="text-[10px] text-gray-400">Dipakai</p>
                        <p className="text-xs font-semibold text-gray-700">{dipakai}/{total}</p>
                      </div>
                    </div>
                    <button onClick={() => setDeleteId(ps.id)}
                      className="flex items-center justify-center gap-1.5 py-2.5 text-red-500 hover:bg-red-50 text-xs font-medium transition-colors">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                      Hapus
                    </button>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop — full card grid */}
          <div className="hidden md:grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {psUnits.map((ps, i) => {
              const total = ps.jumlah_unit ?? 1
              const dipakai = ps.sedang_dipakai ?? 0
              const tersedia = Math.max(0, total - dipakai)
              const pct = total > 0 ? (dipakai / total) * 100 : 0
              const gradients = [
                'from-indigo-600 to-indigo-800', 'from-blue-600 to-blue-800',
                'from-violet-600 to-violet-800', 'from-sky-600 to-sky-800',
                'from-teal-600 to-teal-800', 'from-cyan-600 to-cyan-800',
              ]
              return (
                <div key={ps.id} className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
                  <div className={`bg-gradient-to-r ${gradients[i % gradients.length]} p-5`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-white font-bold text-lg">{ps.nama}</h3>
                        <p className="text-white/70 text-xs mt-0.5">{tersedia}/{total} unit tersedia</p>
                      </div>
                      <button onClick={() => setDeleteId(ps.id)} className="p-1.5 bg-white/10 hover:bg-white/25 rounded-lg transition-colors">
                        <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </div>
                  <div className="p-5 space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-gray-400 text-xs mb-1">Harga/Jam</p>
                        <p className="text-gray-900 font-bold">{formatRupiah(ps.harga_per_jam)}</p>
                      </div>
                      <div>
                        <p className="text-gray-400 text-xs mb-1">Total Unit</p>
                        <p className="text-gray-900 font-bold">{total} unit</p>
                      </div>
                    </div>
                    <div className="bg-gray-50 rounded-xl p-3 space-y-2 border border-gray-100">
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-500">Ketersediaan</span>
                        <span className={tersedia === 0 ? 'text-red-500 font-medium' : 'text-green-600 font-medium'}>
                          {tersedia === 0 ? 'Penuh' : `${tersedia} tersedia`}
                        </span>
                      </div>
                      <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                        <div className={`h-1.5 rounded-full transition-all ${pct >= 100 ? 'bg-red-500' : pct >= 60 ? 'bg-amber-500' : 'bg-green-500'}`}
                          style={{ width: `${Math.max(pct, dipakai > 0 ? 8 : 0)}%` }} />
                      </div>
                      <div className="flex justify-between text-[10px] text-gray-400">
                        <span>{dipakai} dipakai</span><span>{total} total</span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-400 mb-1.5">Update Harga (Rp)</label>
                      <input type="number" min="0" step="1000"
                        value={editHarga[ps.id] ?? ''}
                        onChange={(e) => setEditHarga({ ...editHarga, [ps.id]: e.target.value })}
                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-gray-900 text-sm focus:outline-none focus:border-indigo-500 transition-colors"
                        placeholder="Contoh: 15000" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-400 mb-1.5">Jumlah Unit</label>
                      <div className="flex items-center gap-2">
                        <button onClick={() => setEditUnit({ ...editUnit, [ps.id]: String(Math.max(1, parseInt(editUnit[ps.id] || '1') - 1)) })}
                          className="w-8 h-8 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg flex items-center justify-center transition-colors font-bold">−</button>
                        <input type="number" min="1" value={editUnit[ps.id] ?? '1'}
                          onChange={(e) => setEditUnit({ ...editUnit, [ps.id]: e.target.value })}
                          className="flex-1 bg-white border border-gray-200 rounded-xl px-3 py-2 text-gray-900 text-sm text-center focus:outline-none focus:border-indigo-500 transition-colors" />
                        <button onClick={() => setEditUnit({ ...editUnit, [ps.id]: String(parseInt(editUnit[ps.id] || '1') + 1) })}
                          className="w-8 h-8 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg flex items-center justify-center transition-colors font-bold">+</button>
                      </div>
                    </div>
                    <button onClick={() => handleSave(ps)} disabled={saving === ps.id}
                      className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2">
                      {saving === ps.id
                        ? <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                        : <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                      }
                      Simpan Perubahan
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      {/* Tambah PS Modal */}
      <Modal isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} title="Tambah PS Baru" size="sm">
        <form onSubmit={handleTambah} className="space-y-4">
          <div>
            <label className="block text-xs text-gray-500 mb-1.5 font-medium">Nama PS *</label>
            <input type="text" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} placeholder="Contoh: PS 5" className={inputClass('nama')} />
            {formError.nama && <p className="text-red-500 text-xs mt-1">{formError.nama}</p>}
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1.5 font-medium">Harga per Jam (Rp) *</label>
            <input type="number" min="0" step="1000" value={form.harga_per_jam} onChange={(e) => setForm({ ...form, harga_per_jam: e.target.value })} placeholder="Contoh: 15000" className={inputClass('harga_per_jam')} />
            {formError.harga_per_jam && <p className="text-red-500 text-xs mt-1">{formError.harga_per_jam}</p>}
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1.5 font-medium">Jumlah Unit *</label>
            <input type="number" min="1" value={form.jumlah_unit} onChange={(e) => setForm({ ...form, jumlah_unit: e.target.value })} placeholder="Contoh: 2" className={inputClass('jumlah_unit')} />
            {formError.jumlah_unit && <p className="text-red-500 text-xs mt-1">{formError.jumlah_unit}</p>}
          </div>
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={() => setIsFormOpen(false)} className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl transition-colors font-medium text-sm">Batal</button>
            <button type="submit" disabled={formSaving} className="flex-1 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl transition-colors font-medium text-sm">
              {formSaving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm */}
      <Modal isOpen={!!deleteId} onClose={() => setDeleteId(null)} title="Hapus PS" size="sm">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center mx-auto">
            <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <p className="text-gray-700 text-sm">Yakin ingin menghapus PS ini?</p>
          <div className="flex gap-2">
            <button onClick={() => setDeleteId(null)} className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl transition-colors font-medium text-sm">Batal</button>
            <button onClick={() => deleteId && handleDelete(deleteId)} className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white rounded-xl transition-colors font-medium text-sm">Hapus</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
