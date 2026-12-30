# Sistem Waktu Ganti Guru — Aplikasi Penuh (Database Langsung)

**SK Pendidikan Khas Perlis**

> **Status semasa (29 Dis 2026):** Semua fail aplikasi sudah lengkap di GitHub — repo `NikAmarPs/ganti-waktu-guru`, branch `main`. Projek Vercel `ganti-waktu-guru` sudah diimport, tetapi **build masih gagal** kerana `DATABASE_URL` belum ditetapkan. Ralat tepat dalam build log: `Error: Environment variable not found: DATABASE_URL (P1012)`. Sebab itulah rekod kehadiran tidak dapat disimpan. Ikuti Langkah 1 → Langkah 3 (tambah variables) → Redeploy → Langkah 4 (isi database).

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
- [x] Kod di GitHub — **SELESAI** (repo `ganti-waktu-guru`)
- [ ] Akaun Neon — **buat di https://neon.tech** (log masuk dengan GitHub, pilih plan **Free**)
- [ ] `DATABASE_URL` ditetapkan di Vercel
- [ ] Redeploy berjaya
- [ ] Database diisi (Langkah 4)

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

## LANGKAH 2 — Kod di GitHub (SELESAI)

Semua fail aplikasi sudah berada di GitHub:

- Repo: **https://github.com/NikAmarPs/ganti-waktu-guru**
- Branch: `main`
- Kandungan: `src/`, `prisma/`, `public/`, `package.json`, `vercel.json`, `.gitignore`

> Langkah ini sudah selesai — teruskan ke Langkah 3.
>
> Nota jika anda pernah memuat naik sendiri melalui laman web GitHub: fail yang bermula dengan titik (cth. `.gitignore`) dan nama folder yang mengandungi kurungan `[ ]` (cth. `src/app/api/auth/[...nextauth]`) mudah tertinggal atau bertukar nama. Kedua-duanya telah dibaiki dalam repo ini.

---

## LANGKAH 3 — Tetapkan Variables di Vercel & Deploy (5 minit)

Projek `ganti-waktu-guru` sudah diimport ke Vercel. Anda hanya perlu menetapkan variables:

1. Buka **https://vercel.com/skpkp-s/ganti-waktu-guru/settings/environment-variables**
2. Tambah 4 variables (pilih Environment: **Production** dan **Preview**):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | (connection string Neon dari Langkah 1) |
   | `SEED_KEY` | cipta sendiri, cth: `skpk-seed-2026` |
   | `PUBLIC_MODE` | `1` |
   | `NEXTAUTH_SECRET` | teks rawak panjang, cth: `skpk-waktu-ganti-secret-abc123xyz` |

3. Buka **https://vercel.com/skpkp-s/ganti-waktu-guru/deployments**
4. Klik butak **⋯** pada deployment terakhir → **Redeploy**
5. Tunggu 2-3 minit. Build akan jana Prisma client, cipta jadual di Neon (`prisma db push`), dan build aplikasi
6. Apabila status bertukar kepada **Ready**, URL anda dipaparkan di bahagian **Domains** (cth: `https://ganti-waktu-guru.vercel.app`)

> Jika anda mula dari awal (bukan guna projek sedia ada): buka **https://vercel.com/new** → **Import** repo `ganti-waktu-guru` → tambah 4 variables di atas **sebelum** klik **Deploy**.

---

## LANGKAH 4 — Isi Database (SEKALI SAHAJA, 1 minit)

Selepas deploy siap, database masih kosong. Isi dengan data sekolah:

1. Buka browser dan pergi ke:
   ```
   https://URL-ANDA.vercel.app/api/admin/seed?key=SEED_KEY-ANDA
   ```
   Contoh: `https://ganti-waktu-guru.vercel.app/api/admin/seed?key=skpk-seed-2026`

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

### Build gagal: "Environment variable not found: DATABASE_URL" (P1012)
Ini ralat yang berlaku sekarang. `DATABASE_URL` belum ditambah langsung di Vercel. Tambah di Langkah 3, kemudian **Redeploy**.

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
Tukar `PUBLIC_MODE` kepada `0` di Vercel env vars → Redeploy. Sistem akan memerlukan log masuk (akaun perlu diisi melalui skrip tempatan — hubungi pembangun).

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
ganti-waktu-guru/
├── public/dashboard.html        ← UI penuh (integrasi API langsung)
├── src/app/page.tsx             ← Redirect ke /dashboard.html
├── src/app/api/
│   ├── dashboard-data/route.ts  ← Semua data dashboard (live dari DB)
│   ├── absences/route.ts        ← Rekod TH (GET/POST/DELETE)
│   ├── absences/[id]/route.ts   ← Padam/kemas kini rekod
│   ├── absences/[id]/assignments/ ← Tugasan guru ganti + catatan
│   ├── teachers/route.ts        ← Senarai guru
│   ├── auth/[...nextauth]/route.ts ← NextAuth (dilumpuhkan bila PUBLIC_MODE=1)
│   ├── admin/seed/route.ts      ← Isi database sekali (kunci SEED_KEY)
│   └── admin/upload-schedule/   ← Muat naik Excel (pelayan tempatan)
├── prisma/schema.prisma         ← Skema database (PostgreSQL)
├── prisma/seed-data.json        ← Data sekolah (41 guru + jadual)
└── vercel.json                  ← Build command (Prisma + Next.js)
```

---

© 2026 SK Pendidikan Khas Perlis · Sistem Waktu Ganti Guru v2.0 (Database Langsung)
