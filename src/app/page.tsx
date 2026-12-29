import { redirect } from 'next/navigation'

/**
 * Halaman utama — alihkan ke dashboard (UI baharu).
 * Dashboard penuh (HTML + integrasi API) berada di /dashboard.html
 * dan dilayan sebagai fail statik dari folder public/.
 *
 * Semua operasi (rekod kehadiran, tugasan ganti, catatan, sejarah)
 * disimpan ke database melalui API routes (/api/absences, dll).
 */
export default function Home() {
  redirect('/dashboard.html')
}
