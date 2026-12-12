# Fitur Baru VERITAS: Profil Pengacara & TTD Klien Lewat Pengacara

Dokumen perintah untuk agen AI. Perubahan konsep ini **sudah disetujui pemilik proyek**.

## 0. Aturan kerja

1. Baca `README.md`, `ALUR_PENGERJAAN.md`, `AGENTS.md`, dan file ini sampai habis.
2. Versi Next.js di proyek ini berbeda dari pengetahuan umum. Baca `node_modules/next/dist/docs/` sebelum menulis kode.
3. Kerjakan di branch `revisi-hukum`. Jika folder belum punya `.git`: `git init`, commit kondisi sekarang sebagai titik awal, lalu buat branch itu. Periksa `git status` sebelum commit pertama agar tidak ada file rahasia ikut. Jangan push, jangan merge ke `main`, jangan deploy.
4. Database dipakai bersama produksi: perubahan **hanya menambah**, tidak menghapus atau mengubah kolom lama.
5. `.env.local` disiapkan pemilik proyek. Jangan menampilkan isinya di chat atau log, jangan pakai file env lain, jangan commit rahasia apa pun.
6. Tambahkan fase di bawah ke `ALUR_PENGERJAAN.md`, centang tiap butir saat selesai, dan berhenti melapor di akhir tiap fase.
7. Jika ada yang bertentangan atau tidak jelas, tanyakan. Jangan menebak.

## 1. Keputusan

| Hal | Keputusan |
|---|---|
| Peran pengacara pada file klien | Meninjau, lalu **ikut tanda tangan** atau menolak |
| Wajib pilih pengacara? | **Wajib** untuk akun `klien`. Akun `pengacara` tetap bisa TTD sendiri seperti sekarang |
| Isi profil pengacara | Nama (dari akun), foto, bidang keahlian, pengalaman, bio, kantor, kota, tarif |
| Pengisi profil | Pengacara sendiri |
| Modul `/kontrak` | Tidak berubah |

## 2. Alur

1. Klien unggah PDF di `/tanda-tangan` dan mengatur posisi stempel.
2. Klien memilih pengacara dari **kartu profil**.
3. Klien memasukkan PIN. File disimpan, status `MENUNGGU`. Belum ada PDF bertanda tangan.
4. Pengacara membuka `/pengajuan`, melihat file, lalu:
   - **Setuju** (PIN) → stempel ditempel, PDF final terbit, status `DISETUJUI`.
   - **Tolak** (alasan minimal 5 karakter) → status `DITOLAK`.
5. Selama `MENUNGGU`, klien boleh membatalkan → `DIBATALKAN`.
6. Klien mengunduh PDF final. Verifikasi publik menampilkan dua penanda tangan.

## 3. Database (tambahkan ke `db/schema.sql`)

```sql
create table if not exists public.lawyer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  photo text,                       -- data URL, sudah diperkecil
  specialties text not null default '',
  experience_years integer check (experience_years between 0 and 70),
  bio text not null default '',
  office text not null default '',
  city text not null default '',
  rate text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.sign_requests (
  id text primary key,              -- sekaligus ID dokumen publik
  client_id uuid not null references auth.users(id),
  lawyer_id uuid not null references auth.users(id),
  client_name text not null,
  lawyer_name text not null,
  file_name text not null,
  status text not null default 'MENUNGGU'
    check (status in ('MENUNGGU','DISETUJUI','DITOLAK','DIBATALKAN')),
  page_number integer,
  x_ratio double precision,
  y_ratio double precision,
  original_pdf bytea not null,
  original_hash text not null,
  final_pdf bytea,
  final_hash text,
  client_key_id text not null,
  client_payload text not null,
  client_signature text not null,
  client_signed_at timestamptz not null,
  lawyer_key_id text,
  lawyer_payload text,
  lawyer_signature text,
  lawyer_signed_at timestamptz,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists idx_sign_requests_client_id on public.sign_requests(client_id);
create index if not exists idx_sign_requests_lawyer_id on public.sign_requests(lawyer_id);

alter table public.documents add column if not exists request_id text;
alter table public.lawyer_profiles enable row level security;
alter table public.sign_requests enable row level security;
```

Tanpa policy publik, sama seperti tabel lain. SQL ini dijalankan pemilik proyek di SQL Editor Supabase. Berikan potongan SQL barunya kepada pemilik, **jangan** jalankan lewat `DATABASE_URL`, dan tunggu kabar sebelum menguji.

## 4. Kriptografi

Pakai fungsi yang sudah ada: `buildSignedPayload`, `signPayloadSha3`, `verifyPayloadSha3`, `sha3_256Hex`, `unlockUserPrivateKey`.

| Penanda tangan | `docHash` | `role` | `decision` |
|---|---|---|---|
| Klien (saat mengajukan) | hash PDF asli | `klien` | `AJUKAN_TTD:<lawyerId>` |
| Pengacara (saat setuju) | `<hash asli>:<hash final>` | `pengacara` | `SETUJU_TTD` |

Saat disetujui, catat juga ke `documents`: `id` = `request_id` = ID pengajuan, `user_id` = klien, `doc_hash` = hash final, `signature`, `signed_payload`, `key_id` milik klien, `hash_alg = 'sha3-256'`, `sig_version = 2`. Update `sign_requests` dan insert `documents` dalam **satu transaksi**, hanya jika status masih `MENUNGGU`.

**Wajib saat memeriksa tanda tangan** (sebelum menyetujui, dan di `/api/verify`):

- Signature sah dengan kunci publik, dan kunci itu milik `user_id` yang tercatat.
- **Isi payload cocok dengan data sekarang:** ID, hash, user ID, nama, peran, keputusan. Mengecek signature saja tidak cukup, karena hash di database bisa diganti tanpa membuat signature gagal.
- Hash asli dihitung ulang dari `original_pdf`, bukan dipercaya dari kolom.

## 5. API

| Endpoint | Akses | Fungsi |
|---|---|---|
| `GET /api/lawyers` | login, bukan admin | Daftar akun berperan `pengacara` beserta profil (perluas yang ada) |
| `GET`, `PUT /api/lawyer-profile` | pengacara | Baca dan simpan profil sendiri |
| `GET /api/requests` | login, bukan admin | Pengajuan milik atau untuk pengguna |
| `POST /api/requests` | klien | Ajukan: `file`, `lawyerId`, `pageNumber`, `xRatio`, `yRatio`, `pin` |
| `GET /api/requests/[id]` | peserta | Detail dan profil pengacara |
| `GET /api/requests/[id]/pdf?type=original\|final` | peserta | Unduh |
| `POST /api/requests/[id]/decision` | peserta | `approve` (pengacara), `reject` (pengacara), `cancel` (klien) |

Aturan:

- `POST /api/sign` **hanya untuk peran `pengacara`**. `klien` dan `admin` ditolak di server (403). Menyembunyikan tombol saja tidak cukup.
- Peran selalu dicek dari tabel `profiles`. Pengacara yang perannya sudah dicabut tidak boleh membuka atau menyetujui.
- Peserta hanya klien pemilik dan pengacara yang dipilih. Untuk orang lain jawab 404.
- Endpoint pengubah data: cek `Origin` (`isSameOrigin`), validasi `zod`, rate limit.
- Saat mengajukan: cek magic bytes `%PDF-`, batas 4 MB, anti-dobel (hash dan penanda `VERITAS:`), dan tolak bila file yang sama masih `MENUNGGU`.
- Saat mengajukan, **uji tempel stempel dulu** tanpa menyimpan hasilnya, supaya PDF terkunci atau rusak ketahuan oleh klien, bukan oleh pengacara.

## 6. Stempel

Ukuran kotak tetap seperti sekarang (`src/lib/pdf.ts`). Untuk dokumen yang disetujui, isinya: QR, judul, `Klien: <nama>`, `Pengacara: <nama>`, `ID`, `Disetujui: <waktu> WIB`. Tambahkan sebagai opsi di `stampPdfWithQr` tanpa mengubah stempel lama.

Font standar PDF tidak mengenal karakter seperti `Đ` atau huruf Mandarin dan akan error. Ganti karakter yang tidak didukung (cek dengan `font.getCharacterSet()`).

## 7. Halaman

- **`/profil-pengacara`** (baru, pengacara): form profil. Foto diperkecil di browser (sekitar 320×320 JPEG) sebelum dikirim. Server memeriksa tipe lewat isi byte (JPG/PNG/WEBP) dan membatasi ukuran.
- **`/tanda-tangan`**: untuk klien, tampilkan kartu pengacara setelah file diunggah. Tombol menjadi "Ajukan ke Pengacara", lalu arahkan ke `/pengajuan/[id]`. Jika belum ada pengacara, tampilkan pesan yang jelas.
- **Kartu pengacara**: foto (atau inisial), nama, bidang, pengalaman, kota, tarif, bio yang bisa dibuka. Bisa dipilih dengan keyboard. Profil kosong diberi keterangan "Profil belum dilengkapi".
- **`/pengajuan`** (baru): daftar dengan status. Klien melihat miliknya, pengacara melihat yang masuk.
- **`/pengajuan/[id]`** (baru): detail, unduh file, tombol sesuai peran dan status.
- **Navbar**: menu "Pengajuan" untuk klien dan pengacara, "Profil Saya" untuk pengacara. Pastikan menu tidak berdesakan di layar sedang.
- **`src/proxy.ts`**: lindungi `/pengajuan` dan `/profil-pengacara`.
- **Verifikasi** (`/api/verify`, `/api/document/[id]`, `ResultCard.tsx`): tampilkan dua penanda tangan. Judul "Penanda Tangan Kontrak" dibuat umum. Email tidak pernah ditampilkan.

Ikuti desain VERITAS yang sudah ada. Semua teks bahasa Indonesia.

## 8. Fase

### Fase 18: Database, kripto, API
- [ ] Skema bagian 3, fungsi database dengan query berparameter
- [ ] API bagian 5 dan pemblokiran `/api/sign` untuk klien
- [ ] Stempel dua nama dan verifikasi bagian 4

### Fase 19: Halaman
- [ ] Semua halaman bagian 7, tampil baik di HP (375px)

### Fase 20: Uji dan dokumentasi
- [ ] Klien → pilih pengacara → pengacara setuju → unduh → verifikasi **ASLI**
- [ ] PDF final diedit → **DIUBAH**; dicabut dari Riwayat klien → **DICABUT**
- [ ] Hash di `documents` diganti manual (data uji) → **tidak** boleh ASLI
- [ ] Tolak dan batalkan berjalan; keputusan kedua pada pengajuan yang sama ditolak
- [ ] Klien dan admin memanggil `/api/sign` → 403
- [ ] Akun lain tidak bisa membuka pengajuan atau mengunduh PDF-nya
- [ ] PIN salah ditolak; dokumen lama `RHQGBIXD99` tetap ASLI
- [ ] `npm run lint` dan `npm run build` bersih
- [ ] Perbarui `README.md` (peran, alur, database, halaman) dan `DOKUMENTASI_PROYEK.md`
