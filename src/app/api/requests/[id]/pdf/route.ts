import { NextResponse } from 'next/server';
import { requireSignRequestParticipant } from '@/lib/request-auth';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const access = await requireSignRequestParticipant(id);
    if (!access.ok) return access.response;

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') === 'final' ? 'final' : 'original';
    const buffer =
      type === 'final' ? access.signRequest.final_pdf : access.signRequest.original_pdf;

    if (!buffer) {
      return NextResponse.json(
        { error: `Berkas PDF ${type} belum tersedia.` },
        { status: 404 },
      );
    }

    const baseName = access.signRequest.file_name.replace(/\.[^/.]+$/, '');
    const fileName =
      type === 'final'
        ? `${baseName}-signed-veritas.pdf`
        : `${baseName}-original.pdf`;

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(fileName)}"`,
      },
    });
  } catch (err) {
    console.error('Error GET /api/requests/[id]/pdf:', err);
    return NextResponse.json({ error: 'Gagal mengunduh berkas PDF pengajuan.' }, { status: 500 });
  }
}
