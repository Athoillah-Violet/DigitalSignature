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
  request_id: string | null;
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
  request_id?: string | null;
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
      hash_alg, sig_version, signed_payload, contract_id, request_id, status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'valid')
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
    doc.request_id || null,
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

export interface LawyerProfileRecord {
  user_id: string;
  photo: string | null;
  specialties: string;
  experience_years: number | null;
  bio: string;
  office: string;
  city: string;
  rate: string;
  updated_at: Date;
}

export interface LawyerWithProfileRecord {
  user_id: string;
  full_name: string;
  photo: string | null;
  specialties: string;
  experience_years: number | null;
  bio: string;
  office: string;
  city: string;
  rate: string;
  updated_at: Date | null;
}

export async function listLawyers(): Promise<LawyerWithProfileRecord[]> {
  const { rows } = await pool.query(
    `SELECT p.user_id, p.full_name,
            lp.photo,
            COALESCE(lp.specialties, '') AS specialties,
            lp.experience_years,
            COALESCE(lp.bio, '') AS bio,
            COALESCE(lp.office, '') AS office,
            COALESCE(lp.city, '') AS city,
            COALESCE(lp.rate, '') AS rate,
            lp.updated_at
     FROM public.profiles p
     LEFT JOIN public.lawyer_profiles lp ON lp.user_id = p.user_id
     WHERE p.role = 'pengacara'
     ORDER BY p.full_name ASC;`,
  );
  return rows;
}

export async function getLawyerProfile(userId: string): Promise<LawyerProfileRecord | null> {
  const { rows } = await pool.query(
    `SELECT user_id, photo, specialties, experience_years, bio, office, city, rate, updated_at
     FROM public.lawyer_profiles
     WHERE user_id = $1
     LIMIT 1;`,
    [userId],
  );
  return rows[0] || null;
}

export async function upsertLawyerProfile(params: {
  userId: string;
  photo: string | null;
  specialties: string;
  experienceYears: number | null;
  bio: string;
  office: string;
  city: string;
  rate: string;
}): Promise<LawyerProfileRecord> {
  const { rows } = await pool.query(
    `INSERT INTO public.lawyer_profiles (
      user_id, photo, specialties, experience_years, bio, office, city, rate, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
    ON CONFLICT (user_id) DO UPDATE
      SET photo = EXCLUDED.photo,
          specialties = EXCLUDED.specialties,
          experience_years = EXCLUDED.experience_years,
          bio = EXCLUDED.bio,
          office = EXCLUDED.office,
          city = EXCLUDED.city,
          rate = EXCLUDED.rate,
          updated_at = now()
    RETURNING *;`,
    [
      params.userId,
      params.photo,
      params.specialties,
      params.experienceYears,
      params.bio,
      params.office,
      params.city,
      params.rate,
    ],
  );
  return rows[0];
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

export async function getProfileByUserId(userId: string): Promise<ProfileRecord | null> {
  const { rows } = await pool.query(
    `SELECT * FROM public.profiles WHERE user_id = $1 LIMIT 1;`,
    [userId],
  );
  return rows[0] || null;
}

export type ContractStatus =
  | 'DIAJUKAN'
  | 'MENUNGGU_KLIEN'
  | 'MENUNGGU_PENGACARA'
  | 'FINAL'
  | 'DITOLAK'
  | 'DICABUT';

export interface ContractRecord {
  id: string;
  client_id: string;
  lawyer_id: string;
  client_name: string;
  lawyer_name?: string;
  service_type: string;
  description: string;
  fee: string | null;
  valid_until: string | null;
  status: ContractStatus;
  draft_pdf: Buffer | null;
  draft_hash: string | null;
  final_pdf: Buffer | null;
  final_hash: string | null;
  reason: string | null;
  created_at: Date;
}

export interface ContractSignatureRecord {
  id: number;
  contract_id: string;
  user_id: string;
  role: string;
  signer_name: string;
  key_id: string;
  signed_payload: string;
  signature: string;
  signed_at: Date;
}

export interface AuditLogRecord {
  id: number;
  contract_id: string;
  actor_id: string;
  actor_name?: string;
  action: string;
  note: string | null;
  created_at: Date;
}

export async function createContract(params: {
  id: string;
  clientId: string;
  lawyerId: string;
  clientName: string;
  serviceType: string;
  description: string;
}): Promise<ContractRecord> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO public.contracts (id, client_id, lawyer_id, client_name, service_type, description, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'DIAJUKAN')
       RETURNING *;`,
      [params.id, params.clientId, params.lawyerId, params.clientName, params.serviceType, params.description],
    );
    await client.query(
      `INSERT INTO public.audit_logs (contract_id, actor_id, action, note)
       VALUES ($1, $2, 'DIAJUKAN', $3);`,
      [params.id, params.clientId, `Pengajuan kontrak (${params.serviceType})`],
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

export async function getContractById(id: string): Promise<ContractRecord | null> {
  const { rows } = await pool.query(
    `SELECT c.*, p.full_name AS lawyer_name
     FROM public.contracts c
     LEFT JOIN public.profiles p ON p.user_id = c.lawyer_id
     WHERE c.id = $1
     LIMIT 1;`,
    [id],
  );
  return rows[0] || null;
}

export async function listContractsForUser(userId: string): Promise<Omit<ContractRecord, 'draft_pdf' | 'final_pdf'>[]> {
  const { rows } = await pool.query(
    `SELECT c.id, c.client_id, c.lawyer_id, c.client_name, p.full_name AS lawyer_name,
            c.service_type, c.description, c.fee, c.valid_until, c.status,
            c.draft_hash, c.final_hash, c.reason, c.created_at
     FROM public.contracts c
     LEFT JOIN public.profiles p ON p.user_id = c.lawyer_id
     WHERE c.client_id = $1 OR c.lawyer_id = $1
     ORDER BY c.created_at DESC;`,
    [userId],
  );
  return rows;
}

export async function reviewContractToDraft(params: {
  contractId: string;
  lawyerId: string;
  fee: number;
  validUntil: string;
  draftPdf: Buffer;
  draftHash: string;
}): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rowCount } = await client.query(
      `UPDATE public.contracts
       SET fee = $1, valid_until = $2, draft_pdf = $3, draft_hash = $4, status = 'MENUNGGU_KLIEN'
       WHERE id = $5 AND lawyer_id = $6 AND status = 'DIAJUKAN';`,
      [params.fee, params.validUntil, params.draftPdf, params.draftHash, params.contractId, params.lawyerId],
    );
    if ((rowCount ?? 0) === 0) {
      await client.query('ROLLBACK');
      return false;
    }
    await client.query(
      `INSERT INTO public.audit_logs (contract_id, actor_id, action, note)
       VALUES ($1, $2, 'MENUNGGU_KLIEN', $3);`,
      [params.contractId, params.lawyerId, `Draf dibuat (biaya: ${params.fee}, berlaku s.d. ${params.validUntil})`],
    );
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function rejectContract(params: {
  contractId: string;
  actorId: string;
  expectedStatus: 'DIAJUKAN' | 'MENUNGGU_KLIEN';
  reason: string;
}): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ownerCol = params.expectedStatus === 'DIAJUKAN' ? 'lawyer_id' : 'client_id';
    const { rowCount } = await client.query(
      `UPDATE public.contracts
       SET status = 'DITOLAK', reason = $1
       WHERE id = $2 AND ${ownerCol} = $3 AND status = $4;`,
      [params.reason, params.contractId, params.actorId, params.expectedStatus],
    );
    if ((rowCount ?? 0) === 0) {
      await client.query('ROLLBACK');
      return false;
    }
    await client.query(
      `INSERT INTO public.audit_logs (contract_id, actor_id, action, note)
       VALUES ($1, $2, 'DITOLAK', $3);`,
      [params.contractId, params.actorId, params.reason],
    );
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function signContractAsClient(params: {
  contractId: string;
  clientId: string;
  signerName: string;
  keyId: string;
  signedPayload: string;
  signature: string;
  signedAt: Date;
}): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rowCount } = await client.query(
      `UPDATE public.contracts
       SET status = 'MENUNGGU_PENGACARA'
       WHERE id = $1 AND client_id = $2 AND status = 'MENUNGGU_KLIEN';`,
      [params.contractId, params.clientId],
    );
    if ((rowCount ?? 0) === 0) {
      await client.query('ROLLBACK');
      return false;
    }
    await client.query(
      `INSERT INTO public.contract_signatures (
        contract_id, user_id, role, signer_name, key_id, signed_payload, signature, signed_at
      ) VALUES ($1, $2, 'klien', $3, $4, $5, $6, $7);`,
      [
        params.contractId,
        params.clientId,
        params.signerName,
        params.keyId,
        params.signedPayload,
        params.signature,
        params.signedAt,
      ],
    );
    await client.query(
      `INSERT INTO public.audit_logs (contract_id, actor_id, action, note)
       VALUES ($1, $2, 'MENUNGGU_PENGACARA', 'Klien menandatangani draf kontrak');`,
      [params.contractId, params.clientId],
    );
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function finalizeContractAsLawyer(params: {
  contractId: string;
  lawyerId: string;
  lawyerName: string;
  lawyerEmail: string;
  keyId: string;
  finalPdf: Buffer;
  finalHash: string;
  signedPayload: string;
  signature: string;
  signedAt: Date;
}): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rowCount } = await client.query(
      `UPDATE public.contracts
       SET final_pdf = $1, final_hash = $2, status = 'FINAL'
       WHERE id = $3 AND lawyer_id = $4 AND status = 'MENUNGGU_PENGACARA';`,
      [params.finalPdf, params.finalHash, params.contractId, params.lawyerId],
    );
    if ((rowCount ?? 0) === 0) {
      await client.query('ROLLBACK');
      return false;
    }
    await client.query(
      `INSERT INTO public.contract_signatures (
        contract_id, user_id, role, signer_name, key_id, signed_payload, signature, signed_at
      ) VALUES ($1, $2, 'pengacara', $3, $4, $5, $6, $7);`,
      [
        params.contractId,
        params.lawyerId,
        params.lawyerName,
        params.keyId,
        params.signedPayload,
        params.signature,
        params.signedAt,
      ],
    );
    await client.query(
      `INSERT INTO public.documents (
        id, doc_hash, signature, user_id, signer_name, signer_email, file_name, key_id,
        hash_alg, sig_version, signed_payload, contract_id, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'sha3-256', 2, $9, $1, 'valid');`,
      [
        params.contractId,
        params.finalHash,
        params.signature,
        params.lawyerId,
        params.lawyerName,
        params.lawyerEmail,
        `kontrak-${params.contractId}-final.pdf`,
        params.keyId,
        params.signedPayload,
      ],
    );
    await client.query(
      `INSERT INTO public.audit_logs (contract_id, actor_id, action, note)
       VALUES ($1, $2, 'FINAL', 'Pengacara menandatangani kontrak dan menerbitkan PDF final');`,
      [params.contractId, params.lawyerId],
    );
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function revokeFinalContract(params: {
  contractId: string;
  lawyerId: string;
  reason: string;
}): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rowCount } = await client.query(
      `UPDATE public.contracts
       SET status = 'DICABUT', reason = $1
       WHERE id = $2 AND lawyer_id = $3 AND status = 'FINAL';`,
      [params.reason, params.contractId, params.lawyerId],
    );
    if ((rowCount ?? 0) === 0) {
      await client.query('ROLLBACK');
      return false;
    }
    await client.query(
      `UPDATE public.documents
       SET status = 'revoked', revoke_reason = $1
       WHERE contract_id = $2 OR id = $2;`,
      [params.reason, params.contractId],
    );
    await client.query(
      `INSERT INTO public.audit_logs (contract_id, actor_id, action, note)
       VALUES ($1, $2, 'DICABUT', $3);`,
      [params.contractId, params.lawyerId, params.reason],
    );
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function listContractSignatures(contractId: string): Promise<ContractSignatureRecord[]> {
  const { rows } = await pool.query(
    `SELECT * FROM public.contract_signatures
     WHERE contract_id = $1
     ORDER BY signed_at ASC;`,
    [contractId],
  );
  return rows;
}

export async function listContractAuditLogs(contractId: string): Promise<AuditLogRecord[]> {
  const { rows } = await pool.query(
    `SELECT a.*, p.full_name AS actor_name
     FROM public.audit_logs a
     LEFT JOIN public.profiles p ON p.user_id = a.actor_id
     WHERE a.contract_id = $1
     ORDER BY a.created_at ASC;`,
    [contractId],
  );
  return rows;
}

export type SignRequestStatus = 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK' | 'DIBATALKAN';

export interface SignRequestRecord {
  id: string;
  client_id: string;
  lawyer_id: string;
  client_name: string;
  lawyer_name: string;
  file_name: string;
  status: SignRequestStatus;
  stamp_style: 'full' | 'qr_only';
  page_number: number | null;
  x_ratio: number | null;
  y_ratio: number | null;
  original_pdf: Buffer;
  original_hash: string;
  final_pdf: Buffer | null;
  final_hash: string | null;
  client_key_id: string;
  client_payload: string;
  client_signature: string;
  client_signed_at: Date;
  lawyer_key_id: string | null;
  lawyer_payload: string | null;
  lawyer_signature: string | null;
  lawyer_signed_at: Date | null;
  reason: string | null;
  created_at: Date;
}

export type SignRequestSummary = Omit<SignRequestRecord, 'original_pdf' | 'final_pdf'> & {
  has_final_pdf: boolean;
};

export async function findPendingSignRequestByHash(originalHash: string): Promise<{ id: string } | null> {
  const { rows } = await pool.query(
    `SELECT id
     FROM public.sign_requests
     WHERE original_hash = $1 AND status = 'MENUNGGU'
     LIMIT 1;`,
    [originalHash],
  );
  return rows[0] || null;
}

export async function createSignRequest(params: {
  id: string;
  clientId: string;
  lawyerId: string;
  clientName: string;
  lawyerName: string;
  fileName: string;
  stampStyle?: 'full' | 'qr_only';
  pageNumber: number | null;
  xRatio: number | null;
  yRatio: number | null;
  originalPdf: Buffer;
  originalHash: string;
  clientKeyId: string;
  clientPayload: string;
  clientSignature: string;
  clientSignedAt: Date;
}): Promise<SignRequestRecord> {
  const { rows } = await pool.query(
    `INSERT INTO public.sign_requests (
      id, client_id, lawyer_id, client_name, lawyer_name, file_name, status, stamp_style,
      page_number, x_ratio, y_ratio, original_pdf, original_hash,
      client_key_id, client_payload, client_signature, client_signed_at
    ) VALUES ($1, $2, $3, $4, $5, $6, 'MENUNGGU', $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
    RETURNING *;`,
    [
      params.id,
      params.clientId,
      params.lawyerId,
      params.clientName,
      params.lawyerName,
      params.fileName,
      params.stampStyle || 'full',
      params.pageNumber,
      params.xRatio,
      params.yRatio,
      params.originalPdf,
      params.originalHash,
      params.clientKeyId,
      params.clientPayload,
      params.clientSignature,
      params.clientSignedAt,
    ],
  );
  return rows[0];
}

export async function getSignRequestById(id: string): Promise<SignRequestRecord | null> {
  const { rows } = await pool.query(
    `SELECT *
     FROM public.sign_requests
     WHERE id = $1
     LIMIT 1;`,
    [id],
  );
  return rows[0] || null;
}

export async function listSignRequestsForUser(
  userId: string,
  role: UserRole,
): Promise<SignRequestSummary[]> {
  const whereClause =
    role === 'pengacara'
      ? 'WHERE client_id = $1 OR lawyer_id = $1'
      : 'WHERE client_id = $1';
  const { rows } = await pool.query(
    `SELECT id, client_id, lawyer_id, client_name, lawyer_name, file_name, status, stamp_style,
            page_number, x_ratio, y_ratio, original_hash, final_hash,
            client_key_id, client_payload, client_signature, client_signed_at,
            lawyer_key_id, lawyer_payload, lawyer_signature, lawyer_signed_at,
            reason, created_at, (final_pdf IS NOT NULL) AS has_final_pdf
     FROM public.sign_requests
     ${whereClause}
     ORDER BY created_at DESC;`,
    [userId],
  );
  return rows;
}

export async function approveSignRequestInTransaction(params: {
  requestId: string;
  lawyerId: string;
  lawyerKeyId: string;
  lawyerPayload: string;
  lawyerSignature: string;
  lawyerSignedAt: Date;
  finalPdf: Buffer;
  finalHash: string;
  clientEmail: string;
}): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows, rowCount } = await client.query(
      `UPDATE public.sign_requests
       SET status = 'DISETUJUI',
           final_pdf = $1,
           final_hash = $2,
           lawyer_key_id = $3,
           lawyer_payload = $4,
           lawyer_signature = $5,
           lawyer_signed_at = $6
       WHERE id = $7 AND lawyer_id = $8 AND status = 'MENUNGGU'
       RETURNING id, client_id, client_name, file_name, client_key_id, client_payload, client_signature;`,
      [
        params.finalPdf,
        params.finalHash,
        params.lawyerKeyId,
        params.lawyerPayload,
        params.lawyerSignature,
        params.lawyerSignedAt,
        params.requestId,
        params.lawyerId,
      ],
    );
    if ((rowCount ?? 0) === 0) {
      await client.query('ROLLBACK');
      return false;
    }

    const updated = rows[0];
    await client.query(
      `INSERT INTO public.documents (
        id, doc_hash, signature, user_id, signer_name, signer_email, file_name, key_id,
        hash_alg, sig_version, signed_payload, request_id, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'sha3-256', 2, $9, $1, 'valid');`,
      [
        updated.id,
        params.finalHash,
        updated.client_signature,
        updated.client_id,
        updated.client_name,
        params.clientEmail,
        updated.file_name,
        updated.client_key_id,
        updated.client_payload,
      ],
    );

    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function rejectSignRequest(params: {
  requestId: string;
  lawyerId: string;
  reason: string;
}): Promise<boolean> {
  const { rowCount } = await pool.query(
    `UPDATE public.sign_requests
     SET status = 'DITOLAK', reason = $1
     WHERE id = $2 AND lawyer_id = $3 AND status = 'MENUNGGU'
     RETURNING id;`,
    [params.reason, params.requestId, params.lawyerId],
  );
  return (rowCount ?? 0) > 0;
}

export async function cancelSignRequest(params: {
  requestId: string;
  clientId: string;
}): Promise<boolean> {
  const { rowCount } = await pool.query(
    `UPDATE public.sign_requests
     SET status = 'DIBATALKAN'
     WHERE id = $1 AND client_id = $2 AND status = 'MENUNGGU'
     RETURNING id;`,
    [params.requestId, params.clientId],
  );
  return (rowCount ?? 0) > 0;
}

export default pool;
