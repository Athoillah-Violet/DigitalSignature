# VERITAS — Tanda Tangan Digital & Kontrak Jasa Hukum

> Aplikasi web untuk menandatangani PDF, membuat **kontrak jasa hukum** antara klien dan pengacara, dan memeriksa keaslian dokumen lewat QR code.
> File ini adalah sumber kebenaran untuk **konsep**. Urutan pengerjaan ada di `ALUR_PENGERJAAN.md`.
> Revisi besar ini sudah disetujui pemilik proyek dan menggantikan konsep lama.
> Proyek tugas kuliah: bukan tanda tangan elektronik tersertifikasi (PSrE) dan bukan nasihat hukum.

## 1. Ringkasan

| Item | Isi |
|---|---|
| Fitur | TTD PDF umum, kontrak jasa hukum, cek keaslian (publik), riwayat, admin peran |
| Platform | Web responsif, bahasa Indonesia, desain VERITAS yang sekarang |
| Tech stack | Next.js (App Router) + TypeScript, Tailwind, Supabase (Postgres + Auth Google), `node:crypto`, `pdf-lib`, `pdfjs-dist` (baru), `qrcode`, `html5-qrcode`, `zod`, Vercel |
| Batas file | PDF, maksimum 4 MB |
| Produksi | https://digitalsignature-alma6.vercel.app |

## 2. Peran

Login tetap Google. Satu akun punya satu peran, disimpan di tabel `profiles` (bukan `user_metadata`) dan **selalu dicek di server**.

| Peran | Cara dapat | Boleh |
|---|---|---|
| `klien` | Otomatis untuk akun baru | Mengajukan TTD PDF lewat pengacara, membatalkan pengajuan `MENUNGGU`, mencabut dokumen miliknya di `/riwayat`, mengajukan kontrak, tanda tangan atau menolak kontraknya |
| `pengacara` | Ditunjuk admin | Mengisi `/profil-pengacara`, TTD umum langsung (`/api/sign`), meninjau/menyetujui/menolak pengajuan TTD klien (`/pengajuan`), meninjau/menolak/tanda tangan/mencabut kontrak yang ia tangani |
| `admin` | Akun pertama diisi manual di database | Mengatur peran akun di `/admin`. Tidak bisa melihat isi kontrak atau pengajuan dokumen, dan tidak dapat melakukan TTD |

Pengacara tidak boleh menangani pengajuannya sendiri.

## 3. Kriptografi

- **Kunci per pengguna:** RSA-2048. Dibuat saat pertama kali mau tanda tangan.
- **PIN 6 angka:** kunci privat dienkripsi AES-256-GCM dengan kunci turunan `scrypt(PIN + KEY_PEPPER, salt)`. `KEY_PEPPER` adalah rahasia server, supaya bocornya database saja tidak cukup untuk menebak PIN.
- **Parameter scrypt:** `N=2^17, r=8, p=1, maxmem=256 MB`.
- **Salah PIN 5 kali:** dikunci 15 menit (dicatat di database).
- **Lupa PIN:** buat pasangan kunci baru. Kunci publik lama disimpan agar dokumen lama tetap bisa diverifikasi.
- **Hash:** SHA3-256 untuk dokumen baru.
- **Signature:** RSA PKCS#1 v1.5 + SHA3-256 atas payload dengan urutan tetap: ID dokumen, hash, user ID, nama, peran, keputusan, waktu.
- **Dokumen lama:** tetap diverifikasi dengan SHA-256 dan kunci publik server (`sig_version = 1`). Jangan hapus kunci server.

**Keterbatasan:** kunci privat terenkripsi disimpan di server dan PIN diproses di server, jadi belum anti-penyangkalan penuh.

## 4. TTD PDF Umum & Pengajuan Lewat Pengacara

**Alur untuk `pengacara` (TTD langsung):**
1. Unggah PDF di `/tanda-tangan`. Ditolak bila sudah pernah ditandatangani VERITAS (lihat di bawah).
2. Pratinjau, pilih halaman, geser kotak stempel.
3. Masukkan PIN 6 angka.
4. Server menempel stempel (QR, nama, tanggal, ID), menyisipkan penanda `VERITAS:<ID>` di metadata (keywords), menghitung hash, lalu menandatangani.
5. Unduh hasil. File TTD langsung **tidak disimpan** di server.

**Alur untuk `klien` (wajib memilih pengacara):**
1. Unggah PDF di `/tanda-tangan` dan atur posisi stempel.
2. Pilih pengacara dari **kartu profil pengacara** (`lawyer_profiles`).
3. Masukkan PIN 6 angka → file asli disimpan dengan status `MENUNGGU` (`AJUKAN_TTD:<lawyerId>`). Selama masih `MENUNGGU`, klien boleh membatalkan → `DIBATALKAN`.
4. Pengacara membuka `/pengajuan/[id]`, meninjau PDF asli, lalu memilih **Setuju** (PIN, menempel stempel dua nama + menerbitkan PDF final → `DISETUJUI`, dan dicatat ke `documents` dengan pemilik `klien` dan `request_id` terisi) atau **Tolak** (alasan minimal 5 karakter → `DITOLAK`).
5. Klien mengunduh PDF final dari `/pengajuan/[id]` dan dapat mencabutnya lewat `/riwayat`.

**Posisi stempel:** dikirim sebagai nomor halaman + rasio x/y dari kiri atas. Server mengubahnya ke koordinat PDF (titik nol kiri bawah), memperhitungkan rotasi halaman, menjaga stempel tetap di dalam halaman, dan menyaring karakter non-WinAnsi via `font.getCharacterSet()`. Ukuran stempel tetap agar QR bisa discan.

**Anti-dobel:** tolak bila (a) hash file cocok dengan dokumen tersimpan (SHA-256 lama atau SHA3-256), (b) ada penanda `VERITAS:` di metadata, atau (c) untuk pengajuan klien, hash PDF asli yang sama masih berstatus `MENUNGGU`. Penanda bisa hilang bila file di-print ulang ke PDF, jadi ini bukan jaminan mutlak.

## 5. Kontrak Jasa Hukum

| Langkah | Pelaku | Status sesudahnya |
|---|---|---|
| Isi form (nama, jenis layanan, uraian perkara) dan pilih pengacara | Klien | `DIAJUKAN` |
| Tinjau, isi biaya dan masa berlaku, sistem membuat PDF draf | Pengacara | `MENUNGGU_KLIEN` |
| Baca draf, tanda tangan dengan PIN | Klien | `MENUNGGU_PENGACARA` |
| Tanda tangan dengan PIN, PDF final ber-QR terbit | Pengacara | `FINAL` |

- Pengacara (saat meninjau) atau klien (saat membaca draf) boleh menolak dengan alasan → `DITOLAK`. Pengajuan ditutup, buat baru.
- Kontrak `FINAL` bisa dibatalkan oleh pengacara yang menangani, dengan alasan → `DICABUT`.
- Isi kontrak memakai satu templat, data palsu, berlabel "contoh untuk tugas kuliah".
- Posisi TTD kontrak tetap (tidak digeser).
- Klien menandatangani **hash draf**. Pengacara menandatangani **hash draf dan hash final**, sehingga keduanya terlindungi.
- PDF draf dan final kontrak **disimpan di database**, karena dua orang harus membuka file yang sama. Hanya klien dan pengacara terkait yang bisa membukanya.

## 6. Cek Keaslian (publik)

Scan QR atau masukkan ID, lalu unggah PDF. Server menghitung hash sesuai `hash_alg`, memverifikasi signature dengan kunci publik penanda tangan (untuk kontrak: keduanya), lalu cek status.

Hasil: `ASLI`, `DIUBAH`, `TIDAK_DITEMUKAN`, `DICABUT`.

Publik hanya melihat status, nama, peran, dan waktu TTD. **Email, uraian perkara, dan biaya tidak ditampilkan.** QR berisi link verifikasi + ID.

## 7. Database

Perubahan hanya **menambah** (aman untuk versi yang sedang online).

| Tabel | Kolom |
|---|---|
| `profiles` (baru) | `user_id`, `full_name`, `email`, `role` (default `klien`), `created_at` |
| `user_keys` (baru) | `key_id`, `user_id`, `public_key_pem`, `encrypted_private_key`, `salt`, `iv`, `auth_tag`, `active`, `failed_attempts`, `locked_until`, `created_at` |
| `documents` (tambah) | `hash_alg` (default `sha256`), `sig_version` (default `1`), `signed_payload`, `contract_id`, `request_id`, `revoke_reason` |
| `contracts` (baru) | `id`, `client_id`, `lawyer_id`, `client_name`, `service_type`, `description`, `fee`, `valid_until`, `status`, `draft_pdf`, `draft_hash`, `final_pdf`, `final_hash`, `reason`, `created_at` |
| `contract_signatures` (baru) | `id`, `contract_id`, `user_id`, `role`, `signer_name`, `key_id`, `signed_payload`, `signature`, `signed_at` |
| `audit_logs` (baru) | `id`, `contract_id`, `actor_id`, `action`, `note`, `created_at` |
| `lawyer_profiles` (baru) | `user_id`, `photo`, `specialties`, `experience_years`, `bio`, `office`, `city`, `rate`, `updated_at` |
| `sign_requests` (baru) | `id`, `client_id`, `lawyer_id`, `client_name`, `lawyer_name`, `file_name`, `status`, `page_number`, `x_ratio`, `y_ratio`, `original_pdf`, `original_hash`, `final_pdf`, `final_hash`, `client_key_id`, `client_payload`, `client_signature`, `client_signed_at`, `lawyer_key_id`, `lawyer_payload`, `lawyer_signature`, `lawyer_signed_at`, `reason`, `created_at` |

PDF final kontrak dicatat di `documents` (pemilik: pengacara, `contract_id` terisi), dan PDF final pengajuan TTD klien dicatat di `documents` (pemilik: klien, `request_id` terisi) supaya verifikasi dan anti-dobel memakai jalur yang sama. RLS aktif di semua tabel tanpa policy publik.

## 8. Halaman

| Rute | Akses |
|---|---|
| `/`, `/verifikasi`, `/verifikasi/[id]`, `/masuk` | Publik |
| `/tanda-tangan` | Klien (ajukan ke pengacara) & Pengacara (TTD langsung) |
| `/riwayat`, `/pin` | Login |
| `/pengajuan`, `/pengajuan/[id]` | Klien pengaju & pengacara aktif terkait |
| `/profil-pengacara` | Pengacara |
| `/kontrak` (daftar sesuai peran), `/kontrak/[id]` | Klien dan pengacara terkait |
| `/kontrak/baru` | Klien |
| `/admin` (daftar akun + pilihan peran) | Admin |

## 9. Environment Variables

```
DATABASE_URL=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
NEXT_PUBLIC_BASE_URL=
SIGNING_PRIVATE_KEY=     # kunci server lama
SIGNING_PUBLIC_KEY=      # wajib untuk verifikasi dokumen lama
SIGNING_KEY_ID=k1
KEY_PEPPER=              # baru: string acak panjang, jangan di-commit, simpan cadangannya
```

## 10. Keamanan

- Semua API cek login, peran, dan kepemilikan di server; endpoint pengubah data juga cek `Origin`.
- PIN tidak pernah disimpan atau ditulis ke log.
- Validasi `zod`, magic bytes `%PDF-`, rate limit, query berparameter, `timingSafeEqual`.

## 11. Definisi Selesai

- Posisi stempel sesuai pratinjau, dan file yang sudah ber-TTD ditolak.
- Kontrak berjalan dari pengajuan sampai `FINAL` dengan tiga akun (admin, pengacara, klien).
- PDF final → `ASLI`; diedit → `DIUBAH`; dicabut → `DICABUT`.
- Dokumen lama tetap `ASLI`.
- Akun lain tidak bisa membuka kontrak orang.

## 12. Di Luar Cakupan

Notifikasi email, unggah lampiran, revisi pengajuan, signature di dalam QR, TSA, PAdES, APK native.

## 13. Menjalankan Lokal

```bash
npm install
cp .env.example .env.local   # isi semua nilai
npm run dev
```
