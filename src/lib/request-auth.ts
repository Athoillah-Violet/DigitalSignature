import { NextResponse } from 'next/server';
import { getCurrentUser, type AppUser } from '@/lib/auth';
import { getSignRequestById, type SignRequestRecord } from '@/lib/db';

export async function requireSignRequestParticipant(
  requestId: string,
  requiredRole?: 'client' | 'lawyer',
): Promise<
  | { ok: true; user: AppUser; signRequest: SignRequestRecord; isClient: boolean; isLawyer: boolean }
  | { ok: false; response: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Akses ditolak. Silakan login terlebih dahulu.' }, { status: 401 }),
    };
  }
  if (user.role === 'admin') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Akses ditolak. Admin tidak diizinkan mengakses pengajuan dokumen.' },
        { status: 403 },
      ),
    };
  }

  const signRequest = await getSignRequestById(requestId);
  if (!signRequest) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Pengajuan tidak ditemukan.' }, { status: 404 }),
    };
  }

  const isClient = signRequest.client_id === user.id;
  const isAssignedLawyer = signRequest.lawyer_id === user.id;

  if (!isClient && !isAssignedLawyer) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Pengajuan tidak ditemukan.' }, { status: 404 }),
    };
  }

  if (isAssignedLawyer && !isClient && user.role !== 'pengacara') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Akses ditolak. Peran pengacara Anda tidak aktif.' },
        { status: 403 },
      ),
    };
  }

  const isActiveLawyer = isAssignedLawyer && user.role === 'pengacara';

  if (requiredRole === 'client' && !isClient) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Aksi ini hanya dapat dilakukan oleh klien pengaju.' },
        { status: 403 },
      ),
    };
  }

  if (requiredRole === 'lawyer' && !isActiveLawyer) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Aksi ini hanya dapat dilakukan oleh pengacara aktif yang ditunjuk.' },
        { status: 403 },
      ),
    };
  }

  return { ok: true, user, signRequest, isClient, isLawyer: isActiveLawyer };
}
