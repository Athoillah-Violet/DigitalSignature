import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { validatePdfBuffer, SignFormSchema } from '@/lib/validate';
import { stampPdfWithQr, generateDocumentId, hasVeritasMarker } from '@/lib/pdf';
import {
  sha256Hex,
  sha3_256Hex,
  buildSignedPayload,
  signPayloadSha3,
} from '@/lib/crypto';
import { insertDocument, findDocumentByHashes } from '@/lib/db';
import { unlockUserPrivateKey } from '@/lib/user-signing';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export async function POST(request: Request) {
  try {
    // 0. Rate Limiting Sederhana (Maks 15 permintaan tanda tangan per menit per IP)
    const clientIp = getClientIp(request.headers);
    const rateLimit = checkRateLimit(clientIp, 'sign', {
      windowMs: 60 * 1000,
      maxRequests: 15,
    });
    if (!rateLimit.success) {
      return NextResponse.json(
        {
          error: 'Terlalu banyak permintaan tanda tangan. Silakan tunggu beberapa saat sebelum mencoba lagi.',
        },
        {
          status: 429,
          headers: {
            'Retry-After': Math.ceil((rateLimit.resetTime - Date.now()) / 1000).toString(),
          },
        }
      );
    }

    // 1. Verifikasi Autentikasi Pengguna (Wajib Login & Hanya Peran Pengacara)
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Akses ditolak. Anda harus masuk dengan akun Google terlebih dahulu.' },
        { status: 401 }
      );
    }
    if (user.role !== 'pengacara') {
      return NextResponse.json(
        { error: 'Akses ditolak. Tanda tangan langsung hanya untuk akun pengacara. Klien wajib mengajukan melalui pengacara.' },
        { status: 403 }
      );
    }

    // 2. Pemeriksaan Header Origin (CSRF Protection)
    const origin = request.headers.get('origin');
    const host = request.headers.get('host');
    if (origin && host) {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        return NextResponse.json(
          { error: 'Permintaan lintas situs (Cross-Origin) tidak diizinkan.' },
          { status: 403 }
        );
      }
    }

    // 3. Baca multipart form data
    const formData = await request.formData();
    const file = formData.get('file');

    if (!file || !(file instanceof Blob)) {
      return NextResponse.json(
        { error: 'Berkas PDF wajib diunggah.' },
        { status: 400 }
      );
    }

    const rawPlacement = formData.get('placement') || 'last';
    const rawStampStyle = formData.get('stampStyle') || 'full';
    const rawPageNumber = formData.get('pageNumber');
    const rawXRatio = formData.get('xRatio');
    const rawYRatio = formData.get('yRatio');
    const rawPin = formData.get('pin');

    const parsedParams = SignFormSchema.safeParse({
      placement: rawPlacement,
      stampStyle: rawStampStyle,
      fileName: file instanceof File ? file.name : undefined,
      pageNumber: rawPageNumber !== null && rawPageNumber !== '' ? rawPageNumber : undefined,
      xRatio: rawXRatio !== null && rawXRatio !== '' ? rawXRatio : undefined,
      yRatio: rawYRatio !== null && rawYRatio !== '' ? rawYRatio : undefined,
      pin: typeof rawPin === 'string' && rawPin !== '' ? rawPin : undefined,
    });

    if (!parsedParams.success) {
      return NextResponse.json(
        { error: 'Parameter form tidak valid.', details: parsedParams.error.flatten() },
        { status: 400 }
      );
    }

    if (!parsedParams.data.pin) {
      return NextResponse.json(
        { error: 'PIN 6 angka wajib diisi untuk menandatangani dokumen.' },
        { status: 400 }
      );
    }

    // 4. Validasi format berkas & magic bytes '%PDF-'
    const arrayBuffer = await file.arrayBuffer();
    const originalPdfBuffer = Buffer.from(arrayBuffer);

    const validation = validatePdfBuffer(originalPdfBuffer);
    if (!validation.valid) {
      return NextResponse.json(
        { error: validation.error },
        { status: 400 }
      );
    }

    // 4b. Anti-dobel: tolak bila hash file sudah terdaftar di DB atau ada penanda VERITAS: di keywords
    const origSha256 = sha256Hex(originalPdfBuffer);
    const origSha3 = sha3_256Hex(originalPdfBuffer);
    const [existingDoc, hasMarker] = await Promise.all([
      findDocumentByHashes([origSha256, origSha3]),
      hasVeritasMarker(originalPdfBuffer),
    ]);

    if (existingDoc || hasMarker) {
      return NextResponse.json(
        {
          error:
            'Dokumen ini sudah pernah ditandatangani di VERITAS dan tidak dapat ditandatangani ulang.',
        },
        { status: 400 }
      );
    }

    // 4c. Buka kunci privat pengguna dengan PIN 6 angka (maks 5x salah -> kunci 15 menit)
    const unlocked = await unlockUserPrivateKey(user.id, parsedParams.data.pin);
    if (!unlocked.ok) {
      return NextResponse.json(
        { error: unlocked.error },
        { status: unlocked.status }
      );
    }

    // 5. Generate ID Dokumen unik pendek
    const docId = generateDocumentId();
    const signedAt = new Date();

    // 6. Tempelkan QR Code & teks metadata ke PDF
    const { stampedPdfBuffer, verificationUrl } = await stampPdfWithQr({
      pdfBuffer: originalPdfBuffer,
      docId,
      signerName: user.name,
      signedAt,
      placement: parsedParams.data.placement,
      stampStyle: parsedParams.data.stampStyle,
      pageNumber: parsedParams.data.pageNumber,
      xRatio: parsedParams.data.xRatio,
      yRatio: parsedParams.data.yRatio,
    });

    // 7. Hitung nilai SHA3-256 dari PDF final (yang sudah ada QR code)
    const docHash = sha3_256Hex(stampedPdfBuffer);

    // 8. Bangun payload kanonik dan tanda tangani dengan kunci privat pengguna (sig_version = 2)
    const signedPayload = buildSignedPayload({
      docId,
      docHash,
      userId: user.id,
      signerName: user.name,
      role: user.role,
      decision: 'TTD_UMUM',
      signedAtIso: signedAt.toISOString(),
    });
    const signature = signPayloadSha3(signedPayload, unlocked.privateKeyPem);

    // 9. Simpan rekaman verifikasi ke database PostgreSQL
    const fileName = file instanceof File ? file.name : 'dokumen.pdf';
    await insertDocument({
      id: docId,
      doc_hash: docHash,
      signature,
      user_id: user.id,
      signer_name: user.name,
      signer_email: user.email,
      file_name: fileName,
      key_id: unlocked.keyId,
      hash_alg: 'sha3-256',
      sig_version: 2,
      signed_payload: signedPayload,
    });

    // 10. Kembalikan berkas PDF final untuk diunduh langsung
    // Nama file hasil: [nama-asli]-signed-veritas.pdf
    const safeBaseName = fileName.replace(/\.[^/.]+$/, '');
    const outputFileName = `${safeBaseName}-signed-veritas.pdf`;

    return new Response(new Uint8Array(stampedPdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(outputFileName)}"`,
        'x-veritas-doc-id': docId,
        'x-veritas-doc-hash': docHash,
        'x-veritas-verify-url': verificationUrl,
      },
    });
  } catch (error) {
    console.error('Error saat proses penandatanganan:', error);
    return NextResponse.json(
      { error: 'Terjadi kesalahan pada server saat memproses tanda tangan dokumen.' },
      { status: 500 }
    );
  }
}
