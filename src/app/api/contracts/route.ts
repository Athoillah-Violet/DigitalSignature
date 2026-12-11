import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { generateDocumentId } from '@/lib/pdf';
import { createContract, getProfileByUserId, listContractsForUser } from '@/lib/db';
import { isSameOrigin } from '@/lib/contract-auth';

const CreateContractSchema = z.object({
  clientName: z.string().trim().min(2, 'Nama klien wajib diisi.').max(120),
  lawyerId: z.string().uuid('Pengacara tidak valid.'),
  serviceType: z.string().trim().min(2, 'Jenis layanan wajib diisi.').max(120),
  description: z.string().trim().min(10, 'Uraian perkara minimal 10 karakter.').max(2000),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Akses ditolak.' }, { status: 401 });
    }
    if (user.role === 'admin') {
      return NextResponse.json(
        { error: 'Admin tidak diizinkan melihat daftar atau isi kontrak.' },
        { status: 403 },
      );
    }

    const contracts = await listContractsForUser(user.id);
    return NextResponse.json({ contracts, role: user.role, userId: user.id });
  } catch (err) {
    console.error('Error GET /api/contracts:', err);
    return NextResponse.json({ error: 'Gagal memuat daftar kontrak.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Akses ditolak.' }, { status: 401 });
    }
    if (user.role !== 'klien') {
      return NextResponse.json(
        { error: 'Hanya akun dengan peran klien yang dapat mengajukan kontrak baru.' },
        { status: 403 },
      );
    }
    if (!isSameOrigin(request)) {
      return NextResponse.json({ error: 'Permintaan lintas situs tidak diizinkan.' }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const parsed = CreateContractSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Input pengajuan kontrak tidak valid.' },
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

    const contractId = generateDocumentId();
    const contract = await createContract({
      id: contractId,
      clientId: user.id,
      lawyerId: lawyer.user_id,
      clientName: parsed.data.clientName,
      serviceType: parsed.data.serviceType,
      description: parsed.data.description,
    });

    return NextResponse.json({ ok: true, id: contract.id }, { status: 201 });
  } catch (err) {
    console.error('Error POST /api/contracts:', err);
    return NextResponse.json({ error: 'Gagal mengajukan kontrak.' }, { status: 500 });
  }
}
