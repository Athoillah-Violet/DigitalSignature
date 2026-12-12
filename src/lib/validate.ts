import { z } from 'zod';

// Batas ukuran fungsi Serverless Vercel adalah 4.5 MB untuk request payload.
// Kita batasi maksimum 4 MB agar aman dari batas 4.5 MB Vercel Serverless Function.
export const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4 MB

export const PinSchema = z
  .string()
  .regex(/^\d{6}$/, 'PIN harus terdiri dari tepat 6 angka.');

export const StampStyleSchema = z.enum(['full', 'qr_only']).default('full');
export type StampStyle = z.infer<typeof StampStyleSchema>;

export const SignFormSchema = z.object({
  placement: z.enum(['last', 'all']).default('last'),
  stampStyle: StampStyleSchema,
  fileName: z.string().max(255).optional(),
  pageNumber: z.coerce.number().int().min(1).optional(),
  xRatio: z.coerce.number().min(0).max(1).optional(),
  yRatio: z.coerce.number().min(0).max(1).optional(),
  pin: PinSchema.optional(),
});

/**
 * Validasi buffer PDF:
 * 1. Tidak kosong
 * 2. Ukuran <= 10 MB
 * 3. Mengandung magic bytes '%PDF-'
 */
export function validatePdfBuffer(buffer: Buffer): { valid: boolean; error?: string } {
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: 'File dokumen kosong atau tidak terbaca.' };
  }

  if (buffer.length > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: 'Ukuran file melebihi batas maksimal 4 MB (batas serverless hosting).',
    };
  }

  // Cek magic bytes '%PDF-' pada header berkas
  const header = buffer.subarray(0, 1024);
  const pdfIndex = header.indexOf('%PDF-');
  if (pdfIndex === -1) {
    return {
      valid: false,
      error: 'Berkas bukan merupakan dokumen PDF valid (header %PDF- tidak ditemukan).',
    };
  }

  return { valid: true };
}

export const MAX_PROFILE_PHOTO_BYTES = 250 * 1024; // 250 KB setelah decode

export const LawyerProfileSchema = z.object({
  photo: z.string().nullable().optional(),
  specialties: z.string().trim().max(200, 'Bidang keahlian maksimal 200 karakter.').default(''),
  experience_years: z.union([z.coerce.number().int().min(0).max(70), z.null()]).optional(),
  bio: z.string().trim().max(1000, 'Bio maksimal 1000 karakter.').default(''),
  office: z.string().trim().max(150, 'Nama kantor maksimal 150 karakter.').default(''),
  city: z.string().trim().max(100, 'Kota maksimal 100 karakter.').default(''),
  rate: z.string().trim().max(100, 'Tarif maksimal 100 karakter.').default(''),
});

export const CreateSignRequestSchema = z.object({
  lawyerId: z.string().uuid('Pengacara tidak valid.'),
  stampStyle: StampStyleSchema,
  fileName: z.string().max(255).optional(),
  pageNumber: z.coerce.number().int().min(1).optional(),
  xRatio: z.coerce.number().min(0).max(1).optional(),
  yRatio: z.coerce.number().min(0).max(1).optional(),
  pin: PinSchema,
});

export const SignRequestDecisionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('approve'),
    pin: PinSchema,
  }),
  z.object({
    action: z.literal('reject'),
    reason: z
      .string()
      .trim()
      .min(5, 'Alasan penolakan minimal 5 karakter.')
      .max(500, 'Alasan penolakan maksimal 500 karakter.'),
  }),
  z.object({
    action: z.literal('cancel'),
  }),
]);

/**
 * Validasi foto profil berbentuk data URL (JPG/PNG/WEBP) lewat isi magic bytes.
 */
export function validatePhotoDataUrl(
  raw: string | null | undefined,
): { valid: true; normalized: string | null } | { valid: false; error: string } {
  if (raw === null || raw === undefined || raw.trim() === '') {
    return { valid: true, normalized: null };
  }

  const match = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(raw.trim());
  if (!match) {
    return {
      valid: false,
      error: 'Format foto harus berupa data URL JPG, PNG, atau WEBP yang valid.',
    };
  }

  const base64Body = match[1];
  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length === 0) {
    return { valid: false, error: 'Foto kosong atau rusak.' };
  }
  if (buffer.length > MAX_PROFILE_PHOTO_BYTES) {
    return {
      valid: false,
      error: 'Ukuran foto melebihi batas maksimal 250 KB. Perkecil gambar terlebih dahulu.',
    };
  }

  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (!isJpeg && !isPng && !isWebp) {
    return {
      valid: false,
      error: 'Isi berkas foto bukan JPG, PNG, atau WEBP yang valid.',
    };
  }

  const mime = isJpeg ? 'image/jpeg' : isPng ? 'image/png' : 'image/webp';
  return { valid: true, normalized: `data:${mime};base64,${buffer.toString('base64')}` };
}
