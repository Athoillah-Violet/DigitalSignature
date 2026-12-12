import { NextResponse } from 'next/server';
import { isSameOrigin } from '@/lib/contract-auth';
import { requireSignRequestParticipant } from '@/lib/request-auth';
import { SignRequestDecisionSchema } from '@/lib/validate';
import {
  approveSignRequestInTransaction,
  cancelSignRequest,
  getProfileByUserId,
  getUserKeyById,
  rejectSignRequest,
} from '@/lib/db';
import { unlockUserPrivateKey } from '@/lib/user-signing';
import { verifyClientRequestSignature } from '@/lib/request-verify';
import { stampPdfWithQr } from '@/lib/pdf';
import { buildSignedPayload, sha3_256Hex, signPayloadSha3 } from '@/lib/crypto';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const clientIp = getClientIp(request.headers);
    const rateLimit = checkRateLimit(clientIp, 'sign-request-decision', {
      windowMs: 60 * 1000,
      maxRequests: 25,
    });
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Terlalu banyak permintaan keputusan. Silakan tunggu beberapa saat.' },
        {
          status: 429,
          headers: {
            'Retry-After': Math.ceil((rateLimit.resetTime - Date.now()) / 1000).toString(),
          },
        },
      );
    }

    if (!isSameOrigin(request)) {
      return NextResponse.json({ error: 'Permintaan lintas situs tidak diizinkan.' }, { status: 403 });
    }

    const { id } = await context.params;
    const access = await requireSignRequestParticipant(id);
    if (!access.ok) return access.response;

    const { user, signRequest, isClient, isLawyer } = access;

    const body = await request.json().catch(() => null);
    const parsed = SignRequestDecisionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Aksi keputusan tidak valid.' },
        { status: 400 },
      );
    }

    if (signRequest.status !== 'MENUNGGU') {
      return NextResponse.json(
        { error: `Pengajuan sudah berstatus ${signRequest.status} dan tidak dapat diproses lagi.` },
        { status: 409 },
      );
    }

    if (parsed.data.action === 'cancel') {
      if (!isClient) {
        return NextResponse.json(
          { error: 'Hanya klien pengaju yang dapat membatalkan pengajuan.' },
          { status: 403 },
        );
      }
      const ok = await cancelSignRequest({ requestId: signRequest.id, clientId: user.id });
      if (!ok) {
        return NextResponse.json({ error: 'Status pengajuan sudah berubah.' }, { status: 409 });
      }
      return NextResponse.json({ ok: true, status: 'DIBATALKAN' });
    }

    if (!isLawyer) {
      return NextResponse.json(
        { error: 'Hanya pengacara aktif yang ditunjuk yang dapat menyetujui atau menolak pengajuan.' },
        { status: 403 },
      );
    }

    if (parsed.data.action === 'reject') {
      const ok = await rejectSignRequest({
        requestId: signRequest.id,
        lawyerId: user.id,
        reason: parsed.data.reason,
      });
      if (!ok) {
        return NextResponse.json({ error: 'Status pengajuan sudah berubah.' }, { status: 409 });
      }
      return NextResponse.json({ ok: true, status: 'DITOLAK' });
    }

    // action === 'approve'
    // 1. Verifikasi integritas PDF asli & tanda tangan klien sebelum menyetujui
    const clientKey = await getUserKeyById(signRequest.client_key_id);
    const clientVerify = verifyClientRequestSignature({ request: signRequest, clientKey });
    if (!clientVerify.ok) {
      return NextResponse.json({ error: clientVerify.error }, { status: 400 });
    }

    const clientProfile = await getProfileByUserId(signRequest.client_id);
    if (!clientProfile) {
      return NextResponse.json({ error: 'Profil klien pengaju tidak ditemukan.' }, { status: 400 });
    }

    // 2. Buka kunci privat pengacara dengan PIN 6 angka
    const unlocked = await unlockUserPrivateKey(user.id, parsed.data.pin);
    if (!unlocked.ok) {
      return NextResponse.json({ error: unlocked.error }, { status: unlocked.status });
    }

    // 3. Tempel stempel dua nama (klien & pengacara) pada PDF asli
    const lawyerSignedAt = new Date();
    const { stampedPdfBuffer } = await stampPdfWithQr({
      pdfBuffer: signRequest.original_pdf,
      docId: signRequest.id,
      signerName: signRequest.client_name,
      lawyerName: user.name,
      signedAt: lawyerSignedAt,
      placement: 'last',
      stampStyle: signRequest.stamp_style || 'full',
      pageNumber: signRequest.page_number ?? undefined,
      xRatio: signRequest.x_ratio ?? undefined,
      yRatio: signRequest.y_ratio ?? undefined,
    });

    const finalHash = sha3_256Hex(stampedPdfBuffer);

    // 4. Bangun payload pengacara: <hash asli>:<hash final>, decision = SETUJU_TTD
    const lawyerPayload = buildSignedPayload({
      docId: signRequest.id,
      docHash: `${clientVerify.computedOriginalHash}:${finalHash}`,
      userId: user.id,
      signerName: user.name,
      role: 'pengacara',
      decision: 'SETUJU_TTD',
      signedAtIso: lawyerSignedAt.toISOString(),
    });
    const lawyerSignature = signPayloadSha3(lawyerPayload, unlocked.privateKeyPem);

    // 5. Simpan update sign_requests + insert documents dalam satu transaksi atomik
    const ok = await approveSignRequestInTransaction({
      requestId: signRequest.id,
      lawyerId: user.id,
      lawyerKeyId: unlocked.keyId,
      lawyerPayload,
      lawyerSignature,
      lawyerSignedAt,
      finalPdf: stampedPdfBuffer,
      finalHash,
      clientEmail: clientProfile.email,
    });

    if (!ok) {
      return NextResponse.json(
        { error: 'Pengajuan sudah diproses sebelumnya dan tidak dapat disetujui ulang.' },
        { status: 409 },
      );
    }

    return NextResponse.json({
      ok: true,
      status: 'DISETUJUI',
      finalHash,
    });
  } catch (err) {
    console.error('Error POST /api/requests/[id]/decision:', err);
    return NextResponse.json({ error: 'Gagal memproses keputusan pengajuan.' }, { status: 500 });
  }
}
