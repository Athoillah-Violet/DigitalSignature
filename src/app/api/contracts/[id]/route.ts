import { NextResponse } from 'next/server';
import { requireContractParticipant } from '@/lib/contract-auth';
import { listContractAuditLogs, listContractSignatures } from '@/lib/db';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const access = await requireContractParticipant(id);
    if (!access.ok) return access.response;

    const { contract, user } = access;
    const [signatures, auditLogs] = await Promise.all([
      listContractSignatures(contract.id),
      listContractAuditLogs(contract.id),
    ]);

    return NextResponse.json({
      contract: {
        id: contract.id,
        client_id: contract.client_id,
        lawyer_id: contract.lawyer_id,
        client_name: contract.client_name,
        lawyer_name: contract.lawyer_name || 'Pengacara',
        service_type: contract.service_type,
        description: contract.description,
        fee: contract.fee,
        valid_until: contract.valid_until,
        status: contract.status,
        has_draft_pdf: Boolean(contract.draft_pdf),
        draft_hash: contract.draft_hash,
        has_final_pdf: Boolean(contract.final_pdf),
        final_hash: contract.final_hash,
        reason: contract.reason,
        created_at: contract.created_at,
      },
      viewer: {
        userId: user.id,
        role: user.role,
        isClient: contract.client_id === user.id,
        isLawyer: contract.lawyer_id === user.id,
      },
      signatures: signatures.map((s) => ({
        id: s.id,
        role: s.role,
        signer_name: s.signer_name,
        key_id: s.key_id,
        signed_at: s.signed_at,
      })),
      auditLogs,
    });
  } catch (err) {
    console.error('Error GET /api/contracts/[id]:', err);
    return NextResponse.json({ error: 'Gagal memuat detail kontrak.' }, { status: 500 });
  }
}
