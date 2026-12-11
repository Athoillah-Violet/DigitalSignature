import { NextResponse } from 'next/server';
import { customAlphabet } from 'nanoid';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import {
  getActiveUserKey,
  createUserKeyAndDeactivateOld,
  updateUserKeyEncryption,
} from '@/lib/db';
import {
  generateUserKeyPair,
  encryptPrivateKeyWithPin,
} from '@/lib/crypto';
import { PinSchema } from '@/lib/validate';
import { unlockUserPrivateKey } from '@/lib/user-signing';

const genKeyId = customAlphabet('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', 10);

const PinActionSchema = z.object({
  action: z.enum(['create', 'change', 'reset']),
  pin: PinSchema,
  currentPin: PinSchema.optional(),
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

    const activeKey = await getActiveUserKey(user.id);
    if (!activeKey) {
      return NextResponse.json({
        hasPin: false,
        keyId: null,
        failedAttempts: 0,
        lockedUntil: null,
        isLocked: false,
      });
    }

    const isLocked = Boolean(
      activeKey.locked_until && new Date(activeKey.locked_until).getTime() > Date.now(),
    );

    return NextResponse.json({
      hasPin: true,
      keyId: activeKey.key_id,
      failedAttempts: activeKey.failed_attempts,
      lockedUntil: activeKey.locked_until,
      isLocked,
    });
  } catch (err) {
    console.error('Error GET /api/pin:', err);
    return NextResponse.json(
      { error: 'Gagal memeriksa status PIN pengguna.' },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Akses ditolak.' }, { status: 401 });
    }

    if (!checkSameOrigin(request)) {
      return NextResponse.json(
        { error: 'Permintaan lintas situs tidak diizinkan.' },
        { status: 403 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = PinActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Format PIN tidak valid (harus 6 angka).' },
        { status: 400 },
      );
    }

    const { action, pin, currentPin } = parsed.data;
    const activeKey = await getActiveUserKey(user.id);

    if (action === 'create') {
      if (activeKey) {
        return NextResponse.json(
          { error: 'PIN sudah terdaftar. Gunakan ubah PIN atau lupa PIN.' },
          { status: 400 },
        );
      }

      const { publicKeyPem, privateKeyPem } = generateUserKeyPair();
      const encrypted = encryptPrivateKeyWithPin(privateKeyPem, pin);
      const keyId = `UK-${genKeyId()}`;

      await createUserKeyAndDeactivateOld({
        keyId,
        userId: user.id,
        publicKeyPem,
        ...encrypted,
      });

      return NextResponse.json({
        ok: true,
        keyId,
        message: 'PIN dan pasangan kunci RSA-2048 pribadi berhasil dibuat.',
      });
    }

    if (action === 'change') {
      if (!activeKey) {
        return NextResponse.json(
          { error: 'Belum ada PIN terdaftar.' },
          { status: 400 },
        );
      }
      if (!currentPin) {
        return NextResponse.json(
          { error: 'PIN lama wajib diisi untuk mengganti PIN.' },
          { status: 400 },
        );
      }

      const unlocked = await unlockUserPrivateKey(user.id, currentPin, activeKey);
      if (!unlocked.ok) {
        return NextResponse.json({ error: unlocked.error }, { status: unlocked.status });
      }

      const reEncrypted = encryptPrivateKeyWithPin(unlocked.privateKeyPem, pin);
      await updateUserKeyEncryption({
        keyId: activeKey.key_id,
        userId: user.id,
        ...reEncrypted,
      });

      return NextResponse.json({
        ok: true,
        keyId: activeKey.key_id,
        message: 'PIN berhasil diperbarui tanpa mengubah pasangan kunci Anda.',
      });
    }

    // action === 'reset' (Lupa PIN -> buat pasangan kunci baru; kunci publik lama tetap tersimpan)
    const { publicKeyPem, privateKeyPem } = generateUserKeyPair();
    const encrypted = encryptPrivateKeyWithPin(privateKeyPem, pin);
    const keyId = `UK-${genKeyId()}`;

    await createUserKeyAndDeactivateOld({
      keyId,
      userId: user.id,
      publicKeyPem,
      ...encrypted,
    });

    return NextResponse.json({
      ok: true,
      keyId,
      message: 'Pasangan kunci baru dan PIN baru berhasil dibuat. Dokumen lama tetap dapat diverifikasi.',
    });
  } catch (err) {
    console.error('Error POST /api/pin:', err);
    return NextResponse.json(
      { error: 'Terjadi kesalahan saat memproses PIN.' },
      { status: 500 },
    );
  }
}
