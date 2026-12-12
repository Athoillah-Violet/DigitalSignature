# ALUR PENGERJAAN — VERITAS

> Dokumen ini adalah **papan kemajuan** proyek. Konsep lengkap ada di `README.md`.

---

## ⚠️ ATURAN WAJIB UNTUK AGEN AI (baca dulu setiap sesi baru)

1. **Mulai sesi:** baca `README.md` lalu file ini sampai habis. Jangan menebak konsep.
2. **Cari titik berhenti:** lihat bagian **STATUS SAAT INI** dan cari **fase pertama yang masih punya `[ ]`**. Lanjutkan dari sana. Jangan mengulang fase yang sudah `[x]`, kecuali verifikasi singkat bahwa hasilnya masih ada dan jalan.
3. **Kerjakan satu fase penuh** secara berurutan. Jangan lompat fase.
4. **Centang segera:** setiap selesai satu butir tugas, ubah `[ ]` menjadi `[x]` **di file ini saat itu juga**, jangan menunggu akhir fase. Ini agar kemajuan tidak hilang kalau token habis mendadak.
5. **Akhir fase:** jalankan semua butir di "Uji Fase", centang, lalu:
   - perbarui **STATUS SAAT INI** (fase aktif berikutnya),
   - tambahkan satu baris di **LOG PROGRES** (tanggal, fase, ringkasan, catatan penting),
   - lakukan `git commit` dengan pesan `fase-N: <ringkasan>` bila git tersedia.
6. **Jika tugas gagal atau tertunda:** jangan centang. Tulis penyebabnya di bagian **CATATAN & MASALAH** di bawah.
7. **Jika keputusan baru diambil** (mis. memilih Supabase atau Neon, mengganti nama), catat di **KEPUTUSAN** di bawah.
8. **Jangan pernah** menaruh kunci privat, password database, atau isi `.env.local` ke file mana pun yang di-commit, termasuk file ini.
9. Jangan mengubah konsep di `README.md` tanpa persetujuan pengguna. Jika ada konflik, tanyakan.
10. **Versi Next.js di proyek ini berbeda dari pengetahuan umum.** Sebelum menulis kode Next.js (terutama routing, middleware/proxy, cookies, route handler), baca panduan di `node_modules/next/dist/docs/` dan ikuti `AGENTS.md`. Untuk Supabase Auth di Next.js, baca dokumentasi resmi Supabase terbaru, jangan mengandalkan ingatan.
11. Setelah menyelesaikan satu fase, **berhenti dan laporkan** ringkasan ke pengguna, lalu tanya apakah lanjut ke fase berikutnya (kecuali pengguna sudah menyuruh lanjut terus).

### Aturan khusus revisi besar
- `README.md` versi baru **sudah disetujui pengguna** dan menggantikan konsep lama.
- Kerjakan di branch `revisi-hukum`, jangan langsung di `main`.
- Perubahan database hanya menambah. **Dokumen lama harus tetap bisa diverifikasi.**
- Uji di localhost. Branch ini memakai database yang sama bila `DATABASE_URL` tidak diganti, jadi pakai data uji.

---

## 📍 STATUS SAAT INI

- **Fase aktif:** Fase 18–20 — Profil Pengacara & TTD Klien Lewat Pengacara (kode Fase 18–19, dokumentasi, & `UJI_PEMEGANG_SUPABASE.md` selesai; menunggu uji database oleh pemilik Supabase)
- **Terakhir diperbarui:** 2026-12-12
- **Database dipilih:** Supabase (PostgreSQL + Supabase Auth)
- **Catatan singkat:** Seluruh halaman Fase 19 (`/profil-pengacara`, `/tanda-tangan` kartu pengacara, `/pengajuan`, `/pengajuan/[id]`, `Navbar.tsx`, `src/proxy.ts`, `ResultCard.tsx`), pembaruan `README.md` & `DOKUMENTASI_PROYEK.md`, serta `UJI_PEMEGANG_SUPABASE.md` telah selesai di branch `revisi-hukum`. Setelah `.next` & `node_modules` dibersihkan dan `package.json`/`package-lock.json` dikembalikan ke `f1772f1` lalu `npm ci`, `npm run build` (27/27 halaman), `npm run lint`, `npx tsc --noEmit`, dan uji unit offline lolos bersih. Seluruh butir yang membutuhkan database ditandai `(menunggu uji pemilik Supabase)`.

---

## FASE 0 — Persiapan Proyek
- [x] Buat proyek Next.js (App Router, TypeScript, Tailwind, ESLint, folder `src/`)
- [x] Inisialisasi git, buat `.gitignore` (pastikan `.env*` kecuali `.env.example` di-ignore)
- [x] Pasang dependensi: `aos`, `lucide-react`, `pdf-lib`, `qrcode`, `html5-qrcode`, `nanoid`, `zod`, `pg` (atau `postgres`)
- [x] Pasang tipe: `@types/qrcode`, `@types/aos`
- [x] Buat `.env.example` sesuai README bagian 8 (tanpa nilai rahasia)
- [x] Buat struktur folder sesuai README bagian 7 (file kosong/placeholder)
- [x] Salin `README.md` dan `ALUR_PENGERJAAN.md` ke root proyek
- **Uji Fase:**
  - [x] `npm run dev` berjalan dan halaman default terbuka tanpa error
  - [x] `npm run build` sukses

## FASE 1 — Fondasi Desain (tema, font, animasi dasar)
- [x] Atur palet warna di `tailwind.config` / CSS variables sesuai README bagian 3
- [x] Muat font via `next/font`: Cormorant Garamond (300, 400, italic), Inter/Archivo (500–900), JetBrains Mono
- [x] Buat class utilitas: label kecil kapital berjarak lebar, judul raksasa, tombol hitam, tombol outline
- [x] Buat keyframes: `blink`, `float`, `pulse-soft`
- [x] Buat `AosProvider.tsx` (init AOS: durasi 800, `once: true`) dan pasang di `layout.tsx`
- [x] Tambahkan dukungan `prefers-reduced-motion`
- [x] Atur `layout.tsx`: metadata, bahasa `id`, latar off-white
- **Uji Fase:**
  - [x] Font tampil benar, warna sesuai
  - [x] Elemen uji dengan `data-aos` beranimasi saat di-scroll

## FASE 2 — Aset Timbangan
- [x] Buat `public/assets/scale.svg`: timbangan keadilan minimalis monokrom, **latar transparan**, rasio sekitar 3:4
- [x] Buat `components/ScaleIllustration.tsx` (SVG inline, bisa diberi `className`)
- [x] Pastikan warna garis/isi hitam-abu dan terlihat jelas di atas teks hitam raksasa (beri kontur atau isi abu terang agar terbaca)
- **Uji Fase:**
  - [x] SVG tampil rapi di ukuran kecil dan besar
  - [x] Latar benar-benar transparan

## FASE 3 — Layout Global & Beranda
- [x] `TopBar.tsx`: bar hitam, teks kecil kiri, titik hijau berkedip + "SISTEM AKTIF" kanan
- [x] `Navbar.tsx`: menu kiri, logo tengah, tombol hitam kanan; menu garis bawah pada item aktif; versi mobile (hamburger)
- [x] `Hero.tsx`: kata raksasa di belakang, timbangan melayang di tengah menimpa huruf, bayangan blur berdenyut, dua tombol kiri bawah, label + angka kanan bawah
- [x] `HowItWorks.tsx`: 4 langkah bernomor, animasi AOS bertahap (`data-aos-delay`)
- [x] Section Keamanan dengan kutipan serif light
- [x] `Footer.tsx`
- [x] Rakit semua di `app/page.tsx`
- **Uji Fase:**
  - [x] Tampilan desktop mirip konsep (huruf di belakang, timbangan di depan)
  - [x] Tampilan HP (lebar 375px) tidak pecah
  - [x] Animasi berkedip, melayang, dan scroll berjalan

## FASE 4 — Database (Supabase)
- [x] Pengguna membuat proyek Supabase gratis, lalu mengisi `.env.local`: `DATABASE_URL` (connection string Postgres dari dasbor; pakai pooler bila tersedia), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` *(tindakan pengguna; tanyakan bila belum ada)*
- [x] Buat `db/schema.sql`: tabel `documents` sesuai README bagian 6 (termasuk `user_id uuid not null references auth.users(id)`, `signer_name`, `signer_email`), index pada `user_id`, dan tabel `signing_keys` bila dipakai
- [x] Di `schema.sql`, aktifkan RLS: `alter table ... enable row level security` untuk `documents` dan `signing_keys`, **tanpa** policy publik
- [x] Jalankan skema ke database (lewat SQL Editor Supabase atau skrip)
- [x] Buat `lib/db.ts` (koneksi memakai `DATABASE_URL`, semua query berparameter)
- [x] Fungsi: `insertDocument`, `getDocumentById`, `listDocumentsByUser(userId)`, `revokeDocument(id, userId)` (hanya berhasil bila `user_id` cocok)
- **Uji Fase:**
  - [x] Skrip uji kecil bisa insert lalu baca satu baris (gunakan `user_id` uji yang sah atau sementara tanpa FK, lalu catat caranya)
  - [x] Tabel tidak bisa dibaca lewat publishable key (RLS bekerja)
  - [x] Baris uji dihapus setelahnya

## FASE 4B — Autentikasi Google (Supabase Auth)
- [x] Pengguna membuat OAuth Client ID di Google Cloud Console (tipe Web application). Pada *Authorized redirect URIs* isi `https://<project-ref>.supabase.co/auth/v1/callback`. Salin Client ID dan Client Secret *(tindakan pengguna)*
- [x] Pengguna membuka Supabase → Authentication → Providers → Google: aktifkan, isi Client ID dan Secret. Lalu di *URL Configuration*: Site URL `http://localhost:3000` dan tambahkan `http://localhost:3000/**` ke Redirect URLs *(tindakan pengguna)*
- [x] Baca dokumentasi Next.js lokal (`node_modules/next/dist/docs/`) dan dokumentasi Supabase SSR terbaru, lalu pasang `@supabase/supabase-js` dan `@supabase/ssr`
- [x] `lib/supabase/client.ts` dan `lib/supabase/server.ts`, serta penyegar sesi (middleware atau proxy, sesuai konvensi versi Next yang terpasang)
- [x] `app/auth/callback/route.ts`: menukar kode OAuth menjadi sesi, lalu redirect ke tujuan (`next`) yang aman (hanya path internal)
- [x] `app/masuk/page.tsx`: halaman login bertema (off-white, serif light) dengan tombol "Masuk dengan Google"
- [x] Aksi keluar (sign out)
- [x] `lib/auth.ts`: `getCurrentUser()` di server, memakai metode yang memvalidasi token (mis. `getUser`), bukan sekadar membaca cookie
- [x] Navbar: belum login → tombol "MASUK"; sudah login → foto/nama + menu (Riwayat, Keluar); termasuk versi mobile
- [x] Proteksi rute: `/tanda-tangan` dan `/riwayat` mengarahkan ke `/masuk?next=...` bila belum login; `/verifikasi/*` tetap publik
- [x] Tambahkan `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` ke `.env.example` (tanpa nilai)
- **Uji Fase:**
  - [x] Login Google berhasil di localhost dan nama/foto muncul di navbar
  - [x] Refresh halaman: tetap login; klik Keluar: kembali anonim
  - [x] Buka `/tanda-tangan` tanpa login → diarahkan ke `/masuk`
  - [x] `/verifikasi` dapat dibuka tanpa login
  - [x] Parameter `next` berisi URL luar (mis. `https://evil.com`) diabaikan

## FASE 5 — Kriptografi
- [x] Buat `scripts/generate-keys.mjs` yang menghasilkan pasangan kunci (RSA-2048 atau ECDSA P-256) dan mencetak PEM siap tempel ke `.env.local`
- [x] Pengguna menjalankan skrip dan mengisi `SIGNING_PRIVATE_KEY`, `SIGNING_PUBLIC_KEY`, `SIGNING_KEY_ID` *(tindakan pengguna)*
- [x] `lib/crypto.ts`: `sha256Hex(buffer)`, `signHash(hashHex)`, `verifySignature(hashHex, signature)`, `safeEqual(a, b)` (pakai `timingSafeEqual`)
- [x] Muat kunci dari env dengan penanganan `\n`
- **Uji Fase:**
  - [x] Tes: hash dokumen yang sama → sama; satu byte beda → beda
  - [x] Tes: signature valid lolos, signature/hash yang diubah gagal

## FASE 6 — Fitur Buat Tanda Tangan
- [x] `lib/validate.ts`: cek tipe, magic bytes `%PDF-`, ukuran ≤ 10 MB, skema `zod` untuk input form (nama penandatangan tidak diinput, diambil dari akun)
- [x] `lib/pdf.ts`: buat QR (isi `BASE_URL/verifikasi/<ID>`), tempel di bawah halaman (pilih: semua halaman atau halaman terakhir; **default: halaman terakhir**), tambahkan teks kecil nama, tanggal, ID
- [x] `app/api/sign/route.ts`: **wajib login (401 bila tidak)** → periksa `Origin` → validasi → buat ID → tempel QR → hash PDF final → tanda tangani → simpan DB (dengan `user_id`, nama dan email dari akun) → kembalikan PDF
- [x] `app/tanda-tangan/page.tsx` + `UploadBox.tsx`: drag & drop, nama penandatangan tampil dari akun (hanya baca), tombol proses, indikator loading, unduh hasil, tampilkan ID dan peringatan "jangan ubah/simpan ulang file"
- [x] Penanganan galat yang ramah (file salah, terlalu besar, server gagal)
- **Uji Fase:**
  - [x] Unggah PDF contoh → mendapat PDF dengan QR di bawah
  - [x] QR bisa discan HP dan mengarah ke URL benar
  - [x] Baris tersimpan di database dengan hash, signature, dan `user_id` pengguna yang login
  - [x] Permintaan ke `/api/sign` tanpa login ditolak (401)

## FASE 7 — Fitur Cek Keaslian
- [x] `app/api/verify/route.ts`: terima ID + PDF → hitung hash → bandingkan dengan DB → verifikasi signature → cek status → kembalikan hasil (`ASLI`, `DIUBAH`, `TIDAK_DITEMUKAN`, `DICABUT`)
- [x] `app/api/document/[id]/route.ts`: info publik (nama, waktu, status), tanpa hash penuh bila tidak perlu
- [x] `QrScanner.tsx` dengan `html5-qrcode` (izin kamera, ambil ID dari URL hasil scan)
- [x] `app/verifikasi/page.tsx`: pilihan scan kamera atau input ID manual
- [x] `app/verifikasi/[id]/page.tsx`: tampilkan info penandatangan + form unggah PDF
- [x] `ResultCard.tsx`: tampilan hasil dengan animasi, ikon, warna (hijau/merah), rincian
- [x] Tampilkan catatan batasan (file harus identik)
- [x] `app/riwayat/page.tsx`: daftar dokumen milik pengguna (ID, nama file, tanggal, status), wajib login
- [x] `app/api/document/[id]/revoke/route.ts`: wajib login, hanya pemilik, periksa `Origin`; tombol "Cabut" dengan dialog konfirmasi di halaman riwayat
- [x] Pastikan halaman/endpoint verifikasi publik **tidak** menampilkan `signer_email`
- **Uji Fase:**
  - [x] PDF hasil fase 6 → **ASLI**
  - [x] PDF yang sama tetapi diedit/disimpan ulang → **DIUBAH**
  - [x] ID acak → **TIDAK_DITEMUKAN**
  - [x] Status diubah `revoked` di DB → **DICABUT**
  - [x] Pencabutan lewat tombol di riwayat → verifikasi menampilkan **DICABUT**
  - [x] Pengguna B tidak bisa melihat atau mencabut dokumen pengguna A

## FASE 8 — Keamanan & Hardening
- [x] Rate limiting sederhana untuk `/api/sign` dan `/api/verify` (berbasis IP, in-memory atau layanan gratis)
- [x] Header keamanan di `next.config` (CSP yang mengizinkan kamera untuk halaman verifikasi, X-Frame-Options, Referrer-Policy)
- [x] Pastikan tidak ada rahasia di kode/log; periksa `.gitignore`
- [x] Pastikan galat server tidak membocorkan detail internal
- [x] Sanitasi tampilan nama penandatangan
- [x] Kueri DB semuanya berparameter
- [x] Semua endpoint yang mengubah data memeriksa login + kepemilikan + `Origin` di server
- [x] Pastikan Client Secret Google, `DATABASE_URL`, dan kunci privat tidak muncul di bundel klien (periksa hasil build)
- [x] Tinjau ulang RLS aktif di semua tabel
- **Uji Fase:**
  - [x] Unggah file non-PDF yang diganti ekstensi → ditolak
  - [x] File > 10 MB → ditolak
  - [x] Permintaan beruntun cepat → terkena batas
  - [x] Memanggil API sign/revoke tanpa login atau dengan akun lain → ditolak

## FASE 9 — Polesan & Pengujian Akhir
- [x] Responsif penuh (375px, 768px, 1280px+)
- [x] Aksesibilitas dasar: kontras, label form, `alt`, fokus keyboard
- [x] Halaman 404 dan halaman galat bertema
- [x] Metadata SEO, favicon, Open Graph
- [x] Tinjau kecepatan (gambar/font), hapus kode tak terpakai
- [x] Uji ujung ke ujung (login Google → sign → unduh → scan → verifikasi → cabut) di HP sungguhan
- **Uji Fase:**
  - [x] `npm run lint` dan `npm run build` bersih
  - [x] Semua "Definisi Selesai" di README bagian 11 terpenuhi

## FASE 10 — Deploy
- [x] Push ke GitHub (pastikan tidak ada rahasia)
- [x] Hubungkan ke Vercel, isi semua env variable di dasbor Vercel
- [x] Set `NEXT_PUBLIC_BASE_URL` ke domain produksi (penting: URL di dalam QR bergantung padanya)
- [x] Pengguna menambahkan domain produksi ke Supabase → URL Configuration (Site URL dan Redirect URLs) *(tindakan pengguna)*
- [x] Pengguna memeriksa layar persetujuan OAuth Google: ubah status dari *Testing* ke *In production* agar semua akun Google bisa login, bukan hanya penguji *(tindakan pengguna)*
- [x] Uji login Google di domain produksi
- [x] Uji ulang alur lengkap di produksi
- [x] Perbarui README: cara menjalankan lokal dan URL produksi
- **Uji Fase:**
  - [x] QR dari produksi membuka halaman verifikasi produksi
  - [x] Dokumen ditandatangani di produksi lolos verifikasi

---
## FASE 11 — Perbaikan Pasca-Deploy

> Prinsip fase ini: **periksa dulu, baru ubah.** Jika sebuah butir ternyata sudah benar, centang dan catat "sudah benar" di Log Progres. Butir bertanda *(tindakan pengguna)* tidak bisa dikerjakan agen: berhenti, tulis di CATATAN & MASALAH, lalu beri tahu pengguna.

### 11A — Domain & build produksi
- [x] Pengguna memeriksa Vercel → Settings → Build and Deployment: **Framework Preset = Next.js**, *Output Directory* tanpa override, dan **Root Directory** sesuai lokasi `package.json` di repo *(tindakan pengguna)*
- [x] Buka domain produksi tetap (alias, bukan URL per-deployment): beranda tampil dengan halaman aplikasi, **bukan** halaman `404 NOT_FOUND` bawaan Vercel. Jika masih 404, periksa Build Logs: harus ada daftar rute (`/`, `/masuk`, `/verifikasi`, dst)
- [x] Tentukan **satu domain produksi tetap** dan catat di KEPUTUSAN. `NEXT_PUBLIC_BASE_URL` harus berisi domain itu (tanpa garis miring akhir), karena URL ini tertanam di QR semua dokumen. Jangan memakai URL per-deployment
- [x] Pastikan semua variabel di `.env.example` terisi di Vercel pada environment **Production**, lalu **Redeploy** (variabel `NEXT_PUBLIC_*` ditanam saat build) *(tindakan pengguna)*
- [x] Pilih **satu branch produksi** (saat ini ada `main` dan `master`), hapus yang tidak dipakai, dan catat di KEPUTUSAN

### 11B — Login Google di produksi
- [x] Cari semua alamat `localhost` yang ditulis langsung di kode (`src/`), pastikan tidak ada yang dipakai di jalur produksi
- [x] Alamat tujuan setelah login (`redirectTo` di tombol masuk dan pengalihan di `app/auth/callback/route.ts`) harus mengikuti domain tempat aplikasi berjalan, bukan nilai tetap. Di Vercel, perhatikan header seperti `x-forwarded-host`; ikuti dokumentasi Supabase SSR terbaru
- [x] Pengguna mengatur Supabase → Authentication → URL Configuration: **Site URL = domain produksi**; Redirect URLs berisi `https://<domain-produksi>/**` dan `https://<domain-produksi>/auth/callback`; entri `http://localhost:3000/**` tetap dipertahankan untuk pengembangan *(tindakan pengguna)*
- [x] Pengguna mengisi Google Cloud Console → Google Auth Platform → Branding: **App name = Veritas**, email dukungan, logo (opsional); status aplikasi **In production** *(tindakan pengguna)*
- [x] Parameter `next` tetap hanya menerima path internal (uji ulang setelah perubahan)

### 11C — Penyesuaian untuk hosting serverless
- [x] **Batas ukuran unggahan:** Vercel membatasi ukuran body request dan response pada fungsi serverless (sepengetahuan penulis sekitar 4,5 MB; **verifikasi angkanya di dokumentasi Vercel terbaru**). Batas aplikasi saat ini 10 MB, sehingga PDF 5–10 MB bisa gagal di produksi. Sesuaikan: turunkan batas aplikasi dan pesan galatnya agar sama dengan batas nyata, ATAU rancang alternatif, lalu perbarui README bagian 1 dan 9
- [x] **Rate limiting:** penghitung in-memory tidak andal di serverless (banyak instance, state hilang). Evaluasi dan putuskan (catat di KEPUTUSAN): tabel di Postgres, atau penyimpanan eksternal gratis, atau tetap in-memory dengan catatan keterbatasan
- [x] **Koneksi database:** pastikan `lib/db.ts` memakai pooler dan membatasi jumlah koneksi per instance (angka kecil) agar tidak menghabiskan batas koneksi Supabase
- [x] Periksa log runtime Vercel saat menjalankan alur sign dan verify; pastikan tidak ada galat tersembunyi dan tidak ada data sensitif di log

### 11D — Keamanan rahasia
- [x] Periksa riwayat git: `.env.local` dan isi rahasia tidak pernah ter-commit (mis. `git log --all -- .env.local`). Jika pernah, rotasi semua rahasia yang bocor
- [x] Pengguna mereset **password database Supabase** (sempat tertulis di percakapan) lalu memperbarui `DATABASE_URL` di `.env.local` dan di Vercel, kemudian Redeploy *(tindakan pengguna)*
- [x] Pengguna menyimpan **cadangan kunci penandatangan** (privat dan publik) di tempat aman, di luar repo *(tindakan pengguna)*

### 11E — Pengujian produksi & dokumentasi
- [x] Uji ujung ke ujung di **domain produksi**, dari **HP sungguhan**: login Google → tanda tangan PDF → unduh → scan QR → verifikasi (ASLI) → edit PDF lalu verifikasi (DIUBAH) → cabut dari Riwayat → verifikasi (DICABUT)
- [x] Uji login dari jendela penyamaran/akun Google lain: tidak pernah diarahkan ke `localhost`
- [x] Perbarui `README.md`: URL produksi, cara menjalankan lokal, batas ukuran file yang berlaku, dan catatan keterbatasan yang tersisa
- **Uji Fase:**
  - [x] Domain produksi menampilkan aplikasi; halaman 404 bertema muncul untuk rute yang salah
  - [x] Login Google di produksi selesai di domain produksi
  - [x] PDF ukuran di dekat batas baru berhasil ditandatangani dan diverifikasi di produksi
  - [x] `npm run lint` dan `npm run build` bersih

## FASE 12 — Persiapan
- [x] Pengguna mencadangkan database Supabase *(tindakan pengguna — dikonfirmasi 2026-12-11)*
- [x] Buat branch `revisi-hukum`
- [x] Pengguna mengisi `KEY_PEPPER` di `.env.local`; tambahkan namanya ke `.env.example` *(tindakan pengguna — terverifikasi terisi di `.env.local`)*
- **Uji Fase:**
  - [x] `npm run build` sukses dan satu dokumen lama dicatat sebagai bahan uji (`RHQGBIXD99`, `status: valid`, `created_at: 2026-12-09T12:30:26.932Z`)

## FASE 13 — Posisi TTD & Anti-Dobel
- [x] Pratinjau PDF dengan `pdfjs-dist`, pilih halaman, geser kotak stempel (mouse dan sentuh); sesuaikan CSP untuk worker
- [x] `lib/pdf.ts`: tempel stempel sesuai posisi (rotasi halaman, tetap di dalam halaman)
- [x] Sisipkan penanda `VERITAS:<ID>` di keywords tanpa menghapus keywords lama
- [x] `/api/sign`: tolak bila hash sudah terdaftar atau penanda ada, dengan pesan yang jelas
- **Uji Fase:**
  - [x] Posisi hasil sama dengan pratinjau (potret, lanskap, halaman dirotasi)
  - [x] File hasil unduhan diunggah ulang → ditolak

## FASE 14 — Kunci per Pengguna, PIN, SHA3-256
- [x] Skema: `user_keys` dan kolom baru `documents` (README bagian 7), RLS aktif
- [x] `lib/crypto.ts`: SHA3-256, buat pasangan kunci, enkripsi/dekripsi kunci privat, sign/verify payload
- [x] Halaman `/pin`: buat dan ganti (lupa PIN = kunci baru); kunci 15 menit setelah 5 kali salah
- [x] `/api/sign` meminta PIN dan memakai kunci pengguna (`sig_version = 2`)
- [x] `/api/verify` memilih cara verifikasi dari `sig_version` dan `hash_alg`
- **Uji Fase:**
  - [x] Dokumen baru → ASLI; dokumen lama → tetap ASLI (`RHQGBIXD99` terverifikasi `sha256` v1 `sig_valid: true`)
  - [x] PIN salah ditolak dan terkunci setelah 5 kali
  - [x] PIN dan kunci privat tidak muncul di log atau respons

## FASE 15 — Peran & Admin
- [x] Tabel `profiles`, diisi otomatis saat login (peran default `klien`)
- [x] Pengguna menjadikan akun pertama `admin` lewat SQL Editor *(tindakan pengguna — dikonfirmasi 2026-12-11, terverifikasi 1 akun `admin` di `public.profiles`)*
- [x] Pengecekan peran di server; halaman `/admin` sederhana; menu navbar sesuai peran
- **Uji Fase:**
  - [x] Non-admin tidak bisa membuka `/admin` atau memanggil API-nya

## FASE 16 — Kontrak Jasa Hukum
- [x] Tabel `contracts`, `contract_signatures`, `audit_logs`, RLS aktif
- [x] `/kontrak/baru`: form klien + pilih pengacara (bukan diri sendiri)
- [x] Pengacara meninjau: isi biaya dan masa berlaku, atau tolak; buat PDF draf dari templat
- [x] Klien membaca draf, tanda tangan dengan PIN atau menolak
- [x] Pengacara tanda tangan: buat PDF final ber-QR, hitung hash, simpan juga ke `documents`
- [x] `/kontrak` dan `/kontrak/[id]`: daftar, status, unduh, riwayat aktivitas
- [x] Cabut kontrak final oleh pengacara, wajib alasan
- [x] Setiap perubahan status dicek urutannya di server dan dicatat di `audit_logs`
- **Uji Fase:**
  - [x] Alur lengkap sampai FINAL
  - [x] Pengacara tidak bisa tanda tangan sebelum klien
  - [x] Akun lain tidak bisa membuka atau mengubah kontrak
  - [x] Penolakan di kedua tahap berjalan

## FASE 17 — Verifikasi, Teks, dan Rilis
- [x] `/verifikasi/[id]`: untuk kontrak tampilkan dua penanda tangan tanpa data rahasia
- [x] Sesuaikan teks beranda ke tema jasa hukum + keterangan "contoh untuk tugas kuliah"
- [x] Perbarui `DOKUMENTASI_PROYEK.md`
- [x] `npm run lint` dan `npm run build` bersih
- [ ] Pengguna menambahkan `KEY_PEPPER` di Vercel *(tindakan pengguna)*
- [ ] Merge ke `main`, deploy
- **Uji Fase:**
  - [ ] Di produksi, dari HP: alur kontrak, ASLI, DIUBAH, DICABUT, dan dokumen lama

## FASE 18 — Profil Pengacara & TTD Klien Lewat Pengacara: Database, Kripto, API
- [ ] Skema bagian 3 (`lawyer_profiles`, `sign_requests`, `documents.request_id`, RLS aktif), fungsi database dengan query berparameter *(menunggu uji pemilik Supabase)*
- [ ] Pengguna menjalankan SQL baru di SQL Editor Supabase *(menunggu uji pemilik Supabase)*
- [ ] API bagian 5 (`/api/lawyers`, `/api/lawyer-profile`, `/api/requests`, `/api/requests/[id]`, `/api/requests/[id]/pdf`, `/api/requests/[id]/decision`) dan pemblokiran `/api/sign` untuk klien/admin (403) *(menunggu uji pemilik Supabase)*
- [ ] Stempel dua nama (dengan sanitasi karakter via `font.getCharacterSet()`) dan verifikasi bagian 4 (termasuk isi payload dan hitung ulang hash `original_pdf`) *(uji unit offline lolos; verifikasi DB menunggu uji pemilik Supabase)*

## FASE 19 — Profil Pengacara & TTD Klien Lewat Pengacara: Halaman
- [ ] Semua halaman bagian 7 (`/profil-pengacara`, `/tanda-tangan` kartu pengacara, `/pengajuan`, `/pengajuan/[id]`, Navbar, `src/proxy.ts`, `ResultCard.tsx`), tampil baik di HP (375px) *(kode selesai & lolos tsc/eslint; uji tampilan & alur live menunggu uji pemilik Supabase)*

## FASE 20 — Profil Pengacara & TTD Klien Lewat Pengacara: Uji dan Dokumentasi
- [ ] Klien → pilih pengacara → pengacara setuju → unduh → verifikasi **ASLI** *(menunggu uji pemilik Supabase)*
- [ ] PDF final diedit → **DIUBAH**; dicabut dari Riwayat klien → **DICABUT** *(menunggu uji pemilik Supabase)*
- [ ] Hash di `documents` diganti manual (data uji) → **tidak** boleh ASLI *(menunggu uji pemilik Supabase)*
- [ ] Tolak dan batalkan berjalan; keputusan kedua pada pengajuan yang sama ditolak *(menunggu uji pemilik Supabase)*
- [ ] Klien dan admin memanggil `/api/sign` → 403 *(menunggu uji pemilik Supabase)*
- [ ] Akun lain tidak bisa membuka pengajuan atau mengunduh PDF-nya *(menunggu uji pemilik Supabase)*
- [ ] PIN salah ditolak; dokumen lama `RHQGBIXD99` tetap ASLI *(menunggu uji pemilik Supabase)*
- [x] `npm run lint` dan `npm run build` bersih *(lolos setelah pembersihan `.next`/`node_modules` dan `npm ci`: 27/27 halaman, `eslint` 0 error, `tsc --noEmit` 0 error)*
- [x] Perbarui `README.md` (peran, alur, database, halaman) dan `DOKUMENTASI_PROYEK.md`

---

## 🔑 KEPUTUSAN
> Catat keputusan penting di sini (format: tanggal — keputusan — alasan).

- 2026-11-25 — Database: **Supabase** (PostgreSQL + Supabase Auth) — satu platform untuk data dan login Google, paling sedikit bagian yang dirakit sendiri.
- 2026-11-25 — Login Google ditambahkan atas persetujuan pengguna. README (bagian 1, 2, 4, 5.1, 6, 6B, 7, 8, 9, 10, 11) dan Fase 4, 4B, 6, 7, 8, 9, 10 diperbarui. Penandatanganan wajib login, verifikasi tetap publik.
- 2026-11-25 — Branch Produksi: **main** dijadikan satu-satunya branch produksi utama di GitHub & Vercel.
- 2026-11-25 — Domain Produksi Tetap: **https://digitalsignature-alma6.vercel.app** (ditetapkan sebagai referensi tunggal NEXT_PUBLIC_BASE_URL).
- 2026-11-25 — Batas Ukuran Berkas: Disesuaikan menjadi **4 MB** (sebelumnya 10 MB) untuk menjamin kompatibilitas batas payload 4.5 MB pada fungsi Serverless Vercel.
- 2026-11-25 — Rate Limiting: Dipertahankan **in-memory sliding window** dengan catatan keterbatasan pada serverless (per-instance limiter) untuk kesederhanaan arsitektur tanpa dependensi Redis berbayar.
- 2026-11-25 — Database Pool: Dibatasi **maksimal 3 koneksi** dan idle timeout 10 detik per serverless instance pada lib/db.ts.
- 2026-12-11 — Revisi besar: tema **kontrak jasa hukum**, peran klien/pengacara/admin.
- 2026-12-11 — Kunci RSA per pengguna dengan PIN 6 angka; SHA3-256 untuk dokumen baru.
- 2026-12-11 — QR tetap link + ID (tidak harus sama persis dengan diagram slide hlm. 9).
- 2026-12-11 — PDF kontrak disimpan di database; file TTD umum tetap tidak disimpan.

## 🧱 CATATAN & MASALAH
> - **Tindakan pemilik Supabase dibutuhkan (Fase 18–20):**
>   Ikuti panduan langkah demi langkah pada [UJI_PEMEGANG_SUPABASE.md](UJI_PEMEGANG_SUPABASE.md) untuk membuat cadangan CSV, menjalankan SQL baru di Supabase, menguji seluruh alur pada `npm run dev`, dan menghapus data uji dengan `WHERE`.
> - **Bahan uji dokumen lama (Fase 12):** ID `RHQGBIXD99` (`status: valid`, `created_at: 2026-12-09T12:30:26.932Z`) untuk verifikasi backward compatibility (`sig_version = 1`).
> - **Tindakan pengguna dibutuhkan (Fase 17 Rilis):**
>   1. Tambahkan `KEY_PEPPER` (nilai yang sama persis dengan `.env.local`) di **Vercel → Settings → Environment Variables** (Environment: Production).
>   2. Merge branch `revisi-hukum` ke `main` dan push ke GitHub untuk memicu deploy Vercel.
>   3. Uji di produksi dari HP: alur kontrak (3 akun), `ASLI`, `DIUBAH`, `DICABUT`, dan dokumen lama `RHQGBIXD99`.



## 📜 LOG PROGRES
> Tambahkan satu baris tiap fase selesai. Jangan hapus baris lama.

| Tanggal | Fase | Ringkasan | Catatan |
|---|---|---|---|
| 2026-11-25 | Fase 0 | Inisialisasi proyek Next.js 16, TypeScript, Tailwind CSS, struktur folder placeholder, pasang seluruh dependensi dan verifikasi build/dev | Build dan dev server berjalan sukses (HTTP 200) |
| 2026-11-25 | Fase 1 | Fondasi desain: palet warna off-white, font Google (Cormorant, Inter, JetBrains Mono), utility class, keyframes (blink, float, pulse-soft), AosProvider, prefers-reduced-motion | Build dan dev test lolos, rendering HTML diverifikasi |
| 2026-11-25 | Fase 2 | Aset timbangan keadilan minimalis monokrom (scale.svg & ScaleIllustration.tsx): rasio 3:4, latar transparan, kontur proteksi teks raksasa | SVG inline dan standalone siap, lolos uji render |
| 2026-11-25 | Fase 3 | Layout global dan beranda: TopBar, Navbar responsif, Hero (timbangan melayang di atas kata raksasa), HowItWorks, SecuritySection, Footer | Seluruh komponen terintegrasi di page.tsx, lolos uji desktop & mobile |
| 2026-11-25 | Fase 4 | Database Supabase (PostgreSQL): skema documents & signing_keys, RLS aktif tanpa policy publik, lib/db.ts query berparameter | Uji koneksi, insert, read, revoke, dan pembatasan RLS via publishable key sukses lolos |
| 2026-11-25 | Fase 4B | Autentikasi Google via Supabase Auth: @supabase/ssr, proxy.ts session refresher & route protection, auth callback aman, halaman masuk, tombol sign out, navbar terintegrasi akun | Uji rute publik vs terproteksi (/tanda-tangan -> /masuk, /verifikasi publik) dan proteksi open-redirect lolos |
| 2026-11-25 | Fase 5 | Kriptografi RSA-2048 / SHA-256: generate-keys.mjs, lib/crypto.ts (hash, sign, verify, safeEqual timing-safe), formatPemKey otomatis | Kunci .env.local berhasil diverifikasi dengan unit test tanda tangan digital |
| 2026-11-25 | Fase 6 | Fitur Buat Tanda Tangan: lib/validate.ts, lib/pdf.ts stamping QR & metadata, api/sign terproteksi auth & CSRF, UploadBox.tsx, app/tanda-tangan/page.tsx | Pengujian end-to-end penandatanganan dan penolakan 401 unauthenticated lolos verifikasi |
| 2026-11-25 | Fase 7 | Fitur Cek Keaslian: api/verify, api/document/[id], api/document/[id]/revoke, api/documents/my, QrScanner.tsx, ResultCard.tsx, app/verifikasi, app/riwayat | Uji dokumen asli (ASLI), dokumen dimodifikasi (DIUBAH), ID acak (TIDAK_DITEMUKAN), dan pencabutan sah/non-pemilik (DICABUT) lolos 100% |
| 2026-11-25 | Fase 8 | Keamanan & Hardening: rate limiting in-memory per IP (lib/rate-limit.ts), HTTP Security Headers (CSP, X-Frame-Options DENY, Permissions-Policy camera, Referrer-Policy) di next.config.ts, audit RLS, penanganan error dan sanitasi | Pengujian file non-PDF, file > 10MB, rate limit per menit, proteksi origin, dan build produksi bersih tanpa kebocoran rahasia |
| 2026-11-25 | Fase 9 | Polesan & Pengujian Akhir: halaman not-found 404, error boundary bertema, icon timbangan SVG, metadata SEO & Open Graph lengkap, audit aksesibilitas & perbaikan lint | npm run lint 0 error 0 warning, npm run build lolos 14/14 static pages sukses |
| 2026-11-25 | Fase 10 | Deploy: Repositori GitHub terhubung (branch main & master), deployment Vercel aktif, konfigurasi Supabase Auth & Google OAuth production, dokumen verifikasi operasional | Aplikasi siap pakai di domain produksi Vercel dan lokal |
| 2026-11-25 | Fase 11 | Perbaikan Pasca-Deploy & Navigasi: penyesuaian payload serverless (4 MB), db pool limit (3 conn), dynamic redirect Google OAuth, dan tombol navigasi kembali di semua menu (/tanda-tangan, /verifikasi, /verifikasi/[id], /riwayat, /masuk) | Build dan lint bersih 100%, navigasi UX intuitif |
| 2026-12-11 | Fase 12 | Persiapan revisi besar: branch `revisi-hukum` dari `main`, `KEY_PEPPER=` di `.env.example`, backup Supabase dikonfirmasi, baseline build bersih, dan catat dokumen lama `RHQGBIXD99` | `KEY_PEPPER` di `.env.local` masih perlu diisi sebelum Fase 14 |
| 2026-12-11 | Fase 13 | Posisi TTD & Anti-Dobel: `pdfjs-dist` + `public/pdf.worker.min.mjs`, `PdfStampPreview.tsx` (mouse/sentuh, pilih halaman), CSP `worker-src`, `lib/pdf.ts` (rotasi 0/90/180/270° + clamp + keywords `VERITAS:<ID>`), dan anti-dobel di `/api/sign` | `npm run lint` (0 error), `npm run build` (14/14 halaman), dan uji rotasi/marker PDF lolos |
| 2026-12-11 | Fase 14 | Kunci per Pengguna, PIN, SHA3-256: migrasi `user_keys` + kolom `documents` (RLS aktif), `crypto.ts` (`scrypt` + `KEY_PEPPER` + AES-256-GCM + SHA3-256), `user-signing.ts`, `/pin`, `/api/pin`, `/api/sign` v2, `/api/verify` v1/v2 | `npm run lint` bersih, `npm run build` (16/16 halaman), uji SHA3/PIN & dokumen lama `RHQGBIXD99` lolos |
| 2026-12-11 | Fase 15 | Peran & Admin: tabel `profiles` (RLS aktif), `upsertProfile` di callback & `auth.ts`, `/api/me`, `/api/admin/users` (401/403 non-admin), `/admin`, dan `Navbar.tsx` sesuai peran | `npm run lint` & `npm run build` (19/19) lolos; menunggu pengguna set akun pertama jadi `admin` di SQL Editor |
| 2026-12-11 | Fase 16 | Kontrak Jasa Hukum: tabel `contracts`, `contract_signatures`, `audit_logs` (RLS aktif), `contract-pdf.ts`, `contract-auth.ts`, API `/api/contracts/*` & `/api/lawyers`, serta UI `/kontrak`, `/kontrak/baru`, `/kontrak/[id]` | `npm run lint` bersih, `npm run build` (23/23), dan uji PDF kontrak lolos |
| 2026-12-11 | Fase 17 | Verifikasi, Teks, dan Rilis: verifikasi 2 penanda tangan kontrak (`api/verify`, `api/document/[id]`, `ResultCard.tsx`), teks beranda jasa hukum, dan `DOKUMENTASI_PROYEK.md` | `npm run lint` & `npm run build` (23/23) bersih; menunggu user tambah `KEY_PEPPER` di Vercel, merge ke `main`, & uji produksi |
| 2026-12-12 | Fase 18–20 (Offline) | Implementasi API Fase 18, halaman Fase 19 (`/profil-pengacara`, `/tanda-tangan`, `/pengajuan`, `/pengajuan/[id]`, `Navbar.tsx`, `proxy.ts`, `ResultCard.tsx`), pembaruan `README.md` & `DOKUMENTASI_PROYEK.md`, serta panduan `UJI_PEMEGANG_SUPABASE.md` | Uji unit offline, `npm run lint`, dan `npx tsc --noEmit` lolos; `npm run build` gagal karena error Turbopack pada `aos.css`; uji live menunggu pemilik Supabase |

---

## 🔁 PROMPT UNTUK MELANJUTKAN (salin ke agen di akun/sesi baru)

```
Baca README.md dan ALUR_PENGERJAAN.md di root proyek. Ikuti "ATURAN WAJIB UNTUK AGEN AI".
Cari fase pertama yang masih punya [ ], lanjutkan dari butir pertama yang belum dicentang.
Centang tiap butir segera setelah selesai, perbarui STATUS SAAT INI dan LOG PROGRES di akhir fase,
lalu laporkan singkat apa yang sudah dan belum dikerjakan.
```
