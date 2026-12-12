import { NextResponse } from 'next/server';
import { getLawyerProfile } from '@/lib/db';
import { requireSignRequestParticipant } from '@/lib/request-auth';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const access = await requireSignRequestParticipant(id);
    if (!access.ok) return access.response;

    const { signRequest, user, isClient, isLawyer } = access;
    const lawyerProfile = await getLawyerProfile(signRequest.lawyer_id);

    return NextResponse.json({
      request: {
        id: signRequest.id,
        client_id: signRequest.client_id,
        lawyer_id: signRequest.lawyer_id,
        client_name: signRequest.client_name,
        lawyer_name: signRequest.lawyer_name,
        file_name: signRequest.file_name,
        status: signRequest.status,
        page_number: signRequest.page_number,
        x_ratio: signRequest.x_ratio,
        y_ratio: signRequest.y_ratio,
        original_hash: signRequest.original_hash,
        final_hash: signRequest.final_hash,
        client_key_id: signRequest.client_key_id,
        client_signed_at: signRequest.client_signed_at,
        lawyer_key_id: signRequest.lawyer_key_id,
        lawyer_signed_at: signRequest.lawyer_signed_at,
        reason: signRequest.reason,
        created_at: signRequest.created_at,
        has_final_pdf: Boolean(signRequest.final_pdf),
      },
      lawyerProfile: lawyerProfile
        ? {
            user_id: lawyerProfile.user_id,
            photo: lawyerProfile.photo,
            specialties: lawyerProfile.specialties,
            experience_years: lawyerProfile.experience_years,
            bio: lawyerProfile.bio,
            office: lawyerProfile.office,
            city: lawyerProfile.city,
            rate: lawyerProfile.rate,
            updated_at: lawyerProfile.updated_at,
          }
        : null,
      viewer: {
        userId: user.id,
        role: user.role,
        isClient,
        isLawyer,
      },
    });
  } catch (err) {
    console.error('Error GET /api/requests/[id]:', err);
    return NextResponse.json({ error: 'Gagal memuat detail pengajuan.' }, { status: 500 });
  }
}
