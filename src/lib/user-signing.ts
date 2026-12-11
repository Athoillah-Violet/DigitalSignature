import {
  getActiveUserKey,
  recordPinFailure,
  resetPinFailures,
  type UserKeyRecord,
} from '@/lib/db';
import { decryptPrivateKeyWithPin } from '@/lib/crypto';

export type UnlockKeyResult =
  | {
      ok: true;
      keyId: string;
      privateKeyPem: string;
      publicKeyPem: string;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

/**
 * Memeriksa status kunci aktif pengguna, batas kunci 15 menit (5x salah),
 * dan mendekripsi kunci privat RSA-2048 menggunakan PIN 6 angka.
 * PIN tidak pernah dicatat ke log.
 */
export async function unlockUserPrivateKey(
  userId: string,
  pin: string,
  existingKey?: UserKeyRecord | null,
): Promise<UnlockKeyResult> {
  const activeKey = existingKey ?? (await getActiveUserKey(userId));
  if (!activeKey) {
    return {
      ok: false,
      status: 400,
      error: 'Anda belum memiliki PIN tanda tangan. Silakan buat PIN 6 angka di halaman /pin terlebih dahulu.',
    };
  }

  if (activeKey.locked_until && new Date(activeKey.locked_until).getTime() > Date.now()) {
    const remainingMinutes = Math.max(
      1,
      Math.ceil((new Date(activeKey.locked_until).getTime() - Date.now()) / 60000),
    );
    return {
      ok: false,
      status: 423,
      error: `PIN dikunci sementara karena 5 kali percobaan gagal. Coba lagi dalam ${remainingMinutes} menit atau buat kunci baru di /pin.`,
    };
  }

  try {
    const privateKeyPem = decryptPrivateKeyWithPin(
      {
        encryptedPrivateKey: activeKey.encrypted_private_key,
        salt: activeKey.salt,
        iv: activeKey.iv,
        authTag: activeKey.auth_tag,
      },
      pin,
    );

    if (activeKey.failed_attempts > 0 || activeKey.locked_until) {
      await resetPinFailures(activeKey.key_id);
    }

    return {
      ok: true,
      keyId: activeKey.key_id,
      privateKeyPem,
      publicKeyPem: activeKey.public_key_pem,
    };
  } catch {
    const { failedAttempts } = await recordPinFailure(activeKey.key_id);
    if (failedAttempts >= 5) {
      return {
        ok: false,
        status: 423,
        error: 'PIN salah 5 kali. Akses tanda tangan dikunci selama 15 menit.',
      };
    }
    return {
      ok: false,
      status: 400,
      error: `PIN salah. Sisa percobaan sebelum terkunci 15 menit: ${Math.max(0, 5 - failedAttempts)} kali.`,
    };
  }
}
