-- Jalankan SQL ini di Supabase SQL Editor

-- Tabel karyawan
CREATE TABLE IF NOT EXISTS karyawan (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  no_telepon TEXT NOT NULL,
  komisi_persen NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabel ps_units (PS 1-5)
CREATE TABLE IF NOT EXISTS ps_units (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nama TEXT NOT NULL UNIQUE,
  harga_per_jam INTEGER NOT NULL DEFAULT 0,
  jumlah_unit INTEGER NOT NULL DEFAULT 1
);

-- MIGRATION: kolom jumlah_unit belum ada di tabel yang sudah berjalan.
-- Ini penyebab gagal tambah/edit PS di halaman Manajemen. Jalankan:
-- ALTER TABLE ps_units ADD COLUMN IF NOT EXISTS jumlah_unit INTEGER NOT NULL DEFAULT 1;

-- MIGRATION: aktifkan realtime (untuk fitur refresh otomatis tanpa reload)
-- ALTER PUBLICATION supabase_realtime ADD TABLE pelanggan;
-- ALTER PUBLICATION supabase_realtime ADD TABLE ps_units;
-- ALTER PUBLICATION supabase_realtime ADD TABLE karyawan;

-- Insert default PS 1-5
INSERT INTO ps_units (nama, harga_per_jam) VALUES
  ('PS 1', 15000),
  ('PS 2', 15000),
  ('PS 3', 15000),
  ('PS 4', 15000),
  ('PS 5', 15000)
ON CONFLICT (nama) DO NOTHING;

-- Tabel pelanggan (transaksi rental)
CREATE TABLE IF NOT EXISTS pelanggan (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nama TEXT NOT NULL,
  no_telepon TEXT NOT NULL,
  identitas_url TEXT[],
  ps_id UUID NOT NULL REFERENCES ps_units(id),
  jumlah_jam INTEGER NOT NULL,
  jam_mulai TIMESTAMPTZ NOT NULL,
  jam_selesai TIMESTAMPTZ NOT NULL,
  jam_dikembalikan TIMESTAMPTZ,
  total INTEGER NOT NULL,
  metode_bayar TEXT NOT NULL CHECK (metode_bayar IN ('qris', 'cash')),
  karyawan_id TEXT NOT NULL REFERENCES karyawan(id),
  status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'telat', 'selesai')),
  komisi_persen_snapshot NUMERIC(5,2),
  komisi_dibayar BOOLEAN NOT NULL DEFAULT FALSE,
  komisi_dibayar_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Jika tabel sudah ada sebelumnya, jalankan migration ini:
-- ALTER TABLE pelanggan ALTER COLUMN identitas_url TYPE TEXT[] USING CASE WHEN identitas_url IS NULL THEN NULL ELSE ARRAY[identitas_url] END;

-- MIGRATION: snapshot komisi per transaksi (agar riwayat tidak ikut berubah saat rate komisi diubah)
-- ALTER TABLE pelanggan ADD COLUMN IF NOT EXISTS komisi_persen_snapshot NUMERIC(5,2);
-- ALTER TABLE pelanggan ADD COLUMN IF NOT EXISTS komisi_dibayar BOOLEAN NOT NULL DEFAULT FALSE;
-- ALTER TABLE pelanggan ADD COLUMN IF NOT EXISTS komisi_dibayar_at TIMESTAMPTZ;
--
-- Backfill: isi snapshot transaksi lama dengan komisi rate SAAT INI.
-- PENTING: jalankan backfill ini SEBELUM mengubah rate komisi karyawan,
-- supaya transaksi lama terkunci di rate yang berlaku saat transaksi terjadi.
-- UPDATE pelanggan SET komisi_persen_snapshot = k.komisi_persen
-- FROM karyawan k
-- WHERE pelanggan.karyawan_id = k.id AND pelanggan.komisi_persen_snapshot IS NULL;

-- Storage bucket untuk identitas
INSERT INTO storage.buckets (id, name, public) VALUES ('identitas', 'identitas', true)
ON CONFLICT (id) DO NOTHING;

-- Policy storage: allow public read
CREATE POLICY "Public read identitas" ON storage.objects
  FOR SELECT USING (bucket_id = 'identitas');

CREATE POLICY "Authenticated upload identitas" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'identitas');

CREATE POLICY "Authenticated delete identitas" ON storage.objects
  FOR DELETE USING (bucket_id = 'identitas');

-- Enable RLS (opsional, bisa dimatikan untuk dev)
-- ALTER TABLE karyawan ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE ps_units ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE pelanggan ENABLE ROW LEVEL SECURITY;
