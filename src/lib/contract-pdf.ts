import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import QRCode from 'qrcode';

function wrapText(text: string, maxChars: number): string[] {
  const words = text.replace(/\r?\n/g, ' ').split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > maxChars) {
      if (current) lines.push(current);
      current = w;
    } else {
      current = current ? `${current} ${w}` : w;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : ['-'];
}

export interface DraftContractPdfParams {
  contractId: string;
  clientName: string;
  lawyerName: string;
  serviceType: string;
  description: string;
  fee: string | number;
  validUntil: string;
  createdAt: Date;
}

/**
 * Menghasilkan PDF draf kontrak jasa hukum dari satu templat standar.
 * Posisi tanda tangan tetap dan diberi label "contoh untuk tugas kuliah".
 */
export async function generateContractDraftPdf(params: DraftContractPdfParams): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]); // A4
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  let y = 790;
  const left = 52;

  page.drawText('PERJANJIAN JASA HUKUM (DRAF KONTRAK)', {
    x: left,
    y,
    size: 14,
    font: fontBold,
    color: rgb(0.07, 0.07, 0.07),
  });
  y -= 16;

  page.drawText('DOKUMEN CONTOH UNTUK TUGAS KULIAH - BUKAN NASIHAT HUKUM RESMI', {
    x: left,
    y,
    size: 8,
    font: fontMono,
    color: rgb(0.65, 0.24, 0.24),
  });
  y -= 14;

  page.drawLine({
    start: { x: left, y },
    end: { x: 543, y },
    thickness: 1,
    color: rgb(0.1, 0.1, 0.1),
  });
  y -= 24;

  const formattedFee = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(params.fee || 0));

  const createdStr = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeZone: 'Asia/Jakarta',
  }).format(params.createdAt);

  const metaRows: [string, string][] = [
    ['Nomor Kontrak', params.contractId],
    ['Tanggal Dibuat', createdStr],
    ['Pihak Pertama (Klien)', params.clientName],
    ['Pihak Kedua (Pengacara)', params.lawyerName],
    ['Jenis Layanan Hukum', params.serviceType],
    ['Biaya Jasa (Honorarium)', formattedFee],
    ['Masa Berlaku Hingga', params.validUntil],
  ];

  for (const [label, val] of metaRows) {
    page.drawText(`${label}:`, {
      x: left,
      y,
      size: 10,
      font: fontBold,
      color: rgb(0.15, 0.15, 0.15),
    });
    page.drawText(String(val).slice(0, 72), {
      x: 205,
      y,
      size: 10,
      font: fontRegular,
      color: rgb(0.1, 0.1, 0.1),
    });
    y -= 18;
  }

  y -= 10;
  page.drawText('URAIAN PERKARA & RUANG LINGKUP:', {
    x: left,
    y,
    size: 10,
    font: fontBold,
    color: rgb(0.1, 0.1, 0.1),
  });
  y -= 16;

  const descLines = wrapText(params.description, 78).slice(0, 14);
  for (const line of descLines) {
    page.drawText(line, {
      x: left,
      y,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.2, 0.2, 0.2),
    });
    y -= 14;
  }

  y -= 12;
  const clauses = [
    '1. Pihak Kedua menyetujui memberikan layanan jasa hukum sesuai ruang lingkup di atas.',
    '2. Pihak Pertama menyetujui honorarium yang tercantum selama masa berlaku perjanjian.',
    '3. Perjanjian ini menggunakan tanda tangan kriptografis VERITAS (contoh untuk tugas kuliah).',
  ];
  for (const clause of clauses) {
    page.drawText(clause, {
      x: left,
      y,
      size: 9,
      font: fontRegular,
      color: rgb(0.25, 0.25, 0.25),
    });
    y -= 14;
  }

  // Kotak tanda tangan tetap di bagian bawah halaman
  page.drawLine({
    start: { x: left, y: 190 },
    end: { x: 543, y: 190 },
    thickness: 0.6,
    color: rgb(0.75, 0.75, 0.72),
  });

  page.drawText('PIHAK PERTAMA (KLIEN)', { x: left, y: 172, size: 9, font: fontBold });
  page.drawText(params.clientName.slice(0, 32), { x: left, y: 112, size: 9, font: fontRegular });

  page.drawText('PIHAK KEDUA (PENGACARA)', { x: 330, y: 172, size: 9, font: fontBold });
  page.drawText(params.lawyerName.slice(0, 32), { x: 330, y: 112, size: 9, font: fontRegular });

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

/**
 * Menempelkan tanda tangan tetap Klien & Pengacara, QR Code verifikasi,
 * serta penanda VERITAS:<contractId> di keywords pada PDF final kontrak.
 */
export async function stampContractFinalPdf(params: {
  draftPdfBuffer: Buffer;
  contractId: string;
  clientSignedAt: Date;
  lawyerSignedAt: Date;
}): Promise<{ finalPdfBuffer: Buffer; verificationUrl: string }> {
  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const verificationUrl = `${baseUrl}/verifikasi/${params.contractId}`;

  const qrPngBuffer = await QRCode.toBuffer(verificationUrl, {
    type: 'png',
    margin: 1,
    width: 200,
    errorCorrectionLevel: 'M',
    color: { dark: '#111111', light: '#FFFFFF' },
  });

  const pdfDoc = await PDFDocument.load(params.draftPdfBuffer);
  const page = pdfDoc.getPage(pdfDoc.getPageCount() - 1);
  const qrImage = await pdfDoc.embedPng(qrPngBuffer);
  const fontMono = await pdfDoc.embedFont(StandardFonts.CourierBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const fmt = (d: Date) =>
    new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Jakarta',
    }).format(d);

  // Stempel Klien (kiri, posisi tetap)
  page.drawText(`[TERTANDATANGANI KLIEN]`, {
    x: 52,
    y: 152,
    size: 7.5,
    font: fontMono,
    color: rgb(0.18, 0.49, 0.36),
  });
  page.drawText(`${fmt(params.clientSignedAt)} WIB`, {
    x: 52,
    y: 140,
    size: 7,
    font: fontRegular,
    color: rgb(0.25, 0.25, 0.25),
  });

  // Stempel Pengacara (kanan, posisi tetap)
  page.drawText(`[TERTANDATANGANI PENGACARA]`, {
    x: 330,
    y: 152,
    size: 7.5,
    font: fontMono,
    color: rgb(0.18, 0.49, 0.36),
  });
  page.drawText(`${fmt(params.lawyerSignedAt)} WIB`, {
    x: 330,
    y: 140,
    size: 7,
    font: fontRegular,
    color: rgb(0.25, 0.25, 0.25),
  });

  // QR Code & Metadata Final di pojok kanan bawah
  page.drawImage(qrImage, { x: 478, y: 28, width: 62, height: 62 });
  page.drawText(`VERITAS KONTRAK FINAL // ID: ${params.contractId}`, {
    x: 52,
    y: 64,
    size: 7.5,
    font: fontMono,
    color: rgb(0.1, 0.1, 0.1),
  });
  page.drawText(`Verifikasi publik: ${verificationUrl}`, {
    x: 52,
    y: 50,
    size: 7,
    font: fontRegular,
    color: rgb(0.3, 0.3, 0.3),
  });

  const existingKeywords = (pdfDoc.getKeywords() || '').trim();
  const marker = `VERITAS:${params.contractId}`;
  pdfDoc.setKeywords([existingKeywords ? `${existingKeywords} ${marker}` : marker]);

  const finalBytes = await pdfDoc.save();
  return {
    finalPdfBuffer: Buffer.from(finalBytes),
    verificationUrl,
  };
}
