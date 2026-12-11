import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { listAllProfiles, updateUserRole } from '@/lib/db';

const UpdateRoleSchema = z.object({
  userId: z.string().uuid('ID pengguna tidak valid.'),
  role: z.enum(['klien', 'pengacara', 'admin']),
});

function checkSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Akses ditolak.' }, { status: 401 });
    }
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya admin yang dapat melihat daftar akun.' },
        { status: 403 },
      );
    }

    const users = await listAllProfiles();
    return NextResponse.json({ users });
  } catch (err) {
    console.error('Error GET /api/admin/users:', err);
    return NextResponse.json(
      { error: 'Gagal memuat daftar pengguna.' },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Akses ditolak.' }, { status: 401 });
    }
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya admin yang dapat mengubah peran akun.' },
        { status: 403 },
      );
    }
    if (!checkSameOrigin(request)) {
      return NextResponse.json(
        { error: 'Permintaan lintas situs tidak diizinkan.' },
        { status: 403 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = UpdateRoleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Data peran tidak valid.' },
        { status: 400 },
      );
    }

    const updated = await updateUserRole(parsed.data.userId, parsed.data.role);
    if (!updated) {
      return NextResponse.json(
        { error: 'Akun tidak ditemukan.' },
        { status: 404 },
      );
    }

    return NextResponse.json({ ok: true, user: updated });
  } catch (err) {
    console.error('Error PATCH /api/admin/users:', err);
    return NextResponse.json(
      { error: 'Gagal memperbarui peran akun.' },
      { status: 500 },
    );
  }
}
