'use client'

import { useState } from 'react'
import html2canvas from 'html2canvas'
import { formatRupiah, formatDateTime } from '@/lib/utils'
import type { StrukData } from './FormPelanggan'

interface Props {
  struk: StrukData
  onClose: () => void
}

export default function Struk({ struk, onClose }: Props) {
  const [loading, setLoading] = useState<'unduh' | 'share' | null>(null)

  const handlePrint = () => window.print()

  // Format nomor HP ke format internasional (08xxx → 628xxx)
  const formatNoWA = (no: string) => {
    const cleaned = no.replace(/\D/g, '')
    if (cleaned.startsWith('0')) return '62' + cleaned.slice(1)
    if (cleaned.startsWith('62')) return cleaned
    return '62' + cleaned
  }

  // Buat elemen struk dengan inline style penuh (tanpa Tailwind) lalu capture
  const handleUnduh = async () => {
    setLoading('unduh')
    try {
      // Buat div struk dengan inline style murni, bebas dari Tailwind
      const el = document.createElement('div')
      el.style.cssText = `
        position: fixed; left: -9999px; top: 0;
        background: #ffffff; color: #111827;
        font-family: 'Courier New', monospace; font-size: 13px;
        width: 300px; padding: 20px; box-sizing: border-box;
      `

      const row = (label: string, value: string, bold = false, color = '#111827') =>
        `<div style="display:flex;justify-content:space-between;margin-bottom:4px;">
          <span style="color:#6b7280">${label}</span>
          <span style="font-weight:${bold ? '700' : '400'};color:${color}">${value}</span>
        </div>`

      const divider = `<div style="border-top:1px dashed #9ca3af;margin:10px 0;"></div>`

      el.innerHTML = `
        <div style="text-align:center;padding-bottom:10px;border-bottom:1px dashed #9ca3af;margin-bottom:10px;position:relative;">
          <div style="position:absolute;left:0;top:0;font-weight:700;font-size:13px;color:#4f46e5;">${struk.kode_transaksi}</div>
          <div style="font-weight:700;font-size:15px;">🎮 RENTAL PS</div>
          <div style="color:#6b7280;font-size:11px;">Struk Pembayaran</div>
          <div style="color:#9ca3af;font-size:11px;margin-top:2px;">${formatDateTime(struk.created_at)}</div>
        </div>

        ${row('Pelanggan', struk.nama, true)}
        ${row('No. HP', struk.no_telepon)}
        ${row('Karyawan', struk.karyawan_nama)}
        ${divider}
        ${row('PS', struk.ps_nama, true)}
        ${row('Durasi', struk.jumlah_jam + ' jam')}
        ${row('Mulai', formatDateTime(struk.jam_mulai))}
        ${row('Selesai', formatDateTime(struk.jam_selesai))}
        ${row('Bayar via', struk.metode_bayar.toUpperCase(), true)}
        ${divider}
        ${row('TOTAL', formatRupiah(struk.total), true)}
        ${struk.metode_bayar === 'cash' ? `
          ${row('Cash', formatRupiah(struk.uang_dibayar))}
          ${row('Kembalian', formatRupiah(struk.kembalian), true, '#15803d')}
        ` : ''}

        <div style="text-align:center;margin-top:12px;padding-top:10px;border-top:1px dashed #9ca3af;">
          <div style="color:#9ca3af;font-size:11px;">Terima kasih sudah bermain!</div>
          <div style="color:#d1d5db;font-size:10px;">Simpan struk ini sebagai bukti</div>
        </div>
      `

      document.body.appendChild(el)

      const canvas = await html2canvas(el, {
        backgroundColor: '#ffffff',
        scale: 2,
        useCORS: true,
        logging: false,
      })

      document.body.removeChild(el)

      const link = document.createElement('a')
      link.download = `struk-${struk.nama}-${Date.now()}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
    } catch (err) {
      console.error('Gagal unduh struk:', err)
      alert('Gagal mengunduh struk, coba lagi.')
    } finally {
      setLoading(null)
    }
  }

  // Share ke WhatsApp langsung ke nomor pelanggan
  const handleShare = async () => {
    setLoading('share')
    try {
      const pesan = [
        `🎮 *STRUK RENTAL PS*`,
        `🎫 *KODE: ${struk.kode_transaksi}*`,
        `📅 ${formatDateTime(struk.created_at)}`,
        ``,
        `👤 *Pelanggan:* ${struk.nama}`,
        `📞 *No. HP:* ${struk.no_telepon}`,
        `👨‍💼 *Karyawan:* ${struk.karyawan_nama}`,
        ``,
        `🕹️ *PS:* ${struk.ps_nama}`,
        `⏱️ *Durasi:* ${struk.jumlah_jam} jam`,
        `🕐 *Mulai:* ${formatDateTime(struk.jam_mulai)}`,
        `🕐 *Selesai:* ${formatDateTime(struk.jam_selesai)}`,
        `💳 *Bayar via:* ${struk.metode_bayar.toUpperCase()}`,
        ``,
        `💰 *TOTAL: ${formatRupiah(struk.total)}*`,
        ...(struk.metode_bayar === 'cash' ? [
          `💵 Cash: ${formatRupiah(struk.uang_dibayar)}`,
          `💚 Kembalian: ${formatRupiah(struk.kembalian)}`,
        ] : []),
        ``,
        `_Terima kasih sudah bermain! 🎮_`,
      ].join('\n')

      const noWA = formatNoWA(struk.no_telepon)
      const url = `https://wa.me/${noWA}?text=${encodeURIComponent(pesan)}`
      window.open(url, '_blank')
    } finally {
      setLoading(null)
    }
  }

  return (
    <div className="space-y-4">
      {/* Struk + ikon unduh & share di pojok */}
      <div className="relative max-w-xs mx-auto">

        {/* Ikon unduh & share menempel di luar pojok kanan atas struk */}
        <div className="absolute -top-3 -right-3 flex gap-1 z-10">
          {/* Tombol Unduh */}
          <button
            onClick={handleUnduh}
            disabled={loading !== null}
            title="Unduh struk"
            className="w-8 h-8 flex items-center justify-center bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-full shadow-lg transition-colors"
          >
            {loading === 'unduh' ? (
              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
            )}
          </button>

          {/* Tombol Share */}
          <button
            onClick={handleShare}
            disabled={loading !== null}
            title="Kirim ke WhatsApp pelanggan"
            className="w-8 h-8 flex items-center justify-center bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white rounded-full shadow-lg transition-colors"
          >
            {loading === 'share' ? (
              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
              </svg>
            )}
          </button>
        </div>

        {/* Struk */}
        <div id="struk-print" className="bg-white text-gray-900 rounded-xl p-5 font-mono text-sm">
          {/* Header */}
          <div className="text-center border-b border-dashed border-gray-400 pb-3 mb-3 relative">
            <p className="absolute left-0 top-0 font-bold text-indigo-600 text-sm">{struk.kode_transaksi}</p>
            <p className="font-bold text-base">🎮 RENTAL PS</p>
            <p className="text-xs text-gray-500">Struk Pembayaran</p>
            <p className="text-xs text-gray-400 mt-0.5">{formatDateTime(struk.created_at)}</p>
          </div>

          {/* Detail pelanggan */}
          <div className="space-y-1 text-xs border-b border-dashed border-gray-400 pb-3 mb-3">
            <div className="flex justify-between">
              <span className="text-gray-500">Pelanggan</span>
              <span className="font-medium">{struk.nama}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">No. HP</span>
              <span>{struk.no_telepon}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Karyawan</span>
              <span>{struk.karyawan_nama}</span>
            </div>
          </div>

          {/* Detail transaksi */}
          <div className="space-y-1 text-xs border-b border-dashed border-gray-400 pb-3 mb-3">
            <div className="flex justify-between">
              <span className="text-gray-500">PS</span>
              <span className="font-medium">{struk.ps_nama}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Durasi</span>
              <span>{struk.jumlah_jam} jam</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Mulai</span>
              <span>{formatDateTime(struk.jam_mulai)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Selesai</span>
              <span>{formatDateTime(struk.jam_selesai)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Bayar via</span>
              <span className="font-medium uppercase">{struk.metode_bayar}</span>
            </div>
          </div>

          {/* Total & kembalian */}
          <div className="space-y-1 text-xs">
            <div className="flex justify-between font-bold text-sm">
              <span>TOTAL</span>
              <span>{formatRupiah(struk.total)}</span>
            </div>
            {struk.metode_bayar === 'cash' && (
              <>
                <div className="flex justify-between">
                  <span className="text-gray-500">Cash</span>
                  <span>{formatRupiah(struk.uang_dibayar)}</span>
                </div>
                <div className="flex justify-between font-bold text-green-700">
                  <span>Kembalian</span>
                  <span>{formatRupiah(struk.kembalian)}</span>
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="text-center mt-4 pt-3 border-t border-dashed border-gray-400">
            <p className="text-xs text-gray-400">Terima kasih sudah bermain!</p>
            <p className="text-xs text-gray-500">Simpan struk ini sebagai bukti</p>
          </div>
        </div>
      </div>

      {/* Tombol aksi bawah */}
      <div className="flex gap-3">
        <button onClick={onClose}
          className="flex-1 px-4 py-2.5 bg-gray-200 hover:bg-gray-200 text-gray-900 rounded-xl transition-colors font-medium text-sm">
          Tutup
        </button>
        <button onClick={handlePrint}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-colors font-medium text-sm">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
          </svg>
          Print
        </button>
      </div>

      {/* Print style */}
      <style>{`
        @media print {
          body > * { display: none !important; }
          #struk-print { display: block !important; position: fixed; top: 0; left: 0; width: 100%; }
        }
      `}</style>
    </div>
  )
}


