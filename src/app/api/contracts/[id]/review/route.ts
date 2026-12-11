import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isSameOrigin, requireContractParticipant } from '@/lib/contract-auth';
import { generateContractDraftPdf } from '@/lib/contract-pdf';
import { sha3_256Hex } from '@/lib/crypto';
import { rejectContract, reviewContractToDraft } from '@/lib/db';

const ReviewSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('approve'),
    fee: z.coerce.number().min(0, 'Biaya tidak boleh negatif.'),
    validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal berlaku harus YYYY-MM-DD.'),
  }),
  z.object({
    decision: z.literal('reject'),
    reason: z.string().trim().min(5, 'Alasan penolakan minimal 5 karakter.').max(500),
  }),
]);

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
    if (contract.status !== 'DIAJUKAN') {
      return NextResponse.json(
        { error: `Kontrak berstatus ${contract.status}, tidak dapat ditinjau ulang.` },
        { status: 400 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = ReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Data tinjauan tidak valid.' },
        { status: 400 },
      );
    }

    if (parsed.data.decision === 'reject') {
      const ok = await rejectContract({
        contractId: contract.id,
        actorId: user.id,
        expectedStatus: 'DIAJUKAN',
        reason: parsed.data.reason,
      });
      if (!ok) {
        return NextResponse.json({ error: 'Status kontrak berubah, gagal menolak.' }, { status: 409 });
      }
      return NextResponse.json({ ok: true, status: 'DITOLAK' });
    }

    const draftPdf = await generateContractDraftPdf({
      contractId: contract.id,
      clientName: contract.client_name,
      lawyerName: contract.lawyer_name || user.name,
      serviceType: contract.service_type,
      description: contract.description,
      fee: parsed.data.fee,
      validUntil: parsed.data.validUntil,
      createdAt: new Date(contract.created_at),
    });
    const draftHash = sha3_256Hex(draftPdf);

    const ok = await reviewContractToDraft({
      contractId: contract.id,
      lawyerId: user.id,
      fee: parsed.data.fee,
      validUntil: parsed.data.validUntil,
      draftPdf,
      draftHash,
    });
    if (!ok) {
      return NextResponse.json({ error: 'Status kontrak berubah, gagal membuat draf.' }, { status: 409 });
    }

    return NextResponse.json({ ok: true, status: 'MENUNGGU_KLIEN' });
  } catch (err) {
    console.error('Error POST /api/contracts/[id]/review:', err);
    return NextResponse.json({ error: 'Gagal memproses tinjauan pengacara.' }, { status: 500 });
  }
}
