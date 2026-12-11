import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isSameOrigin, requireContractParticipant } from '@/lib/contract-auth';
import { revokeFinalContract } from '@/lib/db';

const RevokeSchema = z.object({
  reason: z.string().trim().min(5, 'Alasan pencabutan wajib diisi (minimal 5 karakter).').max(500),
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
    if (contract.status !== 'FINAL') {
      return NextResponse.json(
        { error: 'Hanya kontrak berstatus FINAL yang dapat dicabut.' },
        { status: 400 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = RevokeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Alasan pencabutan wajib diisi.' },
        { status: 400 },
      );
    }

    const ok = await revokeFinalContract({
      contractId: contract.id,
      lawyerId: user.id,
      reason: parsed.data.reason,
    });
    if (!ok) {
      return NextResponse.json({ error: 'Status kontrak berubah, gagal mencabut.' }, { status: 409 });
    }

    return NextResponse.json({ ok: true, status: 'DICABUT' });
  } catch (err) {
    console.error('Error POST /api/contracts/[id]/revoke:', err);
    return NextResponse.json({ error: 'Gagal mencabut kontrak.' }, { status: 500 });
  }
}
