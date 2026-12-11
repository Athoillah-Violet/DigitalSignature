import crypto from 'node:crypto';

const SCRYPT_PARAMS = {
  N: 131072, // 2^17
  r: 8,
  p: 1,
  maxmem: 256 * 1024 * 1024, // 256 MB
};

/**
 * Normalisasi format kunci PEM dari environment variable.
 * Menangani \n yang ter-escape, tanda kutip luar, serta memastikan header & footer PEM standar tetap utuh.
 */
export function formatPemKey(key: string | undefined, type?: 'PRIVATE' | 'PUBLIC'): string {
  if (!key) return '';
  let formatted = key.trim();

  if (
    (formatted.startsWith('"') && formatted.endsWith('"')) ||
    (formatted.startsWith("'") && formatted.endsWith("'"))
  ) {
    formatted = formatted.slice(1, -1);
  }

  formatted = formatted.replace(/\\n/g, '\n');

  if (type) {
    const header = `-----BEGIN ${type} KEY-----`;
    const footer = `-----END ${type} KEY-----`;

    if (!formatted.includes(header)) {
      if (formatted.startsWith('n')) formatted = formatted.substring(1);
      formatted = `${header}\n${formatted}`;
    }
    if (!formatted.includes(footer)) {
      if (formatted.endsWith('n')) formatted = formatted.substring(0, formatted.length - 1);
      formatted = `${formatted}\n${footer}\n`;
    }
  }

  return formatted;
}

export function getPrivateKey(): string {
  const raw = process.env.SIGNING_PRIVATE_KEY;
  if (!raw) {
    throw new Error('SIGNING_PRIVATE_KEY is not defined in environment variables');
  }
  return formatPemKey(raw, 'PRIVATE');
}

export function getPublicKey(): string {
  const raw = process.env.SIGNING_PUBLIC_KEY;
  if (!raw) {
    throw new Error('SIGNING_PUBLIC_KEY is not defined in environment variables');
  }
  return formatPemKey(raw, 'PUBLIC');
}

export function getSigningKeyId(): string {
  return process.env.SIGNING_KEY_ID || 'k1';
}

export function getKeyPepper(): string {
  const pepper = process.env.KEY_PEPPER;
  if (!pepper || pepper.trim().length === 0) {
    throw new Error('KEY_PEPPER is not defined in environment variables');
  }
  return pepper;
}

/**
 * Menghitung nilai SHA-256 dalam format heksadesimal lowercase (untuk dokumen lama sig_version = 1)
 */
export function sha256Hex(buffer: Buffer | Uint8Array | string): string {
  const hash = crypto.createHash('sha256');
  hash.update(buffer);
  return hash.digest('hex');
}

/**
 * Menghitung nilai SHA3-256 dalam format heksadesimal lowercase (untuk dokumen baru sig_version = 2)
 */
export function sha3_256Hex(buffer: Buffer | Uint8Array | string): string {
  const hash = crypto.createHash('sha3-256');
  hash.update(buffer);
  return hash.digest('hex');
}

/**
 * Menandatangani hash dokumen (sig_version = 1, RSA/SHA-256)
 */
export function signHash(hashHex: string, privateKeyPem?: string): string {
  const key = privateKeyPem || getPrivateKey();
  const signer = crypto.createSign('SHA256');
  signer.update(hashHex);
  signer.end();
  return signer.sign(key, 'base64');
}

/**
 * Memverifikasi signature dokumen lama (sig_version = 1, RSA/SHA-256)
 */
export function verifySignature(hashHex: string, signatureBase64: string, publicKeyPem?: string): boolean {
  try {
    const key = publicKeyPem || getPublicKey();
    const verifier = crypto.createVerify('SHA256');
    verifier.update(hashHex);
    verifier.end();
    return verifier.verify(key, signatureBase64, 'base64');
  } catch {
    return false;
  }
}

/**
 * Membangkitkan pasangan kunci RSA-2048 per pengguna.
 */
export function generateUserKeyPair(): { publicKeyPem: string; privateKeyPem: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKeyPem: publicKey, privateKeyPem: privateKey };
}

function deriveKeyFromPin(pin: string, saltHex: string): Buffer {
  const pepper = getKeyPepper();
  return crypto.scryptSync(
    `${pin}${pepper}`,
    Buffer.from(saltHex, 'hex'),
    32,
    SCRYPT_PARAMS,
  );
}

/**
 * Mengenkripsi kunci privat pengguna dengan AES-256-GCM menggunakan kunci turunan scrypt(PIN + KEY_PEPPER, salt).
 */
export function encryptPrivateKeyWithPin(
  privateKeyPem: string,
  pin: string,
): { encryptedPrivateKey: string; salt: string; iv: string; authTag: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const iv = crypto.randomBytes(12);
  const derivedKey = deriveKeyFromPin(pin, salt);

  const cipher = crypto.createCipheriv('aes-256-gcm', derivedKey, iv);
  const encrypted = Buffer.concat([cipher.update(privateKeyPem, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag().toString('hex');

  return {
    encryptedPrivateKey: encrypted.toString('base64'),
    salt,
    iv: iv.toString('hex'),
    authTag,
  };
}

/**
 * Mendekripsi kunci privat pengguna menggunakan PIN 6 angka.
 * Melempar error jika PIN salah atau data rusak.
 */
export function decryptPrivateKeyWithPin(
  params: { encryptedPrivateKey: string; salt: string; iv: string; authTag: string },
  pin: string,
): string {
  const derivedKey = deriveKeyFromPin(pin, params.salt);
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    derivedKey,
    Buffer.from(params.iv, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(params.authTag, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(params.encryptedPrivateKey, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export interface SignedPayloadParams {
  docId: string;
  docHash: string;
  userId: string;
  signerName: string;
  role: string;
  decision: string;
  signedAtIso: string;
}

/**
 * Payload kanonik dengan urutan tetap: ID dokumen, hash, user ID, nama, peran, keputusan, waktu.
 */
export function buildSignedPayload(params: SignedPayloadParams): string {
  return JSON.stringify([
    params.docId,
    params.docHash,
    params.userId,
    params.signerName,
    params.role,
    params.decision,
    params.signedAtIso,
  ]);
}

/**
 * Menandatangani payload kanonik menggunakan RSA PKCS#1 v1.5 + SHA3-256.
 */
export function signPayloadSha3(payload: string, privateKeyPem: string): string {
  const signer = crypto.createSign('SHA3-256');
  signer.update(payload, 'utf8');
  signer.end();
  return signer.sign(privateKeyPem, 'base64');
}

/**
 * Memverifikasi signature RSA PKCS#1 v1.5 + SHA3-256 atas payload kanonik.
 */
export function verifyPayloadSha3(
  payload: string,
  signatureBase64: string,
  publicKeyPem: string,
): boolean {
  try {
    const verifier = crypto.createVerify('SHA3-256');
    verifier.update(payload, 'utf8');
    verifier.end();
    return verifier.verify(publicKeyPem, signatureBase64, 'base64');
  } catch {
    return false;
  }
}

/**
 * Membandingkan dua string (mis. hash) secara aman terhadap serangan timing attack.
 */
export function safeEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
