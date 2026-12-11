import { Pool } from 'pg';

// Supabase direct connection or transaction pooler requires SSL in cloud environments
// Pada arsitektur Serverless (Vercel), batasi max pool dan idle timeout agar tidak menghabiskan koneksi database
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 3, // Maksimal 3 koneksi per serverless instance
  idleTimeoutMillis: 10000, // Putus koneksi menganggur setelah 10 detik
  connectionTimeoutMillis: 5000,
  ssl:
    process.env.NODE_ENV === 'production' || process.env.DATABASE_URL?.includes('supabase.co')
      ? { rejectUnauthorized: false }
      : undefined,
});

export interface DocumentRecord {
  id: string;
  doc_hash: string;
  signature: string;
  user_id: string;
  signer_name: string;
  signer_email: string;
  file_name: string | null;
  key_id: string;
  status: 'valid' | 'revoked';
  hash_alg: string;
  sig_version: number;
  signed_payload: string | null;
  contract_id: string | null;
  revoke_reason: string | null;
  created_at: Date;
}

export interface InsertDocumentParams {
  id: string;
  doc_hash: string;
  signature: string;
  user_id: string;
  signer_name: string;
  signer_email: string;
  file_name?: string | null;
  key_id: string;
  hash_alg?: string;
  sig_version?: number;
  signed_payload?: string | null;
  contract_id?: string | null;
}

export interface UserKeyRecord {
  key_id: string;
  user_id: string;
  public_key_pem: string;
  encrypted_private_key: string;
  salt: string;
  iv: string;
  auth_tag: string;
  active: boolean;
  failed_attempts: number;
  locked_until: Date | null;
  created_at: Date;
}

/**
 * Menyimpan data dokumen baru ke tabel documents
 */
export async function insertDocument(doc: InsertDocumentParams): Promise<DocumentRecord> {
  const query = `
    INSERT INTO public.documents (
      id, doc_hash, signature, user_id, signer_name, signer_email, file_name, key_id,
      hash_alg, sig_version, signed_payload, contract_id, status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'valid')
    RETURNING *;
  `;
  const values = [
    doc.id,
    doc.doc_hash,
    doc.signature,
    doc.user_id,
    doc.signer_name,
    doc.signer_email,
    doc.file_name || null,
    doc.key_id,
    doc.hash_alg || 'sha256',
    doc.sig_version ?? 1,
    doc.signed_payload || null,
    doc.contract_id || null,
  ];
  const { rows } = await pool.query(query, values);
  return rows[0];
}

/**
 * Mengambil data dokumen berdasarkan ID publik
 */
export async function getDocumentById(id: string): Promise<DocumentRecord | null> {
  const query = `
    SELECT * FROM public.documents
    WHERE id = $1
    LIMIT 1;
  `;
  const { rows } = await pool.query(query, [id]);
  return rows[0] || null;
}

/**
 * Memeriksa apakah hash dokumen (SHA-256 lama atau SHA3-256) sudah pernah terdaftar
 */
export async function findDocumentByHashes(hashes: string[]): Promise<DocumentRecord | null> {
  if (hashes.length === 0) return null;
  const query = `
    SELECT * FROM public.documents
    WHERE doc_hash = ANY($1::text[])
    LIMIT 1;
  `;
  const { rows } = await pool.query(query, [hashes]);
  return rows[0] || null;
}

/**
 * Mengambil daftar riwayat dokumen milik user tertentu
 */
export async function listDocumentsByUser(userId: string): Promise<DocumentRecord[]> {
  const query = `
    SELECT * FROM public.documents
    WHERE user_id = $1
    ORDER BY created_at DESC;
  `;
  const { rows } = await pool.query(query, [userId]);
  return rows;
}

/**
 * Mencabut keabsahan dokumen (status: revoked)
 * Hanya berhasil apabila ID dan user_id cocok
 */
export async function revokeDocument(id: string, userId: string): Promise<boolean> {
  const query = `
    UPDATE public.documents
    SET status = 'revoked'
    WHERE id = $1 AND user_id = $2
    RETURNING id;
  `;
  const { rowCount } = await pool.query(query, [id, userId]);
  return (rowCount ?? 0) > 0;
}

export async function getActiveUserKey(userId: string): Promise<UserKeyRecord | null> {
  const query = `
    SELECT * FROM public.user_keys
    WHERE user_id = $1 AND active = true
    ORDER BY created_at DESC
    LIMIT 1;
  `;
  const { rows } = await pool.query(query, [userId]);
  return rows[0] || null;
}

export async function getUserKeyById(keyId: string): Promise<UserKeyRecord | null> {
  const query = `
    SELECT * FROM public.user_keys
    WHERE key_id = $1
    LIMIT 1;
  `;
  const { rows } = await pool.query(query, [keyId]);
  return rows[0] || null;
}

export async function createUserKeyAndDeactivateOld(params: {
  keyId: string;
  userId: string;
  publicKeyPem: string;
  encryptedPrivateKey: string;
  salt: string;
  iv: string;
  authTag: string;
}): Promise<UserKeyRecord> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'UPDATE public.user_keys SET active = false WHERE user_id = $1 AND active = true',
      [params.userId],
    );
    const { rows } = await client.query(
      `INSERT INTO public.user_keys (
        key_id, user_id, public_key_pem, encrypted_private_key, salt, iv, auth_tag, active, failed_attempts, locked_until
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, true, 0, NULL)
      RETURNING *;`,
      [
        params.keyId,
        params.userId,
        params.publicKeyPem,
        params.encryptedPrivateKey,
        params.salt,
        params.iv,
        params.authTag,
      ],
    );
    await client.query('COMMIT');
    return rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function updateUserKeyEncryption(params: {
  keyId: string;
  userId: string;
  encryptedPrivateKey: string;
  salt: string;
  iv: string;
  authTag: string;
}): Promise<void> {
  await pool.query(
    `UPDATE public.user_keys
     SET encrypted_private_key = $1, salt = $2, iv = $3, auth_tag = $4, failed_attempts = 0, locked_until = NULL
     WHERE key_id = $5 AND user_id = $6`,
    [params.encryptedPrivateKey, params.salt, params.iv, params.authTag, params.keyId, params.userId],
  );
}

export async function recordPinFailure(keyId: string): Promise<{ failedAttempts: number; lockedUntil: Date | null }> {
  const { rows } = await pool.query(
    `UPDATE public.user_keys
     SET failed_attempts = failed_attempts + 1,
         locked_until = CASE
           WHEN failed_attempts + 1 >= 5 THEN now() + interval '15 minutes'
           ELSE locked_until
         END
     WHERE key_id = $1
     RETURNING failed_attempts, locked_until;`,
    [keyId],
  );
  return {
    failedAttempts: rows[0]?.failed_attempts ?? 0,
    lockedUntil: rows[0]?.locked_until ?? null,
  };
}

export async function resetPinFailures(keyId: string): Promise<void> {
  await pool.query(
    `UPDATE public.user_keys
     SET failed_attempts = 0, locked_until = NULL
     WHERE key_id = $1`,
    [keyId],
  );
}

export type UserRole = 'klien' | 'pengacara' | 'admin';

export interface ProfileRecord {
  user_id: string;
  full_name: string;
  email: string;
  role: UserRole;
  created_at: Date;
}

export async function upsertProfile(params: {
  userId: string;
  fullName: string;
  email: string;
}): Promise<ProfileRecord> {
  const { rows } = await pool.query(
    `INSERT INTO public.profiles (user_id, full_name, email)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE
       SET full_name = EXCLUDED.full_name,
           email = EXCLUDED.email
     RETURNING *;`,
    [params.userId, params.fullName, params.email],
  );
  return rows[0];
}

export async function listAllProfiles(): Promise<ProfileRecord[]> {
  const { rows } = await pool.query(
    `SELECT user_id, full_name, email, role, created_at
     FROM public.profiles
     ORDER BY created_at ASC;`,
  );
  return rows;
}

export async function listLawyers(): Promise<Pick<ProfileRecord, 'user_id' | 'full_name'>[]> {
  const { rows } = await pool.query(
    `SELECT user_id, full_name
     FROM public.profiles
     WHERE role = 'pengacara'
     ORDER BY full_name ASC;`,
  );
  return rows;
}

export async function updateUserRole(userId: string, role: UserRole): Promise<ProfileRecord | null> {
  const { rows } = await pool.query(
    `UPDATE public.profiles
     SET role = $1
     WHERE user_id = $2
     RETURNING *;`,
    [role, userId],
  );
  return rows[0] || null;
}

export default pool;
