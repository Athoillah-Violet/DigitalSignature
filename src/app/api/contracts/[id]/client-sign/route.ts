import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isSameOrigin, requireContractParticipant } from '@/lib/contract-auth';
import { PinSchema } from '@/lib/validate';
import { unlockUserPrivateKey } from '@/lib/user-signing';
import { buildSignedPayload, signPayloadSha3 } from '@/lib/crypto';
import { rejectContract, signContractAsClient } from '@/lib/db';

const ClientSignSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('sign'),
    pin: PinSchema,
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
    const access = await requireContractParticipant(id, 'client');
    if (!access.ok) return access.response;

    const { contract, user } = access;
    if (contract.status !== 'MENUNGGU_KLIEN' || !contract.draft_hash) {
      return NextResponse.json(
        { error: `Kontrak berstatus ${contract.status}, belum/tidak dapat ditandatangani klien.` },
        { status: 400 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = ClientSignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Data aksi klien tidak valid.' },
        { status: 400 },
      );
    }

    if (parsed.data.decision === 'reject') {
      const ok = await rejectContract({
        contractId: contract.id,
        actorId: user.id,
        expectedStatus: 'MENUNGGU_KLIEN',
        reason: parsed.data.reason,
      });
      if (!ok) {
        return NextResponse.json({ error: 'Status kontrak berubah, gagal menolak.' }, { status: 409 });
      }
      return NextResponse.json({ ok: true, status: 'DITOLAK' });
    }

    const unlocked = await unlockUserPrivateKey(user.id, parsed.data.pin);
    if (!unlocked.ok) {
      return NextResponse.json({ error: unlocked.error }, { status: unlocked.status });
    }

    const signedAt = new Date();
    // Klien menandatangani hash draf kontrak
    const signedPayload = buildSignedPayload({
      docId: contract.id,
      docHash: contract.draft_hash,
      userId: user.id,
      signerName: user.name,
      role: user.role,
      decision: 'SETUJU_DRAF',
      signedAtIso: signedAt.toISOString(),
    });
    const signature = signPayloadSha3(signedPayload, unlocked.privateKeyPem);

    const ok = await signContractAsClient({
      contractId: contract.id,
      clientId: user.id,
      signerName: user.name,
      keyId: unlocked.keyId,
      signedPayload,
      signature,
      signedAt,
    });
    if (!ok) {
      return NextResponse.json({ error: 'Status kontrak berubah, gagal menandatangani.' }, { status: 409 });
    }

    return NextResponse.json({ ok: true, status: 'MENUNGGU_PENGACARA' });
  } catch (err) {
    console.error('Error POST /api/contracts/[id]/client-sign:', err);
    return NextResponse.json({ error: 'Gagal memproses tanda tangan klien.' }, { status: 500 });
  }
}
