import { NextResponse } from 'next/server';
import { requireContractParticipant } from '@/lib/contract-auth';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const access = await requireContractParticipant(id);
    if (!access.ok) return access.response;

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') === 'final' ? 'final' : 'draft';
    const buffer = type === 'final' ? access.contract.final_pdf : access.contract.draft_pdf;

    if (!buffer) {
      return NextResponse.json(
        { error: `Berkas PDF ${type} belum tersedia.` },
        { status: 404 },
      );
    }

    const fileName = `kontrak-${access.contract.id}-${type}.pdf`;
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`,
      },
    });
  } catch (err) {
    console.error('Error GET /api/contracts/[id]/pdf:', err);
    return NextResponse.json({ error: 'Gagal mengunduh PDF kontrak.' }, { status: 500 });
  }
}
