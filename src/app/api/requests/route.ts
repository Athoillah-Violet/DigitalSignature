import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import {
  createSignRequest,
  findDocumentByHashes,
  findPendingSignRequestByHash,
  getProfileByUserId,
  listSignRequestsForUser,
} from '@/lib/db';
import { isSameOrigin } from '@/lib/contract-auth';
import { CreateSignRequestSchema, validatePdfBuffer } from '@/lib/validate';
import { generateDocumentId, hasVeritasMarker, stampPdfWithQr } from '@/lib/pdf';
import { buildSignedPayload, sha256Hex, sha3_256Hex, signPayloadSha3 } from '@/lib/crypto';
import { unlockUserPrivateKey } from '@/lib/user-signing';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Akses ditolak. Silakan login terlebih dahulu.' }, { status: 401 });
    }
    if (user.role === 'admin') {
      return NextResponse.json(
        { error: 'Admin tidak diizinkan mengakses daftar pengajuan dokumen.' },
        { status: 403 },
      );
    }

    const requests = await listSignRequestsForUser(user.id, user.role);
    return NextResponse.json({ requests, role: user.role, userId: user.id });
  } catch (err) {
    console.error('Error GET /api/requests:', err);
    return NextResponse.json({ error: 'Gagal memuat daftar pengajuan.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const clientIp = getClientIp(request.headers);
    const rateLimit = checkRateLimit(clientIp, 'sign-requests', {
      windowMs: 60 * 1000,
      maxRequests: 15,
    });
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Terlalu banyak permintaan pengajuan. Silakan tunggu beberapa saat.' },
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

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Akses ditolak. Anda harus masuk dengan akun Google terlebih dahulu.' },
        { status: 401 },
      );
    }
    if (user.role !== 'klien') {
      return NextResponse.json(
        { error: 'Hanya akun dengan peran klien yang dapat mengajukan tanda tangan ke pengacara.' },
        { status: 403 },
      );
    }

    const formData = await request.formData();
    const file = formData.get('file');
    if (!file || !(file instanceof Blob)) {
      return NextResponse.json({ error: 'Berkas PDF wajib diunggah.' }, { status: 400 });
    }

    const rawLawyerId = formData.get('lawyerId');
    const rawStampStyle = formData.get('stampStyle') || 'full';
    const rawPageNumber = formData.get('pageNumber');
    const rawXRatio = formData.get('xRatio');
    const rawYRatio = formData.get('yRatio');
    const rawPin = formData.get('pin');

    const parsed = CreateSignRequestSchema.safeParse({
      lawyerId: typeof rawLawyerId === 'string' ? rawLawyerId : '',
      stampStyle: rawStampStyle,
      fileName: file instanceof File ? file.name : undefined,
      pageNumber: rawPageNumber !== null && rawPageNumber !== '' ? rawPageNumber : undefined,
      xRatio: rawXRatio !== null && rawXRatio !== '' ? rawXRatio : undefined,
      yRatio: rawYRatio !== null && rawYRatio !== '' ? rawYRatio : undefined,
      pin: typeof rawPin === 'string' ? rawPin : '',
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Parameter pengajuan tidak valid.' },
        { status: 400 },
      );
    }

    if (parsed.data.lawyerId === user.id) {
      return NextResponse.json(
        { error: 'Anda tidak dapat memilih diri sendiri sebagai pengacara.' },
        { status: 400 },
      );
    }

    const lawyer = await getProfileByUserId(parsed.data.lawyerId);
    if (!lawyer || lawyer.role !== 'pengacara') {
      return NextResponse.json(
        { error: 'Pengacara yang dipilih tidak ditemukan atau tidak berstatus pengacara.' },
        { status: 400 },
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const originalPdfBuffer = Buffer.from(arrayBuffer);

    const validation = validatePdfBuffer(originalPdfBuffer);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const origSha256 = sha256Hex(originalPdfBuffer);
    const origSha3 = sha3_256Hex(originalPdfBuffer);
    const [existingDoc, hasMarker, pendingReq] = await Promise.all([
      findDocumentByHashes([origSha256, origSha3]),
      hasVeritasMarker(originalPdfBuffer),
      findPendingSignRequestByHash(origSha3),
    ]);

    if (existingDoc || hasMarker) {
      return NextResponse.json(
        {
          error:
            'Dokumen ini sudah pernah ditandatangani di VERITAS dan tidak dapat diajukan ulang.',
        },
        { status: 400 },
      );
    }

    if (pendingReq) {
      return NextResponse.json(
        {
          error:
            'Dokumen yang sama masih berstatus MENUNGGU peninjauan pengacara dan belum dapat diajukan ulang.',
        },
        { status: 400 },
      );
    }

    const requestId = generateDocumentId();
    const clientSignedAt = new Date();

    // Uji tempel stempel terlebih dahulu tanpa menyimpan hasilnya agar PDF terkunci/rusak langsung terdeteksi klien
    try {
      await stampPdfWithQr({
        pdfBuffer: originalPdfBuffer,
        docId: requestId,
        signerName: user.name,
        lawyerName: lawyer.full_name,
        signedAt: clientSignedAt,
        placement: 'last',
        stampStyle: parsed.data.stampStyle,
        pageNumber: parsed.data.pageNumber,
        xRatio: parsed.data.xRatio,
        yRatio: parsed.data.yRatio,
      });
    } catch {
      return NextResponse.json(
        {
          error:
            'Berkas PDF rusak atau terkunci/terenkripsi sehingga tidak dapat distempel. Gunakan PDF lain yang tidak diproteksi kata sandi.',
        },
        { status: 400 },
      );
    }

    const unlocked = await unlockUserPrivateKey(user.id, parsed.data.pin);
    if (!unlocked.ok) {
      return NextResponse.json({ error: unlocked.error }, { status: unlocked.status });
    }

    const clientPayload = buildSignedPayload({
      docId: requestId,
      docHash: origSha3,
      userId: user.id,
      signerName: user.name,
      role: 'klien',
      decision: `AJUKAN_TTD:${lawyer.user_id}`,
      signedAtIso: clientSignedAt.toISOString(),
    });
    const clientSignature = signPayloadSha3(clientPayload, unlocked.privateKeyPem);

    const fileName = (file instanceof File ? file.name : 'dokumen.pdf') || 'dokumen.pdf';
    await createSignRequest({
      id: requestId,
      clientId: user.id,
      lawyerId: lawyer.user_id,
      clientName: user.name,
      lawyerName: lawyer.full_name,
      fileName: fileName.slice(0, 255),
      stampStyle: parsed.data.stampStyle,
      pageNumber: parsed.data.pageNumber ?? null,
      xRatio: parsed.data.xRatio ?? null,
      yRatio: parsed.data.yRatio ?? null,
      originalPdf: originalPdfBuffer,
      originalHash: origSha3,
      clientKeyId: unlocked.keyId,
      clientPayload,
      clientSignature,
      clientSignedAt,
    });

    return NextResponse.json({ ok: true, id: requestId }, { status: 201 });
  } catch (err) {
    console.error('Error POST /api/requests:', err);
    return NextResponse.json({ error: 'Gagal mengirim pengajuan tanda tangan.' }, { status: 500 });
  }
}
