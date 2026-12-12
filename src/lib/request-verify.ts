import {
  getUserKeyById,
  type SignRequestRecord,
  type UserKeyRecord,
} from '@/lib/db';
import { safeEqual, sha3_256Hex, verifyPayloadSha3 } from '@/lib/crypto';

export interface ParsedSignedPayload {
  docId: string;
  docHash: string;
  userId: string;
  signerName: string;
  role: string;
  decision: string;
  signedAtIso: string;
}

export function parseSignedPayload(payloadStr: string | null | undefined): ParsedSignedPayload | null {
  if (!payloadStr) return null;
  try {
    const arr = JSON.parse(payloadStr);
    if (!Array.isArray(arr) || arr.length !== 7) return null;
    if (!arr.every((v) => typeof v === 'string')) return null;
    return {
      docId: arr[0],
      docHash: arr[1],
      userId: arr[2],
      signerName: arr[3],
      role: arr[4],
      decision: arr[5],
      signedAtIso: arr[6],
    };
  } catch {
    return null;
  }
}

function sameTimestamp(isoStr: string, dbDate: Date | string | null | undefined): boolean {
  if (!dbDate) return false;
  const a = new Date(isoStr).getTime();
  const b = new Date(dbDate).getTime();
  return Number.isFinite(a) && Number.isFinite(b) && a === b;
}

export interface VerifyClientPayloadParams {
  request: SignRequestRecord;
  clientKey: UserKeyRecord | null;
}

/**
 * Memeriksa keutuhan hash original_pdf, kepemilikan kunci klien, signature RSA SHA3-256,
 * dan seluruh isi payload klien terhadap data pengajuan saat ini.
 */
export function verifyClientRequestSignature({
  request,
  clientKey,
}: VerifyClientPayloadParams): { ok: true; computedOriginalHash: string } | { ok: false; error: string } {
  const computedOriginalHash = sha3_256Hex(request.original_pdf);
  if (!safeEqual(computedOriginalHash, request.original_hash)) {
    return { ok: false, error: 'Hash PDF asli pengajuan tidak cocok dengan isi berkas tersimpan.' };
  }

  if (!clientKey || clientKey.user_id !== request.client_id) {
    return { ok: false, error: 'Kunci publik klien tidak ditemukan atau bukan milik klien terkait.' };
  }

  if (!verifyPayloadSha3(request.client_payload, request.client_signature, clientKey.public_key_pem)) {
    return { ok: false, error: 'Signature kriptografis klien tidak valid.' };
  }

  const parsed = parseSignedPayload(request.client_payload);
  if (!parsed) {
    return { ok: false, error: 'Format payload klien tidak valid.' };
  }

  const expectedDecision = `AJUKAN_TTD:${request.lawyer_id}`;
  const payloadMatches =
    parsed.docId === request.id &&
    safeEqual(parsed.docHash, computedOriginalHash) &&
    parsed.userId === request.client_id &&
    parsed.signerName === request.client_name &&
    parsed.role === 'klien' &&
    parsed.decision === expectedDecision &&
    sameTimestamp(parsed.signedAtIso, request.client_signed_at);

  if (!payloadMatches) {
    return { ok: false, error: 'Isi payload klien tidak cocok dengan data pengajuan saat ini.' };
  }

  return { ok: true, computedOriginalHash };
}

export interface VerifyApprovedRequestParams {
  request: SignRequestRecord;
  expectedFinalHash: string;
}

/**
 * Memverifikasi kedua penanda tangan (klien & pengacara) pada pengajuan yang telah disetujui,
 * termasuk kepemilikan kunci, hitung ulang hash original_pdf, dan seluruh isi kedua payload.
 */
export async function verifyApprovedSignRequest(
  { request, expectedFinalHash }: VerifyApprovedRequestParams,
): Promise<boolean> {
  if (request.status !== 'DISETUJUI') return false;
  if (!request.final_hash || !safeEqual(request.final_hash, expectedFinalHash)) {
    return false;
  }

  const clientKey = await getUserKeyById(request.client_key_id);
  const clientCheck = verifyClientRequestSignature({ request, clientKey });
  if (!clientCheck.ok) return false;

  if (
    !request.lawyer_key_id ||
    !request.lawyer_payload ||
    !request.lawyer_signature ||
    !request.lawyer_signed_at
  ) {
    return false;
  }

  const lawyerKey = await getUserKeyById(request.lawyer_key_id);
  if (!lawyerKey || lawyerKey.user_id !== request.lawyer_id) {
    return false;
  }

  if (!verifyPayloadSha3(request.lawyer_payload, request.lawyer_signature, lawyerKey.public_key_pem)) {
    return false;
  }

  const parsedLawyer = parseSignedPayload(request.lawyer_payload);
  if (!parsedLawyer) return false;

  const expectedCombinedHash = `${clientCheck.computedOriginalHash}:${expectedFinalHash}`;
  return (
    parsedLawyer.docId === request.id &&
    safeEqual(parsedLawyer.docHash, expectedCombinedHash) &&
    parsedLawyer.userId === request.lawyer_id &&
    parsedLawyer.signerName === request.lawyer_name &&
    parsedLawyer.role === 'pengacara' &&
    parsedLawyer.decision === 'SETUJU_TTD' &&
    sameTimestamp(parsedLawyer.signedAtIso, request.lawyer_signed_at)
  );
}
