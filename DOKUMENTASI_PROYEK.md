# DOKUMENTASI LENGKAP PROYEK VERITAS
> **Sistem Tanda Tangan Digital PDF & Verifikasi Keaslian Kriptografis Berbasis QR Code**

---

## 1. Deskripsi Umum Proyek

**VERITAS** adalah aplikasi web modern yang dirancang untuk menjamin **integritas (keaslian berkas)**, **keaslian penandatangan (otentikasi)**, dan **anti-penyangkalan (non-repudiation)** pada dokumen digital berformat PDF. 

Proyek ini menggabungkan kemudahan fisik (pencetakan QR code verifikasi dinamis pada lembar PDF) dengan kekuatan keamanan matematika modern (kriptografi asimetris RSA-2048 dan fungsi hash kriptografi satu arah SHA-256).

### Nilai Utama & Fitur:
1. **Otentikasi Identitas Penandatangan:** Penandatanganan dokumen wajib masuk menggunakan akun **Google OAuth** melalui **Supabase Auth**, memastikan nama dan identitas penandatangan tercatat secara resmi di database dan terikat ke dokumen.
2. **Stempel Dinamis QR Code & Metadata:** Dokumen PDF yang diunggah secara otomatis diberi stempel visual berisi:
   - Kotak QR Code yang mengarah langsung ke URL verifikasi publik dokumen.
   - 10 karakter ID Unik dokumen (dihasilkan menggunakan nanoid).
   - Nama penandatangan dan tanggal penandatanganan resmi.
3. **Penyegelan Kriptografi Server (Digital Seal):** Berkas PDF final (yang sudah ber-QR) dihitung hash SHA-256 dan ditandatangani menggunakan **kunci privat RSA-2048** di server.
4. **Verifikasi Publik Fleksibel:** Siapa saja dapat memverifikasi keaslian dokumen tanpa perlu login, baik melalui **scan kamera langsung**, **input 10 karakter ID**, maupun **uji integritas berkas PDF byte-per-byte**.
5. **Manajemen & Pencabutan Dokumen (Revocation):** Pemilik dokumen memiliki hak mencabut status keabsahan dokumen kapan pun melalui dasbor riwayat. Dokumen yang dicabut akan langsung ditandai **DICABUT** saat diverifikasi publik.

---

## 2. Cara Kerja Sistem (Alur Lengkap & Algoritma)

Sistem bekerja melalui dua alur utama: **Alur Penandatanganan (Signing)** dan **Alur Pembuktian Keaslian (Verification)**.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        ALUR PENANDATANGANAN                           │
└────────────────────────────────────────────────────────────────────────┘
 [User Login] ──> [Upload PDF Asli] ──> [Generate ID Unik (10 Karakter)]
                                                   │
                                                   ▼
 [Simpan Hash & Signature di PostgreSQL] <── [Tanda Tangani Hash (RSA-2048)]
             ▲                                     ▲
             │                                     │
   [Kirim PDF ke User] <── [Stempel QR Code & Metadata ke PDF] ──> [Hitung SHA-256 Final]

┌────────────────────────────────────────────────────────────────────────┐
│                        ALUR VERIFIKASI KEASLIAN                        │
└────────────────────────────────────────────────────────────────────────┘
 [Scan QR / Input ID] ──> [Ambil Data dari Database] ──> [Cek Status (valid / revoked)]
                                                                  │
  ┌───────────────────────────────────────────────────────────────┘
  ▼
 [Unggah Berkas PDF Uji] ──> [Hitung SHA-256 Berkas Uji]
                                    │
                                    ▼
       [Bandingkan Hash Menggunakan timingSafeEqual (safeEqual)]
                                    │
            ┌───────────────────────┴───────────────────────┐
            ▼                                               ▼
      [Hash Cocok?]                                   [Hash Beda?]
            │                                               │
            ▼                                               ▼
 [Verifikasi Kunci Publik RSA]                       Status: DIUBAH / PALSU
            │
    ┌───────┴───────┐
    ▼               ▼
[Valid]         [Revoked]
    │               │
    ▼               ▼
Status: ASLI   Status: DICABUT
```

---

## 3. Cara Perhitungan Matematika & Kriptografi

Keamanan VERITAS bersandar pada prinsip kriptografi yang tidak dapat dimanipulasi:

### A. Perhitungan Hash Dokumen (SHA-256)
- **Algoritma:** *Secure Hash Algorithm 256-bit* (FIPS PUB 180-4).
- **Proses:** Seluruh byte biner berkas PDF (setelah ditambahi stempel QR code) dilewatkan ke fungsi digest SHA-256:
  $$\text{doc\_hash} = \text{SHA-256}(\text{PDF\_Binary\_Bytes})$$
- **Karakteristik:**
  1. **Efek Longsoran (Avalanche Effect):** Jika satu huruf, spasi, atau metadata berkas diubah sekecil apa pun, nilai hash heksadesimal 64 karakter yang dihasilkan akan berubah total secara acak.
  2. **Deterministik:** Dokumen yang sama akan selalu menghasilkan hash yang identik 100%.

### B. Pembuatan Tanda Tangan Digital (RSA Digital Signature)
- **Algoritma:** RSA-2048 dengan padding PKCS#1 v1.5 dan digest SHA-256.
- **Proses Penandatanganan:** Server mengambil nilai `doc_hash`, lalu menyandikannya menggunakan **Kunci Privat RSA** milik server yang dirahasiakan di environment:
  $$\text{Signature} = \text{Sign}_{K_{\text{private}}}(\text{doc\_hash})$$
- Hasil tanda tangan berupa string Base64 yang disimpan ke tabel `documents`.

### C. Pembuktian Tanda Tangan (RSA Signature Verification)
- Saat verifikasi dilakukan, fungsi kriptografi mendekripsi tanda tangan menggunakan **Kunci Publik RSA** ($K_{\text{public}}$):
  $$\text{Valid} = \text{Verify}_{K_{\text{public}}}(\text{doc\_hash}, \text{Signature})$$
- Jika tanda tangan terbukti sah, sistem menjamin bahwa dokumen tersebut memang diterbitkan oleh otoritas server resmi dan belum pernah mengalami modifikasi data.

### D. Pencegahan Serangan Waktu (*Timing Attack*)
- Saat mencocokkan hash input dengan hash yang ada di database, sistem menggunakan:
  ```ts
  crypto.timingSafeEqual(bufferA, bufferB)
  ```
- Ini menjamin waktu perbandingan selalu konstan terlepas dari berapa banyak karakter yang cocok, mencegah penyerang menebak hash melalui analisis perbedaan latensi respons jaringan.

---

## 4. Teknologi & Bahasa Pemrograman yang Digunakan (Tech Stack)

### A. Bahasa & Framework Utama
| Teknologi | Versi | Peran & Penggunaan |
|---|---|---|
| **TypeScript** | `v5.x` | Menjamin *type safety*, validasi struktur data, dan meminimalisir bug pada runtime. |
| **Next.js** | `v16.4.6` | Framework React modern dengan **App Router**, Server Components, Route Handlers (REST API), dan `proxy.ts` request interceptor. |
| **React** | `v19.3.0` | Library antarmuka reaktif berbasis komponen modular (*Client & Server Components*). |
| **Node.js Runtime** | `v22.x` | Menjalankan logika backend dan eksekusi kriptografi bawaan `node:crypto`. |

### B. Antarmuka, Styling & Desain (CSS & UI)
| Teknologi | Versi / Tipe | Peran & Penggunaan |
|---|---|---|
| **Tailwind CSS** | `v4.3.3` | Framework utility-first CSS modern untuk tata letak responsif (*grid, flexbox, clamp font sizing*). |
| **@tailwindcss/turbopack** | `v4.3.3` | Bundler build CSS super cepat terintegrasi langsung dengan Turbopack Next.js 16. |
| **Google Fonts** | `next/font/google` | Tipografi berbobot tinggi: <br>• **Cormorant Garamond:** Serif klasik untuk judul dan kesan resmi.<br>• **Inter:** Sans-serif bersih untuk navigasi dan keterbacaan teks utama.<br>• **JetBrains Mono:** Monospace untuk ID, hash, tanggal, dan metadata teknis. |
| **Lucide React** | `v1.79.0` | Ikon vektor berbasis SVG yang ringan, konsisten, dan elegan. |
| **AOS (Animate On Scroll)** | `v2.3.4` | Animasi scroll halus pada landing page beranda dengan dukungan `prefers-reduced-motion`. |

### C. Pemrosesan PDF & QR Code
| Library | Peran & Penggunaan |
|---|---|
| **`pdf-lib`** (`v1.17.1`) | Manipulasi berkas PDF biner murni: membaca halaman, menambahkan halaman stempel, menyematkan gambar QR PNG, dan menulis teks font standar. |
| **`qrcode`** (`v1.5.4`) | Generator kode QR beresolusi tinggi di sisi server yang menghasilkan data buffer PNG untuk ditempel ke lembar PDF. |
| **`html5-qrcode`** (`v2.3.8`) | Pustaka pemindai kamera interaktif sisi klien di peramban (mendukung kamera belakang smartphone untuk membaca stempel QR fisik). |

### D. Database, Backend Service & CMS (BaaS)
Proyek ini mengadopsi arsitektur **Headless Backend-as-a-Service (BaaS)** berbasis cloud:
| Layanan / Modul | Peran & Penggunaan |
|---|---|
| **Supabase (PostgreSQL 15+)** | Database relasional utama untuk menyimpan katalog dokumen (`documents`) dan identitas kunci (`signing_keys`). Mendukung koneksi pooling untuk lingkungan serverless. |
| **Supabase Auth (OAuth 2.0)** | Menangani autentikasi Google SSO, pertukaran authorization code (`exchangeCodeForSession`), manajemen session cookies, dan enkripsi token JWT pengguna. |
| **Row Level Security (RLS)** | Kebijakan keamanan tingkat baris di PostgreSQL yang memblokir akses baca/tulis anonim langsung dari API publik. |
| **`pg` (node-postgres)** | Kueri SQL berparameter langsung dari server backend untuk performa tinggi tanpa dependensi ORM berat. |
| **`zod`** (`v4.x`) | Validasi skema tipe data formulir dan multipart request di server. |

### E. Hosting & Deployment
| Layanan | Peran |
|---|---|
| **Vercel** | Platform serverless hosting terdistribusi secara global dengan Edge Network CDN, SSL otomatis, dan isolasi fungsi serverless. |
| **GitHub** | Version control repository (`main` & `master` branch) dengan integrasi CI/CD otomatis ke Vercel. |

---

## 5. Struktur Basis Data (Database Schema)

Skema database PostgreSQL yang diterapkan di Supabase:

```sql
-- 1. Tabel Registrasi Dokumen Bertanda Tangan
CREATE TABLE public.documents (
    id VARCHAR(12) PRIMARY KEY,                       -- ID Unik 10 karakter nanoid (mis: vK81mZ9pQx)
    doc_hash CHAR(64) NOT NULL,                       -- Hash SHA-256 dari PDF final (64 karakter hex)
    signature TEXT NOT NULL,                          -- Tanda tangan digital RSA-2048 (Base64)
    user_id UUID NOT NULL REFERENCES auth.users(id),  -- Foreign key ke tabel akun Supabase Auth
    signer_name VARCHAR(255) NOT NULL,               -- Nama penandatangan dari akun Google
    signer_email VARCHAR(255) NOT NULL,              -- Email penandatangan (hanya untuk audit internal)
    file_name VARCHAR(255),                           -- Nama asli berkas PDF yang diunggah
    key_id VARCHAR(50) NOT NULL,                     -- Identifier pasangan kunci RSA yang digunakan
    status VARCHAR(20) DEFAULT 'valid' NOT NULL,      -- Status dokumen: 'valid' atau 'revoked'
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL     -- Waktu resmi dokumen ditandatangani
);

-- Indeks Pencarian Cepat
CREATE INDEX idx_documents_user_id ON public.documents(user_id);
CREATE INDEX idx_documents_hash ON public.documents(doc_hash);

-- Row Level Security (RLS)
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
```

---

## 6. Proteksi Keamanan & Pertahanan Sistem

1. **Privasi Email Penandatangan:** Sesuai standar perlindungan data pribadi, endpoint verifikasi publik (`/api/document/[id]` dan `/api/verify`) **tidak pernah mengembalikan alamat email penandatangan** ke publik, hanya menampilkan nama resmi dan tanggal penandatanganan.
2. **Perlindungan Lintas Situs (CSRF Origin Check):** Seluruh endpoint pengubah data (`/api/sign` dan `/api/document/[id]/revoke`) memverifikasi kesesuaian header `Origin` dan `Host` untuk memblokir eksploitasi CSRF.
3. **Penyaring Berkas & Magic Bytes:** Pemeriksaan berkas tidak hanya mengandalkan ekstensi `.pdf`, melainkan memeriksa urutan magic bytes biner `%PDF-` pada header berkas.
4. **Batas Ukuran Serverless (4 MB):** Dibatasi maksimum 4 MB agar tidak melampaui batas payload 4.5 MB dari infrastruktur serverless Vercel.
5. **Rate Limiting In-Memory:** Membatasi frekuensi request per menit per alamat IP guna mencegah serangan Denial-of-Service (*DoS*) dan *brute force*.
6. **HTTP Security Headers (CSP & Anti-Clickjacking):**
   - `Content-Security-Policy`: Mengatur sumber daya skrip, font Google, dan izin kamera pemindai.
   - `X-Frame-Options: DENY`: Memblokir pembungkusan situs di dalam tag `<iframe>` oleh situs pihak ketiga.
   - `Permissions-Policy: camera=(self)`: Memberikan akses kamera secara eksklusif untuk fitur scanner lokal.

---

## 7. Cara Menjalankan Proyek Secara Lokal

### Prasyarat:
- Node.js versi 20 atau lebih baru.
- Akun Supabase (proyek database gratis).

### Langkah Instalasi:
1. **Clone Repositori:**
   ```bash
   git clone https://github.com/Athoillah-Violet/DigitalSignature.git
   cd DigitalSignature
   ```
2. **Pasang Dependensi:**
   ```bash
   npm install
   ```
3. **Generate Pasangan Kunci RSA-2048:**
   ```bash
   node scripts/generate-keys.mjs
   ```
4. **Konfigurasi Variabel Lingkungan (`.env.local`):**
   Salin `.env.example` menjadi `.env.local`, lalu isi kredensial Supabase dan pasangan kunci RSA yang dihasilkan:
   ```env
   DATABASE_URL=postgresql://postgres:...@...supabase.co:5432/postgres
   NEXT_PUBLIC_SUPABASE_URL=https://...supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   SIGNING_KEY_ID=k1
   SIGNING_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
   SIGNING_PUBLIC_KEY="-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"
   NEXT_PUBLIC_BASE_URL=http://localhost:3000
   ```
5. **Jalankan Server Pengembangan:**
   ```bash
   npm run dev
   ```
   Buka peramban di `http://localhost:3000`.

---
*Dokumen ini disusun sebagai ringkasan arsitektur teknis dan panduan operasional resmi untuk sistem VERITAS.*


---

## 8. Pembaruan Revisi Besar (Fase 12–17: Kontrak Jasa Hukum & Kunci Per Pengguna)

> **Catatan Akademik:** Modul kontrak jasa hukum pada proyek ini merupakan contoh simulasi untuk tugas kuliah, bukan tanda tangan elektronik tersertifikasi (PSrE) dan bukan nasihat hukum resmi.

1. **Pratinjau PDF, Posisi Stempel Bebas, & Anti-Dobel (`pdfjs-dist` + `src/lib/pdf.ts`):**
   - Halaman `/tanda-tangan` menampilkan pratinjau halaman PDF menggunakan `pdfjs-dist` (`public/pdf.worker.min.mjs`) dan kotak stempel yang dapat digeser via mouse/sentuh.
   - Server mengonversi rasio posisi kiri-atas menjadi koordinat PDF dengan penanganan rotasi (`0°`, `90°`, `180°`, `270°`) serta *clamping* agar stempel tetap di dalam halaman.
   - Penanda `VERITAS:<ID>` disisipkan ke *keywords* PDF tanpa menghapus *keywords* lama; `/api/sign` menolak file yang sudah terdaftar hash-nya di database atau sudah memiliki penanda `VERITAS:`.
2. **Kunci RSA-2048 Per Pengguna, PIN 6 Angka, & SHA3-256 (`src/lib/crypto.ts`, `/pin`):**
   - Setiap pengguna memiliki pasangan kunci RSA-2048 di tabel `public.user_keys` dengan kunci privat terenkripsi `AES-256-GCM` menggunakan kunci turunan `scrypt(PIN + KEY_PEPPER, salt)` (`N=2^17, r=8, p=1, maxmem=256 MB`).
   - Salah PIN 5 kali mengunci akses tanda tangan selama 15 menit; fitur **Lupa PIN** membuat pasangan kunci baru sambil menyimpan kunci publik lama agar dokumen lama tetap dapat diverifikasi.
   - Dokumen baru (`sig_version = 2`) menggunakan hash **SHA3-256** dan payload kanonik (`ID, hash, user_id, nama, peran, keputusan, waktu`), sedangkan dokumen lama (`sig_version = 1`, `SHA-256`) tetap diverifikasi menggunakan kunci publik server.
3. **Peran Pengguna & Administrasi (`public.profiles`, `/admin`):**
   - Tiga peran: `klien` (default saat login), `pengacara` (ditunjuk oleh admin), dan `admin` (mengelola peran di `/admin`, tidak dapat melihat isi kontrak).
4. **Modul Kontrak Jasa Hukum (`/kontrak`, `/kontrak/baru`, `/kontrak/[id]`):**
   - Alur status terjaga di server + `audit_logs`: `DIAJUKAN → MENUNGGU_KLIEN → MENUNGGU_PENGACARA → FINAL` (serta `DITOLAK` dan `DICABUT`).
   - Klien menandatangani hash PDF draf; pengacara menandatangani hash draf dan hash PDF final; PDF final ber-QR juga dicatat ke `public.documents` agar verifikasi publik menampilkan kedua penanda tangan (`klien` & `pengacara`) tanpa membocorkan email, uraian perkara, maupun biaya.

---

## 9. Pembaruan Fitur Profil Pengacara & TTD Klien Lewat Pengacara (Fase 18–20)

1. **Profil Publik Pengacara (`public.lawyer_profiles`, `/profil-pengacara`, `GET/PUT /api/lawyer-profile`, `GET /api/lawyers`):**
   - Pengacara mengisi spesialisasi, pengalaman tahun, kantor, kota, tarif, bio, dan foto profil (diperkecil ke sekitar 320×320 JPEG di browser; server memvalidasi tipe gambar lewat *magic bytes* JPG/PNG/WEBP dan batas 250 KB).
   - Kartu profil pengacara ditampilkan di `/tanda-tangan` bagi akun berperan `klien` (mendukung pemilihan keyboard dan keterangan *"Profil belum dilengkapi"* bila kosong).
2. **Alur Pengajuan Tanda Tangan Dokumen Klien (`public.sign_requests`, `/pengajuan`, `/pengajuan/[id]`, `/api/requests/*`):**
   - Akun `klien` wajib memilih pengacara saat mengajukan TTD di `/tanda-tangan` (`POST /api/requests`), sedangkan `/api/sign` dibatasi khusus untuk `pengacara` (`403` untuk `klien` dan `admin`).
   - Saat pengajuan, server menguji tempel stempel lebih dulu (tanpa menyimpan hasil stempel) agar PDF terkunci/rusak langsung ditolak, menolak file yang sama bila masih berstatus `MENUNGGU`, lalu menyimpan PDF asli + signature klien atas hash asli (`AJUKAN_TTD:<lawyerId>`).
   - Pengacara aktif meninjau berkas di `/pengajuan/[id]` lalu memilih **Setuju** (`approve` dengan PIN: memverifikasi ulang integritas `original_pdf` & payload klien, menempel stempel dua nama dengan sanitasi `font.getCharacterSet()`, menandatangani `<hash asli>:<hash final>`, dan memperbarui `sign_requests` + menyisipkan `documents.request_id` dalam satu transaksi atomik) atau **Tolak** (`reject`, alasan minimal 5 karakter). Klien dapat membatalkan selama berstatus `MENUNGGU` (`cancel`).
3. **Verifikasi Publik Dua Penanda Tangan (`/api/verify`, `/api/document/[id]`, `ResultCard.tsx`):**
   - Untuk dokumen dengan `request_id`, verifikasi menghitung ulang hash `original_pdf`, memeriksa kepemilikan kunci publik (`key.user_id`), memverifikasi signature dan seluruh isi payload klien & pengacara terhadap data aktif (mencegah manipulasi `doc_hash` di database), serta menampilkan dua penanda tangan tanpa email. Dokumen lama (`sig_version = 1`) tetap diverifikasi menggunakan SHA-256 dan kunci publik server.
