# Panduan Pengujian VERITAS (Untuk Pemegang Akun Supabase)

Panduan ini ditulis langkah demi langkah dengan bahasa sederhana agar mudah diikuti tanpa latar belakang pemrograman.

> **ATURAN KEAMANAN PENTING (WAJIB DIBACA DULU)**
> 1. **Jangan pernah mengubah atau menghapus data milik pengguna lain**, termasuk dokumen lama **`RHQGBIXD99`**.
> 2. **Setiap perintah `UPDATE` atau `DELETE` harus selalu memakai `WHERE`** pada ID uji atau email akun uji milik Anda sendiri. Jangan pernah menjalankan `DELETE` atau `TRUNCATE` tanpa `WHERE`.
> 3. **Jangan pernah mengirim, menyalin, atau memotret isi file `.env.local`** ke chat atau pihak mana pun (berisi kata sandi database dan kunci rahasia).

---

## 1. Buat Cadangan (Backup) CSV Tabel Penting

Sebelum mengubah struktur database, simpan cadangan data yang sudah ada terlebih dahulu.

### Langkah klik demi klik:
1. Buka situs **Supabase** dan masuk ke proyek VERITAS yang aktif.
2. Di menu sebelah kiri, klik **SQL Editor**.
3. Klik tombol **+ New query** (atau **New query**).
4. Untuk **setiap tabel** di bawah ini, tempelkan satu query ke kotak editor, klik tombol **Run** (atau tekan `Ctrl + Enter`), lalu pada bagian hasil tabel di bawah klik tombol **Export** → **Download CSV** (simpan di folder aman di komputer Anda):

**a. Tabel `documents`:**
```sql
SELECT * FROM public.documents ORDER BY created_at DESC;
```

**b. Tabel `user_keys`:**
```sql
SELECT * FROM public.user_keys ORDER BY created_at DESC;
```

**c. Tabel `profiles`:**
```sql
SELECT * FROM public.profiles ORDER BY created_at ASC;
```

**d. Tabel `contracts`:**
```sql
SELECT * FROM public.contracts ORDER BY created_at DESC;
```

**e. Tabel `contract_signatures`:**
```sql
SELECT * FROM public.contract_signatures ORDER BY signed_at ASC;
```

Pastikan kelima file `.csv` sudah tersimpan di komputer Anda sebelum lanjut ke langkah berikutnya.

---

## 2. Jalankan SQL Baru di SQL Editor Supabase

Perubahan ini **hanya menambah** tabel dan kolom baru, tidak menghapus data lama.

### Langkah klik demi klik:
1. Masih di **SQL Editor** Supabase, klik **+ New query**.
2. Salin seluruh potongan SQL berikut lalu tempel ke editor:

```sql
-- Tabel profil publik pengacara
create table if not exists public.lawyer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  photo text,
  specialties text not null default '',
  experience_years integer check (experience_years between 0 and 70),
  bio text not null default '',
  office text not null default '',
  city text not null default '',
  rate text not null default '',
  updated_at timestamptz not null default now()
);

-- Tabel pengajuan tanda tangan klien lewat pengacara
create table if not exists public.sign_requests (
  id text primary key,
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

-- Tambah kolom request_id pada tabel documents
alter table public.documents add column if not exists request_id text;

-- Aktifkan Row Level Security (RLS) tanpa policy publik
alter table public.lawyer_profiles enable row level security;
alter table public.sign_requests enable row level security;
```

3. Klik tombol **Run**. Pastikan muncul pesan **Success** (tidak ada pesan merah).
4. **Cara memastikan berhasil:** buka query baru lagi lalu jalankan:
```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('lawyer_profiles', 'sign_requests')
ORDER BY table_name;
```
   Pastikan hasilnya menampilkan 2 baris: `lawyer_profiles` dan `sign_requests`.
   Lalu cek kolom `request_id` dan RLS:
```sql
SELECT column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'documents'
  AND column_name = 'request_id';
```
   Pastikan muncul 1 baris bertuliskan `request_id`.

---

## 3. Menyiapkan `.env.local` dan Menjalankan Aplikasi di Komputer Lokal

1. Pastikan Anda berada di folder proyek `DigitalSignature` pada branch **`revisi-hukum`**.
2. Buat atau periksa file bernama `.env.local` di folder utama proyek (sejajar dengan `package.json`). Pastikan semua nama variabel berikut terisi nilainya (jangan pernah bagikan isinya ke orang lain):
   - `DATABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `NEXT_PUBLIC_BASE_URL=http://localhost:3000`
   - `SIGNING_PRIVATE_KEY`
   - `SIGNING_PUBLIC_KEY`
   - `SIGNING_KEY_ID`
   - `KEY_PEPPER`
3. Pastikan khusus untuk uji di komputer lokal, `NEXT_PUBLIC_BASE_URL` bernilai:
   ```
   NEXT_PUBLIC_BASE_URL=http://localhost:3000
   ```
4. Buka terminal (Command Prompt / PowerShell / Terminal VS Code) di folder proyek, lalu jalankan satu per satu:
   ```bash
   npm install
   npm run dev
   ```
5. Tunggu sampai muncul keterangan `Ready` di `http://localhost:3000`, lalu buka `http://localhost:3000` di browser.

---

## 4. Menyiapkan Tiga Akun Google Uji (Klien, Pengacara, Admin)

Siapkan 3 akun Google milik Anda sendiri (misal memakai profil Chrome berbeda atau jendela penyamaran/Incognito agar tidak tertukar):
- **Akun A** → akan dijadikan **Admin**
- **Akun B** → akan dijadikan **Pengacara**
- **Akun C** → tetap sebagai **Klien** *(dan opsional Akun D atau pakai Akun A/lainnya untuk menguji akun luar)*

### Langkah menyiapkan:
1. **Login awal:** Buka `http://localhost:3000/masuk`, lalu login satu kali menggunakan masing-masing akun (**Akun A**, **Akun B**, **Akun C**). Ini agar ketiga akun otomatis tercatat di tabel `public.profiles`.
2. **Jadikan Akun A sebagai `admin` lewat SQL Editor Supabase:**
   Buka **SQL Editor** di Supabase, ganti `EMAIL_AKUN_A@gmail.com` dengan email Akun A Anda, lalu klik **Run**:
   ```sql
   UPDATE public.profiles
   SET role = 'admin'
   WHERE email = 'EMAIL_AKUN_A@gmail.com';
   ```
   Cek hasilnya:
   ```sql
   SELECT email, role FROM public.profiles WHERE email = 'EMAIL_AKUN_A@gmail.com';
   ```
   Pastikan `role` bernilai `admin`.
3. **Jadikan Akun B sebagai `pengacara` lewat halaman `/admin`:**
   - Buka browser **Akun A (admin)**, buka `http://localhost:3000/admin`.
   - Cari **Akun B**, ubah perannya dari `klien` menjadi **`pengacara`**, lalu simpan.
   - Pastikan **Akun C** tetap **`klien`**.
4. **Buat PIN 6 angka di `/pin`:**
   - Pada browser **Akun B (pengacara)**, buka `http://localhost:3000/pin` dan buat PIN 6 angka (misal `123456`).
   - Pada browser **Akun C (klien)**, buka `http://localhost:3000/pin` dan buat PIN 6 angka (misal `654321`).

---

## 5. Daftar Uji Lengkap (Centang Hasilnya Satu Per Satu)

> **Catatan:** Siapkan 2 file contoh di komputer Anda:
> - `contoh.pdf` (PDF biasa berukuran di bawah 4 MB, belum pernah ditandatangani VERITAS)
> - `besar.pdf` (PDF berukuran lebih dari 4 MB)
> - `palsu.pdf` (file `.txt` atau gambar biasa yang diganti namanya menjadi `palsu.pdf`)
> - `foto.jpg` (gambar foto asli) dan `foto-palsu.jpg` (file teks/PDF yang diganti ekstensinya menjadi `.jpg`)

| No | Akun Uji | Halaman / Langkah | Hasil yang Diharapkan |
|---|---|---|---|
| 1 | **Akun B (Pengacara)** | Buka `/profil-pengacara`, unggah `foto.jpg`, isi bidang keahlian, pengalaman, kantor, kota, tarif, bio, lalu klik **Simpan Profil Pengacara**. | Berhasil tersimpan tanpa error; pesan sukses muncul. |
| 2 | **Akun C (Klien)** & **Akun A (Admin)** | Buka `/profil-pengacara` di browser. *(Opsional di DevTools Console: jalankan `fetch('/api/lawyer-profile').then(r=>console.log(r.status))`)* | Tampil pesan khusus pengacara (API menjawab status `403`). |
| 3 | **Akun B (Pengacara)** | Di `/profil-pengacara`, coba unggah `foto-palsu.jpg` atau kirim data foto palsu ke `/api/lawyer-profile`. | Ditolak browser/server (foto palsu tidak boleh tersimpan). |
| 4 | **Akun C (Klien)** | Buka `/tanda-tangan`, unggah `besar.pdf` (> 4 MB), lalu unggah `palsu.pdf` (non-PDF). | Keduanya ditolak dengan pesan error yang jelas. |
| 5 | **Akun C (Klien)** | Di `/tanda-tangan`, unggah `contoh.pdf`, geser kotak stempel, cek kartu pengacara (terlihat foto/info Akun B), coba pilih kartu pakai tombol `Tab` + `Spasi`, masukkan **PIN salah** (misal `000000`), klik **Ajukan ke Pengacara**. | Ditolak dengan pesan PIN salah dan sisa percobaan berkurang. *(Jangan sampai salah 5x agar tidak terkunci 15 menit saat uji).* |
| 6 | **Akun C (Klien)** | Masih di `/tanda-tangan` dengan `contoh.pdf` dan pengacara **Akun B**, masukkan **PIN benar** Akun C, lalu klik **Ajukan ke Pengacara**. | Diarahkan ke `/pengajuan/<ID_UJI_1>` dengan status **`MENUNGGU`**. Catat **`ID_UJI_1`** ini! |
| 7 | **Akun C (Klien)** | Buka `/tanda-tangan` lagi, unggah file `contoh.pdf` **yang sama persis** saat pengajuan tadi masih `MENUNGGU`, lalu kirim ke pengacara. | Ditolak dengan pesan bahwa dokumen yang sama masih berstatus `MENUNGGU`. |
| 8 | **Akun C (Klien)** | Uji API `/api/requests` jika memilih diri sendiri atau akun non-pengacara (bisa lewat DevTools Console browser Akun C): kirim `FormData` ke `/api/requests` dengan `lawyerId` milik Akun C sendiri atau Akun A. | Ditolak server (`400`, bukan `201`). |
| 9 | **Akun C (Klien)** & **Akun A (Admin)** | Uji memanggil `/api/sign` langsung dari DevTools Console browser masing-masing:<br>`const fd = new FormData(); fd.append('pin','654321'); fetch('/api/sign',{method:'POST',body:fd}).then(r=>console.log('status:', r.status))` | Baik Klien maupun Admin harus mendapat status **`403`**. |
| 10 | **Akun B (Pengacara)** | Buka `/tanda-tangan`, unggah PDF uji lain, masukkan PIN Akun B, klik **Selesaikan & Tandatangani Dokumen**. | Berhasil (`200`), PDF bertanda tangan terunduh langsung. *(Catat ID dokumen ini sebagai `ID_TTD_PENGACARA` untuk dihapus nanti).* |
| 11 | **Akun B (Pengacara)** | Buka `/pengajuan`, buka **`ID_UJI_1`**, coba klik **Tolak** dengan alasan kurang dari 5 karakter (misal `abc`). | Tombol nonaktif / server menolak alasan kurang dari 5 karakter. |
| 12 | **Akun B (Pengacara)** | Pada **`ID_UJI_1`**, masukkan PIN benar Akun B, klik **Setuju & Terbitkan PDF Final**. | Status berubah menjadi **`DISETUJUI`**. Klik **Unduh PDF Final Bertanda Tangan** (`hasil-final.pdf`). |
| 13 | **Akun B / C** | Coba kirim keputusan kedua pada **`ID_UJI_1`** yang sudah `DISETUJUI` (lewat DevTools Console):<br>`fetch('/api/requests/ID_UJI_1/decision',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reject',reason:'coba lagi'})}).then(r=>console.log(r.status))` | Ditolak server (status **`409`**). |
| 14 | **Akun A (Admin)** atau akun lain di luar pengajuan | Buka `/pengajuan/ID_UJI_1` dan coba unduh `/api/requests/ID_UJI_1/pdf?type=original` dari browser akun lain yang bukan klien/pengacara terkait. | Tidak bisa dibuka; untuk akun luar non-admin API `/api/requests/ID_UJI_1` mengembalikan **`404`**. |
| 15 | **Publik (tanpa login / Incognito)** | Buka `/verifikasi/ID_UJI_1` (atau scan QR di `hasil-final.pdf`), unggah `hasil-final.pdf`. | Hasil **`ASLI`**, menampilkan dua penanda tangan (`klien` & `pengacara`) **tanpa email**. |
| 16 | **SQL Editor Supabase** | Ubah `doc_hash` **HANYA pada baris `ID_UJI_1`** di tabel `documents` menjadi nilai palsu (catatkan dulu nilai aslinya!):<br>`SELECT doc_hash FROM public.documents WHERE id = 'ID_UJI_1';`<br>Lalu:<br>`UPDATE public.documents SET doc_hash = repeat('a', 64) WHERE id = 'ID_UJI_1';`<br>Setelah itu unggah `hasil-final.pdf` di `/verifikasi/ID_UJI_1`. | Hasil **TIDAK BOLEH `ASLI`** (harus **`DIUBAH`**). **Segera kembalikan** `doc_hash` aslinya setelah uji:<br>`UPDATE public.documents SET doc_hash = '<HASH_ASLI_TADI>' WHERE id = 'ID_UJI_1';` |
| 17 | **Publik** | Buka `hasil-final.pdf` di editor PDF atau Save As / Print to PDF menjadi `hasil-diedit.pdf`, lalu unggah di `/verifikasi/ID_UJI_1`. | Hasil **`DIUBAH`**. |
| 18 | **Akun C (Klien)** → lalu **Publik** | Buka `/riwayat` dengan Akun C, klik **Cabut** pada **`ID_UJI_1`**. Setelah itu cek lagi `hasil-final.pdf` di `/verifikasi/ID_UJI_1`. | Verifikasi berubah menjadi **`DICABUT`**. |
| 19 | **Akun C (Klien)** & **Akun B (Pengacara)** | Buat pengajuan baru **`ID_UJI_2`** (oleh Akun C), lalu Akun C klik **Batalkan Pengajuan**. Buat lagi **`ID_UJI_3`** (oleh Akun C), lalu Akun B klik **Tolak Pengajuan** (alasan ≥ 5 karakter). | `ID_UJI_2` menjadi **`DIBATALKAN`**; `ID_UJI_3` menjadi **`DITOLAK`** beserta alasan tampil. |
| 20 | **Akun A (Admin)** → **Akun B (Pengacara)** | Buat pengajuan **`ID_UJI_4`** dari Akun C ke Akun B (`MENUNGGU`). Lalu di `/admin` (Akun A), turunkan peran Akun B menjadi **`klien`**. Sekarang dengan **Akun B**, buka `/pengajuan/ID_UJI_4` dan coba buka PDF atau menyetujuinya. | Akun B **tidak bisa** membuka atau menyetujui `ID_UJI_4` (`403` / halaman akses ditolak). *(Setelah selesai, kembalikan peran Akun B ke `pengacara` jika masih ingin dipakai).* |
| 21 | **Publik** *(HANYA BACA)* | Buka `/verifikasi/RHQGBIXD99` dan unggah PDF asli `RHQGBIXD99` (jika ada), atau cek halaman info `/verifikasi/RHQGBIXD99`. | Status dokumen lama `RHQGBIXD99` tetap **`ASLI`** / **`valid`** dan tidak terpengaruh perubahan tabel baru. |

---

## 6. Menghapus Data Uji Setelah Pengujian Selesai

Setelah semua langkah di atas selesai dicatat, hapus **HANYA** data uji yang Anda buat selama tes menggunakan ID uji dan `user_id` akun uji Anda.

1. Cek dulu ID pengajuan dan dokumen yang dibuat selama tes agar tidak salah hapus:
   ```sql
   SELECT id, client_name, lawyer_name, status, created_at
   FROM public.sign_requests
   WHERE id IN ('ID_UJI_1', 'ID_UJI_2', 'ID_UJI_3', 'ID_UJI_4');

   SELECT id, file_name, status, request_id, created_at
   FROM public.documents
   WHERE id IN ('ID_UJI_1', 'ID_TTD_PENGACARA');
   ```
2. Jika daftar di atas sudah benar 100% hanya berisi ID uji Anda, jalankan penghapusan berikut (ganti ID uji dan email pengacara uji sesuai punya Anda):
   ```sql
   DELETE FROM public.documents
   WHERE id IN ('ID_UJI_1', 'ID_TTD_PENGACARA');

   DELETE FROM public.sign_requests
   WHERE id IN ('ID_UJI_1', 'ID_UJI_2', 'ID_UJI_3', 'ID_UJI_4');

   DELETE FROM public.lawyer_profiles
   WHERE user_id = (
     SELECT user_id FROM public.profiles WHERE email = 'EMAIL_PENGACARA_UJI@gmail.com'
   );
   ```
3. Catat daftar semua ID yang dihapus untuk dilaporkan.

---

## 7. Cara Melapor Hasil Uji

Balas laporan dengan format tabel sederhana seperti ini agar mudah ditindaklanjuti:

| Nomor Uji | Status (Lolos / Gagal) | Pesan Galat / Catatan (jika gagal) |
|---|---|---|
| 1 | Lolos / Gagal | ... |
| 2 | ... | ... |
| ... | ... | ... |

Sertakan juga:
- Daftar **ID uji yang sudah dihapus** di langkah 6.
- Pastikan Anda **tidak** melampirkan isi `.env.local`.

---

## 8. Pengingat Pengaman

- **Jangan ubah atau hapus** baris di `documents`, `profiles`, `contracts`, atau `user_keys` milik pengguna lain.
- **Jangan ubah** dokumen lama `RHQGBIXD99`.
- **Jangan kirim** isi `.env.local`, password database, `KEY_PEPPER`, atau kunci privat ke siapa pun.

---

## 9. Langkah Rilis ke Produksi (Hanya Jika Semua Uji Sudah Lolos)

Lakukan langkah ini **hanya setelah** semua uji di atas dinyatakan lolos dan disetujui pemilik proyek:

1. Buka dasbor **Vercel** → pilih proyek VERITAS → **Settings** → **Environment Variables**.
2. Tambahkan variabel baru:
   - **Name:** `KEY_PEPPER`
   - **Value:** isi sama persis dengan nilai `KEY_PEPPER` di file `.env.local` (lingkungan **Production**).
3. Pastikan `NEXT_PUBLIC_BASE_URL` di Vercel bernilai `https://digitalsignature-alma6.vercel.app` (bukan `localhost`).
4. Gabungkan (*merge*) branch `revisi-hukum` ke `main` dan `push` ke GitHub agar Vercel otomatis melakukan *deploy*.
5. Uji ulang di domain produksi dari HP:
   - Login Google → isi profil pengacara (`/profil-pengacara`) → ajukan TTD klien → setuju pengacara → unduh PDF final → scan QR → verifikasi (**`ASLI`**) → edit PDF (**`DIUBAH`**) → cabut dari Riwayat (**`DICABUT`**) → cek dokumen lama `RHQGBIXD99` (**`ASLI`**).
