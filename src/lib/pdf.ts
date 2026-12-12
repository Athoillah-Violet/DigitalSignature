import { PDFDocument, rgb, StandardFonts, degrees, type PDFFont } from 'pdf-lib';
import QRCode from 'qrcode';
import { customAlphabet } from 'nanoid';

// Generator ID unik pendek 10 karakter huruf besar dan angka (contoh: K7F9X2QA8M)
const generateId = customAlphabet('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', 10);

export const STAMP_WIDTH = 220;
export const STAMP_HEIGHT = 64;
export const STAMP_QR_ONLY_SIZE = 64;

export function generateDocumentId(): string {
  return generateId();
}

export interface StampPdfParams {
  pdfBuffer: Buffer;
  docId: string;
  signerName: string;
  lawyerName?: string;
  signedAt: Date;
  placement?: 'last' | 'all';
  stampStyle?: 'full' | 'qr_only';
  pageNumber?: number;
  xRatio?: number;
  yRatio?: number;
}

export interface StampPdfResult {
  stampedPdfBuffer: Buffer;
  docId: string;
  verificationUrl: string;
}

/**
 * Memeriksa apakah PDF sudah memiliki penanda VERITAS:<ID> pada metadata keywords.
 */
export async function hasVeritasMarker(pdfBuffer: Buffer): Promise<boolean> {
  try {
    const pdfDoc = await PDFDocument.load(pdfBuffer, { ignoreEncryption: true });
    const keywords = pdfDoc.getKeywords() || '';
    return /\bVERITAS:[0-9A-Z]{6,}\b/i.test(keywords);
  } catch {
    return false;
  }
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(Math.max(val, min), max);
}

const EXTRA_CHAR_FALLBACK: Record<string, string> = {
  Đ: 'D',
  đ: 'd',
  Ø: 'O',
  ø: 'o',
  Ł: 'L',
  ł: 'l',
  ß: 'ss',
};

/**
 * Mengganti karakter yang tidak didukung oleh font standar PDF (cek via font.getCharacterSet())
 * agar tidak terjadi galat encoding saat menulis nama pengguna ke PDF.
 */
export function sanitizePdfText(text: string, font: PDFFont): string {
  const supported = new Set(font.getCharacterSet());
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code !== undefined && supported.has(code)) {
      out += ch;
      continue;
    }
    const mapped = EXTRA_CHAR_FALLBACK[ch];
    if (mapped) {
      for (const m of mapped) {
        const mCode = m.codePointAt(0);
        out += mCode !== undefined && supported.has(mCode) ? m : '?';
      }
      continue;
    }
    const decomposed = ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    if (decomposed && decomposed !== ch) {
      let replaced = '';
      for (const d of decomposed) {
        const dCode = d.codePointAt(0);
        replaced += dCode !== undefined && supported.has(dCode) ? d : '?';
      }
      out += replaced;
    } else {
      out += '?';
    }
  }
  return out;
}

/**
 * Mengubah koordinat visual kiri-atas (vx, vy) dengan ukuran stempel (w, h)
 * ke koordinat PDF (titik nol kiri-bawah) beserta rotasi drawing agar stempel
 * tampil tegak dan tetap berada di dalam batas halaman meski halaman dirotasi.
 */
function resolvePdfStampTransform(
  pageWidth: number,
  pageHeight: number,
  rawAngle: number,
  xRatio?: number,
  yRatio?: number,
  stampStyle: 'full' | 'qr_only' = 'full',
) {
  const angle = ((rawAngle % 360) + 360) % 360;
  const isQuarterTurn = angle === 90 || angle === 270;
  const visW = isQuarterTurn ? pageHeight : pageWidth;
  const visH = isQuarterTurn ? pageWidth : pageHeight;

  const targetW = stampStyle === 'qr_only' ? STAMP_QR_ONLY_SIZE : STAMP_WIDTH;
  const targetH = stampStyle === 'qr_only' ? STAMP_QR_ONLY_SIZE : STAMP_HEIGHT;

  const boxW = Math.min(targetW, visW);
  const boxH = Math.min(targetH, visH);

  // Default: pojok kanan bawah dengan padding
  const defaultVx = Math.max(0, visW - boxW - 24);
  const defaultVy = Math.max(0, visH - boxH - 20);

  const rawVx = typeof xRatio === 'number' ? xRatio * visW : defaultVx;
  const rawVy = typeof yRatio === 'number' ? yRatio * visH : defaultVy;

  const vx = clamp(rawVx, 0, Math.max(0, visW - boxW));
  const vy = clamp(rawVy, 0, Math.max(0, visH - boxH));

  // Titik kiri-bawah stempel di ruang visual: (vx, vy + boxH)
  const visBottomY = vy + boxH;

  let originX = vx;
  let originY = pageHeight - visBottomY;
  if (angle === 90) {
    originX = visBottomY;
    originY = vx;
  } else if (angle === 180) {
    originX = pageWidth - vx;
    originY = visBottomY;
  } else if (angle === 270) {
    originX = pageWidth - visBottomY;
    originY = pageHeight - vx;
  }

  const rad = (angle * Math.PI) / 180;
  const cos = Math.round(Math.cos(rad));
  const sin = Math.round(Math.sin(rad));

  const toPdfPoint = (dx: number, dy: number) => ({
    x: originX + dx * cos - dy * sin,
    y: originY + dx * sin + dy * cos,
  });

  return {
    toPdfPoint,
    drawRotate: degrees(angle),
    boxW,
    boxH,
  };
}

/**
 * Menempelkan stempel QR Code dan metadata penandatangan pada halaman PDF,
 * menyisipkan penanda VERITAS:<ID> di keywords tanpa menghapus keywords lama,
 * dan mengembalikan buffer PDF final sebelum perhitungan hash.
 */
export async function stampPdfWithQr({
  pdfBuffer,
  docId,
  signerName,
  lawyerName,
  signedAt,
  placement = 'last',
  stampStyle = 'full',
  pageNumber,
  xRatio,
  yRatio,
}: StampPdfParams): Promise<StampPdfResult> {
  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const verificationUrl = `${baseUrl}/verifikasi/${docId}`;

  // 1. Buat QR Code PNG Buffer
  const qrPngBuffer = await QRCode.toBuffer(verificationUrl, {
    type: 'png',
    margin: 1,
    width: 200,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#111111',
      light: '#FFFFFF',
    },
  });

  // 2. Muat dokumen PDF dengan pdf-lib
  const pdfDoc = await PDFDocument.load(pdfBuffer);
  const qrImage = await pdfDoc.embedPng(qrPngBuffer);
  const fontMono = await pdfDoc.embedFont(StandardFonts.CourierBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const totalPages = pdfDoc.getPageCount();
  const hasCustomCoords = typeof pageNumber === 'number' && typeof xRatio === 'number' && typeof yRatio === 'number';
  const pagesToStamp = hasCustomCoords
    ? [pdfDoc.getPage(clamp(pageNumber - 1, 0, totalPages - 1))]
    : placement === 'all'
      ? pdfDoc.getPages()
      : [pdfDoc.getPage(totalPages - 1)];

  // Format tanggal penandatanganan (WIB / GMT+7)
  const formattedDate = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone: 'Asia/Jakarta',
  }).format(signedAt);

  const qrSize = 54;

  for (const page of pagesToStamp) {
    const { width, height } = page.getSize();
    const { toPdfPoint, drawRotate, boxW, boxH } = resolvePdfStampTransform(
      width,
      height,
      page.getRotation().angle,
      hasCustomCoords ? xRatio : undefined,
      hasCustomCoords ? yRatio : undefined,
      stampStyle,
    );

    const bgOrigin = toPdfPoint(0, 0);
    page.drawRectangle({
      x: bgOrigin.x,
      y: bgOrigin.y,
      width: boxW,
      height: boxH,
      rotate: drawRotate,
      color: rgb(0.98, 0.98, 0.96),
      borderColor: rgb(0.82, 0.81, 0.78),
      borderWidth: 0.6,
      opacity: 0.95,
    });

    const qrOrigin = toPdfPoint(5, 5);
    page.drawImage(qrImage, {
      x: qrOrigin.x,
      y: qrOrigin.y,
      width: qrSize,
      height: qrSize,
      rotate: drawRotate,
    });

    if (stampStyle === 'qr_only') {
      continue;
    }

    const textDx = 5 + qrSize + 8;
    const isDualSigner = Boolean(lawyerName);

    if (isDualSigner && lawyerName) {
      const textTopDy = 5 + qrSize - 6;

      const p1 = toPdfPoint(textDx, textTopDy);
      page.drawText(sanitizePdfText('VERITAS DIGITAL SIGNATURE', fontMono), {
        x: p1.x,
        y: p1.y,
        size: 6.5,
        font: fontMono,
        color: rgb(0.1, 0.1, 0.1),
        rotate: drawRotate,
      });

      const p2 = toPdfPoint(textDx, textTopDy - 10.5);
      page.drawText(sanitizePdfText(`Klien: ${signerName.slice(0, 28)}`, fontRegular), {
        x: p2.x,
        y: p2.y,
        size: 6,
        font: fontRegular,
        color: rgb(0.2, 0.2, 0.2),
        rotate: drawRotate,
      });

      const p3 = toPdfPoint(textDx, textTopDy - 21);
      page.drawText(sanitizePdfText(`Pengacara: ${lawyerName.slice(0, 24)}`, fontRegular), {
        x: p3.x,
        y: p3.y,
        size: 6,
        font: fontRegular,
        color: rgb(0.2, 0.2, 0.2),
        rotate: drawRotate,
      });

      const p4 = toPdfPoint(textDx, textTopDy - 31.5);
      page.drawText(sanitizePdfText(`ID: ${docId}`, fontMono), {
        x: p4.x,
        y: p4.y,
        size: 6.5,
        font: fontMono,
        color: rgb(0.1, 0.1, 0.1),
        rotate: drawRotate,
      });

      const p5 = toPdfPoint(textDx, textTopDy - 42);
      page.drawText(sanitizePdfText(`Disetujui: ${formattedDate} WIB`, fontRegular), {
        x: p5.x,
        y: p5.y,
        size: 5.5,
        font: fontRegular,
        color: rgb(0.3, 0.3, 0.3),
        rotate: drawRotate,
      });
    } else {
      const textTopDy = 5 + qrSize - 8;

      const p1 = toPdfPoint(textDx, textTopDy);
      page.drawText(sanitizePdfText('VERITAS DIGITAL SIGNATURE', fontMono), {
        x: p1.x,
        y: p1.y,
        size: 6.5,
        font: fontMono,
        color: rgb(0.1, 0.1, 0.1),
        rotate: drawRotate,
      });

      const p2 = toPdfPoint(textDx, textTopDy - 11);
      page.drawText(sanitizePdfText(`Penandatangan: ${signerName.slice(0, 26)}`, fontRegular), {
        x: p2.x,
        y: p2.y,
        size: 6.5,
        font: fontRegular,
        color: rgb(0.2, 0.2, 0.2),
        rotate: drawRotate,
      });

      const p3 = toPdfPoint(textDx, textTopDy - 22);
      page.drawText(sanitizePdfText(`Waktu: ${formattedDate} WIB`, fontRegular), {
        x: p3.x,
        y: p3.y,
        size: 6,
        font: fontRegular,
        color: rgb(0.3, 0.3, 0.3),
        rotate: drawRotate,
      });

      const p4 = toPdfPoint(textDx, textTopDy - 33);
      page.drawText(sanitizePdfText(`ID: ${docId}`, fontMono), {
        x: p4.x,
        y: p4.y,
        size: 6.5,
        font: fontMono,
        color: rgb(0.1, 0.1, 0.1),
        rotate: drawRotate,
      });

      const p5 = toPdfPoint(textDx, textTopDy - 44);
      page.drawText(sanitizePdfText('Scan QR / veritas untuk cek keaslian', fontRegular), {
        x: p5.x,
        y: p5.y,
        size: 5.5,
        font: fontRegular,
        color: rgb(0.4, 0.4, 0.4),
        rotate: drawRotate,
      });
    }
  }

  // 3. Sisipkan penanda VERITAS:<ID> di keywords tanpa menghapus keywords lama
  const existingKeywords = (pdfDoc.getKeywords() || '').trim();
  const marker = `VERITAS:${docId}`;
  const updatedKeywords = existingKeywords ? `${existingKeywords} ${marker}` : marker;
  pdfDoc.setKeywords([updatedKeywords]);

  // 4. Simpan perubahan ke buffer PDF baru
  const stampedBytes = await pdfDoc.save();
  const stampedPdfBuffer = Buffer.from(stampedBytes);

  return {
    stampedPdfBuffer,
    docId,
    verificationUrl,
  };
}
