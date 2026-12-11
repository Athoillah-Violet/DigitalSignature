import { createClient } from '@/lib/supabase/server';
import { upsertProfile, type UserRole } from '@/lib/db';

export interface AppUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatar_url?: string;
}

/**
 * Mengambil data pengguna aktif di server dengan validasi token JWT ke Supabase Auth,
 * lalu membaca/menyinkronkan peran dari tabel profiles di database (bukan user_metadata).
 */
export async function getCurrentUser(): Promise<AppUser | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) return null;

    const name =
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.email?.split('@')[0] ||
      'Pengguna';
    const email = user.email || '';

    const profile = await upsertProfile({
      userId: user.id,
      fullName: name,
      email,
    });

    return {
      id: user.id,
      email,
      name,
      role: profile.role,
      avatar_url: user.user_metadata?.avatar_url || user.user_metadata?.picture,
    };
  } catch {
    return null;
  }
}
