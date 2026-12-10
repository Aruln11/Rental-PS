'use client'

import { useEffect, useState } from 'react'

interface ToastProps {
  message: string
  type: 'success' | 'error' | 'info'
  onClose: () => void
}

export default function Toast({ message, type, onClose }: ToastProps) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    // Trigger enter animation
    const enter = requestAnimationFrame(() => setVisible(true))
    // Auto dismiss
    const timer = setTimeout(() => {
      setVisible(false)
      setTimeout(onClose, 300)
    }, 3500)
    return () => {
      cancelAnimationFrame(enter)
      clearTimeout(timer)
    }
  }, [onClose])

  const config = {
    success: {
      bar: 'bg-emerald-500',
      icon: (
        <svg className="w-4 h-4 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
        </svg>
      ),
    },
    error: {
      bar: 'bg-red-500',
      icon: (
        <svg className="w-4 h-4 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
        </svg>
      ),
    },
    info: {
      bar: 'bg-blue-500',
      icon: (
        <svg className="w-4 h-4 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
  }

  const c = config[type]

  return (
    <div
      className={`relative flex items-center gap-3 bg-white rounded-2xl shadow-lg shadow-black/8 border border-gray-100 px-4 py-3 min-w-[260px] max-w-sm overflow-hidden transition-all duration-300 ease-out ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2'
      }`}
    >
      {/* Accent bar kiri */}
      <span className={`absolute left-0 top-0 bottom-0 w-1 ${c.bar} rounded-l-2xl`} />

      {/* Icon dalam lingkaran abu */}
      <span className="ml-1 w-7 h-7 flex items-center justify-center bg-gray-50 rounded-xl flex-shrink-0">
        {c.icon}
      </span>

      {/* Pesan */}
      <p className="text-[13px] font-medium text-gray-800 flex-1 leading-snug">{message}</p>

      {/* Tombol tutup */}
      <button
        onClick={() => { setVisible(false); setTimeout(onClose, 300) }}
        className="w-6 h-6 flex items-center justify-center text-gray-300 hover:text-gray-500 transition-colors flex-shrink-0"
      >
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  )
}
