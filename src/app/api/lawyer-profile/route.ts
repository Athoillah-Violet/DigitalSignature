import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getLawyerProfile, upsertLawyerProfile } from '@/lib/db';
import { isSameOrigin } from '@/lib/contract-auth';
import { LawyerProfileSchema, validatePhotoDataUrl } from '@/lib/validate';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Akses ditolak. Silakan login terlebih dahulu.' }, { status: 401 });
    }
    if (user.role !== 'pengacara') {
      return NextResponse.json(
        { error: 'Hanya akun dengan peran pengacara yang memiliki profil pengacara.' },
        { status: 403 },
      );
    }

    const profile = await getLawyerProfile(user.id);
    return NextResponse.json({
      profile: {
        user_id: user.id,
        full_name: user.name,
        photo: profile?.photo ?? null,
        specialties: profile?.specialties ?? '',
        experience_years: profile?.experience_years ?? null,
        bio: profile?.bio ?? '',
        office: profile?.office ?? '',
        city: profile?.city ?? '',
        rate: profile?.rate ?? '',
        updated_at: profile?.updated_at ?? null,
      },
    });
  } catch (err) {
    console.error('Error GET /api/lawyer-profile:', err);
    return NextResponse.json({ error: 'Gagal memuat profil pengacara.' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const clientIp = getClientIp(request.headers);
    const rateLimit = checkRateLimit(clientIp, 'lawyer-profile', {
      windowMs: 60 * 1000,
      maxRequests: 20,
    });
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Terlalu banyak pembaruan profil. Silakan tunggu beberapa saat.' },
        {
          status: 429,
          headers: {
            'Retry-After': Math.ceil((rateLimit.resetTime - Date.now()) / 1000).toString(),
          },
        },
      );
    }

    if (!isSameOrigin(request)) {
      return NextResponse.json({ error: 'Permintaan lintas situs tidak diizinkan.' }, { status: 403 });
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Akses ditolak. Silakan login terlebih dahulu.' }, { status: 401 });
    }
    if (user.role !== 'pengacara') {
      return NextResponse.json(
        { error: 'Hanya akun dengan peran pengacara yang dapat menyimpan profil pengacara.' },
        { status: 403 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = LawyerProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Data profil pengacara tidak valid.' },
        { status: 400 },
      );
    }

    const photoCheck = validatePhotoDataUrl(parsed.data.photo);
    if (!photoCheck.valid) {
      return NextResponse.json({ error: photoCheck.error }, { status: 400 });
    }

    const saved = await upsertLawyerProfile({
      userId: user.id,
      photo: photoCheck.normalized,
      specialties: parsed.data.specialties,
      experienceYears: parsed.data.experience_years ?? null,
      bio: parsed.data.bio,
      office: parsed.data.office,
      city: parsed.data.city,
      rate: parsed.data.rate,
    });

    return NextResponse.json({
      ok: true,
      profile: {
        ...saved,
        full_name: user.name,
      },
    });
  } catch (err) {
    console.error('Error PUT /api/lawyer-profile:', err);
    return NextResponse.json({ error: 'Gagal menyimpan profil pengacara.' }, { status: 500 });
  }
}
