# Panduan Integrasi Admin Panel AntiScamID

Dokumen ini merangkum implementasi **Admin Panel AntiScamID** agar mudah digabungkan (*merge* / Pull Request) ke repository tim RPL (`ahmaddzidnii/capstone_informatika_anti_scam_id_web`) tanpa perubahan konfigurasi environment maupun migrasi database.

---

## 1. Kesesuaian Environment & Database (Plug & Play)

- **100% sesuai `.env.example` asli RPL**: tidak ada penambahan variabel environment baru (`src/env.ts` dan `.env.example` tidak diubah).
- **Nol perubahan pada `prisma/schema.prisma`**: tidak perlu menjalankan `prisma migrate` atau `prisma db push` baru di database lokal, staging, maupun production tim RPL.
- Seluruh prosedur tRPC lama (`admin.listReports`, `admin.reviewReport`, `admin.exportCleanDataset`, `admin.getDashboardStats`) tetap kompatibel dengan kontrak sebelumnya.
- Penambahan guard `resolveEvidenceUrl` pada `adminRouter` dan `reportRouter` mencegah halaman laporan error apabila konfigurasi S3 opsional belum diisi di environment tertentu.

---

## 2. Daftar Fitur & Halaman Admin Panel

Seluruh halaman berada di bawah route group `src/app/(administrator)/`:

1. **Proteksi Akses & Layout (`src/app/(administrator)/layout.tsx`)**
   - Guest (belum login) otomatis diarahkan ke `/login?cb=...`.
   - Pengguna yang sudah login tetapi bukan `admin` menampilkan halaman **403 — Akses Ditolak** (`src/features/admin/components/admin-forbidden.tsx`).
   - Admin yang terautentikasi masuk ke `AdminShell` (`src/features/admin/components/admin-shell.tsx`) dengan profil asli dari sesi Better Auth, pencarian cepat laporan, dan `AdminSidebar` (`src/components/admin-sidebar.tsx`) dengan tombol Keluar (`authClient.signOut()`).

2. **Dashboard Monitoring (`/dashboard`)**
   - Terhubung ke `trpc.admin.getDashboardStats` dan menampilkan 4 kelompok informasi sesuai Proposal & PPT:
     1. Statistik Pemeriksaan AI (`SCAM`, `NORMAL`, `UNCERTAIN`, total).
     2. Statistik Laporan Moderasi Admin (`AI ≠ Verifikasi Admin`, memisahkan laporan menunggu, terverifikasi, dan ditolak/kurang bukti).
     3. Grafik Tren Pemeriksaan (Harian / Mingguan) dengan catatan otomatis bila data historis masih terbatas (`< 7` hari aktif).
     4. Grafik Statistik Modus Penipuan berdasarkan laporan.

3. **Moderasi Laporan & Ekspor Dataset AI (`/moderasi-laporan`)**
   - Terhubung ke `trpc.admin.listReports`, `trpc.report.getById`, `trpc.admin.reviewReport`, dan `trpc.admin.exportCleanDataset`.
   - Pencarian teks, filter status moderasi & modus, serta paginasi server.
   - Modal detail moderasi menampilkan metadata pelapor, isi pesan, kronologi, preview bukti S3 (*signed URL*), jejak audit `ReportReview`, referensi prediksi awal AI, koreksi modus, dan catatan moderasi.
   - Dialog **Ekspor Dataset AI** mengekspor data berstatus `VERIFIED_SCAM` dan `REJECTED` ke format **CSV** atau **JSON**.

4. **Monitoring Sistem & Konektivitas (`/monitoring-sistem`)**
   - Terhubung ke `trpc.admin.getSystemMonitoring`, `trpc.admin.checkServiceHealth`, dan `trpc.admin.listChecks`.
   - Pengujian konektivitas langsung untuk PostgreSQL, AI Service (`USE_MOCK_AI` / FastAPI `/openapi.json`), Telegram Bot (`polling` / `webhook`), dan S3 Storage.
   - Metrik latensi (rata-rata, P95, min/maks), distribusi kanal (`WEB_TEXT`, `WEB_DOCUMENT`, `TELEGRAM_BOT`), versi model AI, statistik perintah Bot Telegram, dan log pemeriksaan terbaru.

5. **Manajemen Pengguna (`/pengguna`)**
   - Terhubung ke `trpc.admin.listUsers`, `trpc.admin.updateUserRole`, dan `trpc.admin.toggleUserBan`.
   - Mengelola promosi/demosi role (`user` <-> `admin`) dan pembatasan akun (*ban* otomatis mencabut sesi login aktif), dengan guard agar admin tidak bisa membatasi atau menurunkan role akunnya sendiri.

---

## 3. Daftar Berkas yang Ditambahkan / Diubah

### Berkas Diubah
- `src/server/api/routers/admin.ts`
- `src/server/api/routers/report.ts` (safe signed URL guard)
- `src/components/admin-sidebar.tsx`
- `src/app/(administrator)/layout.tsx`
- `src/app/(administrator)/dashboard/page.tsx`
- `src/app/(administrator)/moderasi-laporan/page.tsx`
- `tests/unit/helpers/mock-context.ts`

### Berkas Baru
- `src/app/(administrator)/monitoring-sistem/page.tsx`
- `src/app/(administrator)/pengguna/page.tsx`
- `src/features/admin/constants.ts`
- `src/features/admin/components/admin-forbidden.tsx`
- `src/features/admin/components/admin-shell.tsx`
- `src/features/admin/components/report-moderation-dialog.tsx`
- `src/features/admin/components/dataset-export-dialog.tsx`
- `tests/unit/routers/admin-panel.test.ts`
- `docs/admin-panel.md`

---

## 4. Menjalankan di Lokal & Mengaktifkan Akun Admin

1. Salin `.env.example` menjadi `.env` dan isi kredensial PostgreSQL lokal, Google OAuth, Telegram Bot, dan AI API (`AI_API_URL` / `USE_MOCK_AI`).
2. Pastikan tabel database sudah siap (`npx prisma db push` bila memakai DB lokal baru).
3. Jalankan `npm run dev` dan login 1x menggunakan Google di `/login`.
4. Ubah `role` akun menjadi `admin` pada PostgreSQL:

```sql
UPDATE users
SET role = 'admin'
WHERE email = 'email-admin@contoh.com';
```

5. Buka `/dashboard` untuk mengakses seluruh fitur Admin Panel.
