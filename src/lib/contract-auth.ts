import { NextResponse } from 'next/server';
import { getCurrentUser, type AppUser } from '@/lib/auth';
import { getContractById, type ContractRecord } from '@/lib/db';

export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function requireContractParticipant(
  contractId: string,
  requiredRole?: 'client' | 'lawyer',
): Promise<
  | { ok: true; user: AppUser; contract: ContractRecord }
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
        { error: 'Akses ditolak. Admin tidak diizinkan melihat atau mengakses isi kontrak.' },
        { status: 403 },
      ),
    };
  }

  const contract = await getContractById(contractId);
  if (!contract) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Kontrak tidak ditemukan.' }, { status: 404 }),
    };
  }

  const isClient = contract.client_id === user.id;
  const isLawyer = contract.lawyer_id === user.id;

  if (!isClient && !isLawyer) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Akses ditolak. Anda bukan pihak dalam kontrak ini.' },
        { status: 403 },
      ),
    };
  }

  if (requiredRole === 'client' && !isClient) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Aksi ini hanya dapat dilakukan oleh klien terkait.' },
        { status: 403 },
      ),
    };
  }

  if (requiredRole === 'lawyer' && !isLawyer) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Aksi ini hanya dapat dilakukan oleh pengacara yang menangani kontrak.' },
        { status: 403 },
      ),
    };
  }

  return { ok: true, user, contract };
}
