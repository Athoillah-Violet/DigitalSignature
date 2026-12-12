-- Skema Database VERITAS (Supabase / PostgreSQL)

-- 1. Tabel documents
create table if not exists public.documents (
  id text primary key,
  doc_hash text not null,
  signature text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  signer_name text not null,
  signer_email text not null,
  file_name text,
  key_id text not null,
  status text not null default 'valid' check (status in ('valid', 'revoked')),
  hash_alg text not null default 'sha256',
  sig_version integer not null default 1,
  signed_payload text,
  contract_id text,
  revoke_reason text,
  created_at timestamptz not null default now()
);

-- Tambah kolom baru secara aman pada tabel documents yang sudah ada
alter table public.documents add column if not exists hash_alg text not null default 'sha256';
alter table public.documents add column if not exists sig_version integer not null default 1;
alter table public.documents add column if not exists signed_payload text;
alter table public.documents add column if not exists contract_id text;
alter table public.documents add column if not exists revoke_reason text;

-- Index pada user_id dan status untuk mempercepat kueri riwayat dokumen milik pengguna
create index if not exists idx_documents_user_id on public.documents(user_id);
create index if not exists idx_documents_status on public.documents(status);
create index if not exists idx_documents_hash on public.documents(doc_hash);

-- 2. Tabel signing_keys (kunci server lama untuk verifikasi dokumen sig_version = 1)
create table if not exists public.signing_keys (
  key_id text primary key,
  public_key_pem text not null,
  created_at timestamptz not null default now()
);

-- 3. Tabel user_keys (kunci RSA-2048 per pengguna, private key terenkripsi AES-256-GCM + scrypt(PIN + KEY_PEPPER))
create table if not exists public.user_keys (
  key_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  public_key_pem text not null,
  encrypted_private_key text not null,
  salt text not null,
  iv text not null,
  auth_tag text not null,
  active boolean not null default true,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_keys_user_id on public.user_keys(user_id);

-- 4. Tabel profiles (peran pengguna: klien | pengacara | admin)
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  role text not null default 'klien' check (role in ('klien', 'pengacara', 'admin')),
  created_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);

-- 5. Tabel contracts (kontrak jasa hukum klien - pengacara)
create table if not exists public.contracts (
  id text primary key,
  client_id uuid not null references auth.users(id),
  lawyer_id uuid not null references auth.users(id),
  client_name text not null,
  service_type text not null,
  description text not null,
  fee numeric,
  valid_until date,
  status text not null default 'DIAJUKAN' check (
    status in ('DIAJUKAN', 'MENUNGGU_KLIEN', 'MENUNGGU_PENGACARA', 'FINAL', 'DITOLAK', 'DICABUT')
  ),
  draft_pdf bytea,
  draft_hash text,
  final_pdf bytea,
  final_hash text,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists idx_contracts_client_id on public.contracts(client_id);
create index if not exists idx_contracts_lawyer_id on public.contracts(lawyer_id);
create index if not exists idx_contracts_status on public.contracts(status);

-- 6. Tabel contract_signatures (tanda tangan kriptografis klien & pengacara)
create table if not exists public.contract_signatures (
  id serial primary key,
  contract_id text not null references public.contracts(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  role text not null,
  signer_name text not null,
  key_id text not null,
  signed_payload text not null,
  signature text not null,
  signed_at timestamptz not null default now()
);

create index if not exists idx_contract_signatures_contract_id on public.contract_signatures(contract_id);

-- 7. Tabel audit_logs (jejak perubahan status kontrak)
create table if not exists public.audit_logs (
  id serial primary key,
  contract_id text not null references public.contracts(id) on delete cascade,
  actor_id uuid not null references auth.users(id),
  action text not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_contract_id on public.audit_logs(contract_id);

-- 8. Tabel lawyer_profiles (profil publik pengacara untuk dipilih klien)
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

-- 9. Tabel sign_requests (pengajuan TTD dokumen klien lewat pengacara)
create table if not exists public.sign_requests (
  id text primary key,              -- sekaligus ID dokumen publik
  client_id uuid not null references auth.users(id),
  lawyer_id uuid not null references auth.users(id),
  client_name text not null,
  lawyer_name text not null,
  file_name text not null,
  status text not null default 'MENUNGGU'
    check (status in ('MENUNGGU','DISETUJUI','DITOLAK','DIBATALKAN')),
  stamp_style text not null default 'full'
    check (stamp_style in ('full','qr_only')),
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

-- Tambah kolom request_id secara aman pada tabel documents yang sudah ada
alter table public.documents add column if not exists request_id text;

-- 10. Row Level Security (RLS)
-- Aktifkan RLS pada semua tabel TANPA policy publik
-- Semua operasi data dijalankan melalui backend server menggunakan DATABASE_URL.
alter table public.documents enable row level security;
alter table public.signing_keys enable row level security;
alter table public.user_keys enable row level security;
alter table public.profiles enable row level security;
alter table public.contracts enable row level security;
alter table public.contract_signatures enable row level security;
alter table public.audit_logs enable row level security;
alter table public.lawyer_profiles enable row level security;
alter table public.sign_requests enable row level security;
