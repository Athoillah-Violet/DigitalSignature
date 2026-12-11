import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { listLawyers } from '@/lib/db';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Akses ditolak.' }, { status: 401 });
    }
    if (user.role === 'admin') {
      return NextResponse.json({ error: 'Admin tidak dapat mengakses modul kontrak.' }, { status: 403 });
    }

    const lawyers = await listLawyers();
    return NextResponse.json({
      lawyers: lawyers.filter((l) => l.user_id !== user.id),
    });
  } catch (err) {
    console.error('Error GET /api/lawyers:', err);
    return NextResponse.json({ error: 'Gagal memuat daftar pengacara.' }, { status: 500 });
  }
}
