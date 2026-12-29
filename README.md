# Sistem Waktu Ganti Guru — Aplikasi Penuh (Database Langsung)

**SK Pendidikan Khas Perlis**

Versi ini membetulkan masalah "rekod kehadiran tidak disimpan" — semua rekod kini **disimpan ke database Neon Postgres** dan dikongsi oleh semua pengguna pada semua peranti.

---

## Apa yang Berbeza

| | Versi Statis (dahulu) | Versi Ini |
|---|---|---|
| Simpan rekod TH | ❌ Hilang bila refresh | ✅ Disimpan ke database |
| Tugasan guru ganti | ❌ Demo sahaja | ✅ Disimpan & dikongsi |
| Catatan | ❌ Hilang | ✅ Disimpan |
| Muat turun CSV | ✅ | ✅ (data sebenar) |
| Berapa pengguna | 1 peranti | Semua guru serentak |
| Kos | Percuma | Percuma (Neon Free + Vercel Hobby) |

---

## Senarai Semak Sebelum Mula

- [x] Akaun GitHub (anda sudah ada)
- [x] Akaun Vercel (anda sudah ada)
- [ ] Akaun Neon — **buat di https://neon.tech** (log masuk dengan GitHub, pilih plan **Free**)

---

## LANGKAH 1 — Cipta Database Neon (5 minit)

1. Buka **https://console.neon.tech** dan log masuk dengan **GitHub**
2. Klik **Create project**
   - Name: `skpk-waktu-ganti`
   - Region: pilih **Singapore (ap-southeast-1)** — paling dekat dengan Malaysia
3. Selepas project dicipta, cari kotak **Connection string**
4. **Salin** connection string lengkap. Ia berbentuk:
   ```
   postgresql://neondb_owner:xxxxxxxx@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```
5. Simpan sementara dalam Notepad — ini ialah `DATABASE_URL` anda

> Nota: Plan Free Neon memberi 0.5GB storage & 190 jam compute sebulan — jauh melebihi keperluan sekolah (anggaran penggunaan sebenar < 1%).

---

## LANGKAH 2 — Upload Kod ke GitHub (5 minit)

1. Ekstrak fail `skpk-waktu-ganti-app.zip` ini — anda dapat folder `skpk-waktu-ganti-app/`
2. Buka **https://github.com/new**
   - Repository name: `skpk-waktu-ganti-app`
   - Visibility: **Public** (wajib untuk Vercel Hobby percuma)
   - Jangan tick "Add a README"
3. Klik **Create repository**
4. Klik pautan **"uploading an existing file"**
5. Drag & drop **SEMUA kandungan folder** `skpk-waktu-ganti-app/` ke halaman GitHub
   (pastikan folder `src`, `prisma`, `public` dan fail `package.json` dll. semua masuk)
6. Commit message: `Sistem Waktu Ganti - versi database penuh`
7. Klik **Commit changes**

> Jika GitHub web tidak membenarkan upload folder, anda boleh drag folder satu-satu (`src`, `prisma`, `public`) — GitHub web akan menggabungkannya.

---

## LANGKAH 3 — Import ke Vercel & Tetapkan Variables (5 minit)

1. Buka **https://vercel.com/new**
2. Klik **Import** pada repo `skpk-waktu-ganti-app`
3. **SEBELUM klik Deploy**, buka bahagian **Environment Variables** dan tambah 4 variables:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | (connection string Neon dari Langkah 1) |
   | `SEED_KEY` | cipta sendiri, cth: `skpk-seed-2026` |
   | `PUBLIC_MODE` | `1` |
   | `NEXTAUTH_SECRET` | teks rawak panjang, cth: `skpk-waktu-ganti-secret-abc123xyz` |

4. Klik **Deploy**
5. Tunggu 2-3 minit (build akan jana Prisma client, cipta jadual di Neon, dan build aplikasi)
6. URL anda: `https://skpk-waktu-ganti-app.vercel.app`

---

## LANGKAH 4 — Isi Database (SEKALI SAHAJA, 1 minit)

Selepas deploy siap, database masih kosong. Isi dengan data sekolah:

1. Buka browser dan pergi ke:
   ```
   https://URL-ANDA.vercel.app/api/admin/seed?key=SEED_KEY-ANDA
   ```
   Contoh: `https://skpk-waktu-ganti-app.vercel.app/api/admin/seed?key=skpk-seed-2026`

2. Anda akan nampak jawapan JSON:
   ```json
   {
     "ok": true,
     "counts": { "teachers": 41, "slots": 2460, "absences": 7, "assignments": 20 },
     "message": "Database berjaya diisi: 41 guru, 2460 slot..."
   }
   ```

Ini memuatkan **41 guru, 2460 slot jadual, 7 rekod TH sedia ada, dan 20 tugasan ganti** ke dalam database Neon.

---

## LANGKAH 5 — Sahkan Sistem Berfungsi

1. Buka `https://URL-ANDA.vercel.app` (halaman utama akan redirect ke dashboard)
2. Semak:
   - ✅ Dashboard papar 41 guru, 2460 slot
   - ✅ Notifikasi toast "Sambungan pelayan berjaya" muncul
   - ✅ Panel **Pengurusan TH** → pilih tarikh → tambah guru tidak hadir → **refresh halaman** → rekod **KEKAL**
   - ✅ Tugaskan guru ganti → refresh → **KEKAL**
   - ✅ Sejarah TH menunjukkan semua rekod dari database
   - ✅ Muat Turun Data Kehadiran (CSV) memuat turun data sebenar

---

## Penyelesaian Masalah

### Build gagal di Vercel: "Error: P1001: Can't reach database server"
`DATABASE_URL` salah atau tidak ditetapkan. Semak semula Environment Variables di Vercel (Settings → Environment Variables). Pastikan connection string Neon lengkap dengan `?sslmode=require`.

### Dashboard papar "Mode demo — tiada sambungan pelayan"
Aplikasi gagal capaian `/api/dashboard-data`. Semak:
1. Adakah langkah seed (Langkah 4) telah dibuat?
2. Buka terus `https://URL-ANDA.vercel.app/api/dashboard-data` — jika error 500, semak `DATABASE_URL`
3. Selepas membetulkan env vars di Vercel, **Redeploy** (Deployments → ⋯ → Redeploy)

### "Gagal simpan: ..." bila tambah rekod
Buka `/api/dashboard-data` terus untuk lihat ralat sebenar. Biasanya database belum diisi (buat Langkah 4) atau jadual belum wujud (pastikan build command dalam `vercel.json` tidak diubah).

### Nak kemas kini data guru/jadual (muat naik Excel baharu)
Panel gear (Settings) → muat naik Excel. **Nota:** pengekstrakan Excel memerlukan enjin Python yang tersedia pada pelayan tempatan sahaja. Pada Vercel, panel akan memaklumkan jika ciri ini tidak disokong — data kehadiran tidak terjejas. Untuk kemas kini jadual penuh, hubungi pentadbir sistem (versi tempatan).

### Lupa SEED_KEY
Tetapkan semula di Vercel → Settings → Environment Variables → `SEED_KEY` → Redeploy.

### Nak aktifkan log masuk (keselamatan tambahan)
Tukar `PUBLIC_MODE` kepada `0` di Vercel env vars → Redeploy. Sistem akan memerlukan log masuh (akaun perlu diisi melalui skrip tempatan — hubungi pembangun).

---

## Had Plan Percuma (Selamat untuk Sekolah)

| Perkhidmatan | Had Percuma | Penggunaan Anggaran Sekolah |
|---|---|---|
| Vercel Hobby | 100GB bandwidth/bulan | < 1GB/bulan (41 guru) |
| Neon Free | 0.5GB storage, 190 jam compute/bulan | < 50MB, < 5 jam/bulan |

Kedua-duanya **kekal percuma selama-lamanya** pada tahap penggunaan ini.

---

## Struktur Teknikal (Rujukan)

```
skpk-waktu-ganti-app/
├── public/dashboard.html        ← UI penuh (integrasi API langsung)
├── src/app/page.tsx             ← Redirect ke /dashboard.html
├── src/app/api/
│   ├── dashboard-data/route.ts  ← Semua data dashboard (live dari DB)
│   ├── absences/route.ts        ← Rekod TH (GET/POST/DELETE)
│   ├── absences/[id]/route.ts   ← Padam/kemas kini rekod
│   ├── absences/[id]/assignments/ ← Tugasan guru ganti + catatan
│   ├── teachers/route.ts        ← Senarai guru
│   ├── admin/seed/route.ts      ← Isi database sekali (kunci SEED_KEY)
│   └── admin/upload-schedule/   ← Muat naik Excel (pelayan tempatan)
├── prisma/schema.prisma         ← Skema database (PostgreSQL)
├── prisma/seed-data.json        ← Data sekolah (41 guru + jadual)
└── vercel.json                  ← Build command (Prisma + Next.js)
```

---

© 2026 SK Pendidikan Khas Perlis · Sistem Waktu Ganti Guru v2.0 (Database Langsung)
