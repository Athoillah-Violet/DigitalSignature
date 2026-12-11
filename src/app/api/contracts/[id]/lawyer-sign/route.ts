import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isSameOrigin, requireContractParticipant } from '@/lib/contract-auth';
import { PinSchema } from '@/lib/validate';
import { unlockUserPrivateKey } from '@/lib/user-signing';
import { stampContractFinalPdf } from '@/lib/contract-pdf';
import { buildSignedPayload, sha3_256Hex, signPayloadSha3 } from '@/lib/crypto';
import { finalizeContractAsLawyer, listContractSignatures } from '@/lib/db';

const LawyerSignSchema = z.object({
  pin: PinSchema,
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json({ error: 'Permintaan lintas situs tidak diizinkan.' }, { status: 403 });
    }

    const { id } = await context.params;
    const access = await requireContractParticipant(id, 'lawyer');
    if (!access.ok) return access.response;

    const { contract, user } = access;
    if (contract.status !== 'MENUNGGU_PENGACARA' || !contract.draft_pdf || !contract.draft_hash) {
      return NextResponse.json(
        { error: `Kontrak berstatus ${contract.status}. Pengacara hanya dapat menandatangani setelah klien.` },
        { status: 400 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = LawyerSignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'PIN 6 angka wajib diisi.' },
        { status: 400 },
      );
    }

    const unlocked = await unlockUserPrivateKey(user.id, parsed.data.pin);
    if (!unlocked.ok) {
      return NextResponse.json({ error: unlocked.error }, { status: unlocked.status });
    }

    const signatures = await listContractSignatures(contract.id);
    const clientSig = signatures.find((s) => s.role === 'klien');
    const clientSignedAt = clientSig ? new Date(clientSig.signed_at) : new Date();
    const lawyerSignedAt = new Date();

    const { finalPdfBuffer } = await stampContractFinalPdf({
      draftPdfBuffer: contract.draft_pdf,
      contractId: contract.id,
      clientSignedAt,
      lawyerSignedAt,
    });
    const finalHash = sha3_256Hex(finalPdfBuffer);

    // Pengacara menandatangani hash draf DAN hash final sehingga keduanya terlindungi
    const combinedHash = `${contract.draft_hash}:${finalHash}`;
    const signedPayload = buildSignedPayload({
      docId: contract.id,
      docHash: combinedHash,
      userId: user.id,
      signerName: user.name,
      role: user.role,
      decision: 'FINAL_PENGACARA',
      signedAtIso: lawyerSignedAt.toISOString(),
    });
    const signature = signPayloadSha3(signedPayload, unlocked.privateKeyPem);

    const ok = await finalizeContractAsLawyer({
      contractId: contract.id,
      lawyerId: user.id,
      lawyerName: user.name,
      lawyerEmail: user.email,
      keyId: unlocked.keyId,
      finalPdf: finalPdfBuffer,
      finalHash,
      signedPayload,
      signature,
      signedAt: lawyerSignedAt,
    });
    if (!ok) {
      return NextResponse.json({ error: 'Status kontrak berubah, gagal memfinalisasi.' }, { status: 409 });
    }

    return NextResponse.json({ ok: true, status: 'FINAL', finalHash });
  } catch (err) {
    console.error('Error POST /api/contracts/[id]/lawyer-sign:', err);
    return NextResponse.json({ error: 'Gagal memproses tanda tangan pengacara.' }, { status: 500 });
  }
}
