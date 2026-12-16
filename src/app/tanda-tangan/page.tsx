'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import TopBar from '@/components/TopBar';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import UploadBox from '@/components/UploadBox';
import PdfStampPreview, { type StampPosition } from '@/components/PdfStampPreview';
import LawyerCards, { type LawyerCardItem } from '@/components/LawyerCards';
import {
  ShieldCheck,
  Download,
  Copy,
  Check,
  AlertTriangle,
  RotateCcw,
  ExternalLink,
  Loader2,
  FileCheck,
  ArrowLeft,
  KeyRound,
  Send,
  ShieldAlert,
} from 'lucide-react';
import type { User as SupabaseUser } from '@supabase/supabase-js';

type UserRole = 'klien' | 'pengacara' | 'admin';

export default function TandaTanganPage() {
  const router = useRouter();
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [userRole, setUserRole] = useState<UserRole>('klien');
  const [loadingUser, setLoadingUser] = useState(true);

  // Lawyer cards state (untuk klien)
  const [lawyers, setLawyers] = useState<LawyerCardItem[]>([]);
  const [loadingLawyers, setLoadingLawyers] = useState(false);
  const [selectedLawyerId, setSelectedLawyerId] = useState('');

  // Form states
  const [file, setFile] = useState<File | null>(null);
  const [stampPos, setStampPos] = useState<StampPosition>({
    pageNumber: 1,
    xRatio: 0.58,
    yRatio: 0.88,
  });
  const [stampStyle, setStampStyle] = useState<'full' | 'qr_only'>('full');
  const [hasPin, setHasPin] = useState<boolean>(true);
  const [pin, setPin] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Result states
  const [signedDoc, setSignedDoc] = useState<{
    id: string;
    hash: string;
    verifyUrl: string;
    blobUrl: string;
    fileName: string;
  } | null>(null);

  const [copiedId, setCopiedId] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) {
        router.push('/masuk?next=/tanda-tangan');
      } else {
        setUser(data.user);
        const [pinRes, meRes] = await Promise.all([
          fetch('/api/pin', { cache: 'no-store' }).catch(() => null),
          fetch('/api/me', { cache: 'no-store' }).catch(() => null),
        ]);
        if (pinRes && pinRes.ok) {
          const pinData = await pinRes.json();
          setHasPin(Boolean(pinData.hasPin));
        }
        let detectedRole: UserRole = 'klien';
        if (meRes && meRes.ok) {
          const meData = await meRes.json();
          if (meData.user?.role) detectedRole = meData.user.role;
        }
        setUserRole(detectedRole);

        if (detectedRole === 'klien') {
          setLoadingLawyers(true);
          const lRes = await fetch('/api/lawyers', { cache: 'no-store' }).catch(() => null);
          if (lRes && lRes.ok) {
            const lData = await lRes.json();
            const list: LawyerCardItem[] = lData.lawyers || [];
            setLawyers(list);
            if (list.length > 0) setSelectedLawyerId(list[0].user_id);
          }
          setLoadingLawyers(false);
        }
      }
      setLoadingUser(false);
    });
  }, [router]);

  const handleCopy = (text: string, type: 'id' | 'url') => {
    navigator.clipboard.writeText(text);
    if (type === 'id') {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } else {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    }
  };

  const handleSignDocument = async () => {
    if (!file) {
      setErrorMessage('Silakan pilih berkas PDF terlebih dahulu.');
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      setErrorMessage('Masukkan PIN tanda tangan 6 angka Anda terlebih dahulu.');
      return;
    }

    if (userRole === 'klien') {
      if (!selectedLawyerId) {
        setErrorMessage('Silakan pilih pengacara pemeriksa dokumen terlebih dahulu.');
        return;
      }

      try {
        setIsSubmitting(true);
        setErrorMessage(null);

        const formData = new FormData();
        formData.append('file', file);
        formData.append('lawyerId', selectedLawyerId);
        formData.append('stampStyle', stampStyle);
        formData.append('pageNumber', String(stampPos.pageNumber));
        formData.append('xRatio', stampPos.xRatio.toFixed(6));
        formData.append('yRatio', stampPos.yRatio.toFixed(6));
        formData.append('pin', pin);

        const res = await fetch('/api/requests', {
          method: 'POST',
          body: formData,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Gagal mengirim pengajuan (Status: ${res.status})`);
        }
        router.push(`/pengajuan/${data.id}`);
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Terjadi galat saat mengirim pengajuan ke pengacara.';
        setErrorMessage(msg);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const formData = new FormData();
      formData.append('file', file);
      formData.append('placement', 'last');
      formData.append('stampStyle', stampStyle);
      formData.append('pageNumber', String(stampPos.pageNumber));
      formData.append('xRatio', stampPos.xRatio.toFixed(6));
      formData.append('yRatio', stampPos.yRatio.toFixed(6));
      formData.append('pin', pin);

      const res = await fetch('/api/sign', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Gagal menandatangani berkas (Status: ${res.status})`);
      }

      // Ambil headers metadata
      const docId = res.headers.get('x-veritas-doc-id') || '';
      const docHash = res.headers.get('x-veritas-doc-hash') || '';
      const verifyUrl = res.headers.get('x-veritas-verify-url') || '';

      // Buat Blob URL untuk pengunduhan berkas PDF
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);

      const originalName = file.name.replace(/\.[^/.]+$/, '');
      const finalFileName = `${originalName}-signed-veritas.pdf`;

      // Otomatis picu download
      const downloadLink = document.createElement('a');
      downloadLink.href = blobUrl;
      downloadLink.download = finalFileName;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);

      setSignedDoc({
        id: docId,
        hash: docHash,
        verifyUrl,
        blobUrl,
        fileName: finalFileName,
      });
      setPin('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi galat pada server saat memproses tanda tangan.';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    if (signedDoc?.blobUrl) {
      URL.revokeObjectURL(signedDoc.blobUrl);
    }
    setFile(null);
    setSignedDoc(null);
    setErrorMessage(null);
  };

  const signerName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    '';

  const signerEmail = user?.email || '';

  if (loadingUser) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-[#E9E8E3] text-[#111111]">
        <TopBar />
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-8">
          <div className="flex items-center gap-3 font-mono text-xs text-[#555555]">
            <Loader2 className="w-4 h-4 animate-spin text-[#111111]" />
            MEMVERIFIKASI SESI PENGGUNA...
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#E9E8E3] text-[#111111]">
      <TopBar />
      <Navbar />

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-8 py-10 sm:py-14">
        {/* Tombol Navigasi Kembali */}
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-mono tracking-wider uppercase text-[#555555] hover:text-[#111111] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Beranda
          </Link>
        </div>

        {/* Header Halaman */}
        <div className="mb-10 text-center sm:text-left border-b border-[#D6D5CF] pb-6">
          <span className="label-mono text-[#555555]">
            {userRole === 'klien' ? 'MODUL // AJUKAN TANDA TANGAN KE PENGACARA' : 'MODUL // PEMBUATAN TANDA TANGAN'}
          </span>
          <h1 className="text-3xl sm:text-5xl font-serif-light text-[#111111] mt-2">
            {userRole === 'klien' ? 'Ajukan Dokumen PDF' : 'Tanda Tangani Dokumen PDF'}
          </h1>
          <p className="font-mono text-xs text-[#666666] mt-3 max-w-2xl leading-relaxed">
            {userRole === 'klien'
              ? 'Unggah dokumen PDF, atur posisi stempel, lalu pilih pengacara untuk meninjau dan menandatangani bersama.'
              : 'Sistem menyematkan stempel QR code verifikasi, menghitung sidik jari SHA3-256, dan menyegel dokumen menggunakan kunci RSA-2048 pribadi Anda.'}
          </p>
        </div>

        {userRole === 'admin' ? (
          <div className="border border-[#A63D3D] bg-[#A63D3D]/10 p-8 text-center">
            <ShieldAlert className="w-10 h-10 text-[#A63D3D] mx-auto mb-3" />
            <h2 className="font-serif-light text-2xl text-[#111111]">Akses Dibatasi untuk Admin</h2>
            <p className="font-mono text-xs text-[#555555] mt-2">
              Akun berperan <strong>admin</strong> hanya mengelola peran pengguna dan tidak dapat menandatangani atau mengajukan dokumen.
            </p>
          </div>
        ) : !signedDoc ? (
          /* FORM UNGGAH & PROSES */
          <div className="flex flex-col gap-8">
            {/* Informasi Penandatangan (Otomatis dari Akun Google) */}
            <div className="border border-[#D6D5CF] bg-[#FAF9F5]/70 p-6 sm:p-8">
              <span className="label-mono text-[#777777] text-[10px]">
                IDENTITAS PENANDATANGAN TERVERIFIKASI
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                <div>
                  <label className="block label-mono text-[11px] text-[#555555] mb-1">
                    Nama Penandatangan (Resmi)
                  </label>
                  <div className="p-3 border border-[#D6D5CF] bg-[#E9E8E3]/60 font-mono text-sm font-bold text-[#111111]">
                    {signerName}
                  </div>
                </div>
                <div>
                  <label className="block label-mono text-[11px] text-[#555555] mb-1">
                    Email Akun Google (Tersimpan di DB)
                  </label>
                  <div className="p-3 border border-[#D6D5CF] bg-[#E9E8E3]/60 font-mono text-xs text-[#666666] truncate">
                    {signerEmail}
                  </div>
                </div>
              </div>
              <p className="font-mono text-[11px] text-[#777777] mt-3">
                * Nama ini akan otomatis tertera pada stempel QR code di dokumen dan halaman verifikasi publik.
              </p>
            </div>

            {/* Kotak Unggah Berkas */}
            <div>
              <label className="block label-mono text-[11px] text-[#555555] mb-2">
                Pilih Berkas PDF
              </label>
              <UploadBox
                onFileSelect={(f) => {
                  setFile(f);
                  setErrorMessage(null);
                }}
                selectedFile={file}
                error={errorMessage}
              />
            </div>

            {/* Pilihan Versi Tanda Tangan / Stempel (berlaku untuk TTD PDF umum & pengajuan ke pengacara) */}
            {file && (
              <div className="border border-[#D6D5CF] bg-[#FAF9F5]/60 p-5">
                <label className="block label-mono text-[11px] text-[#555555] mb-3">
                  Pilih Versi Stempel Tanda Tangan
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label
                    className={`p-4 border flex items-start gap-3 cursor-pointer transition-all ${
                      stampStyle === 'full'
                        ? 'border-[#111111] bg-[#111111]/5'
                        : 'border-[#D6D5CF] hover:border-[#111111]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="stampStyle"
                      value="full"
                      checked={stampStyle === 'full'}
                      onChange={() => setStampStyle('full')}
                      className="mt-0.5 accent-[#111111]"
                    />
                    <div>
                      <span className="font-mono text-xs font-bold text-[#111111] uppercase block">
                        QR + Keterangan Lengkap
                      </span>
                      <span className="text-xs text-[#666666] leading-relaxed block mt-1">
                        Menampilkan QR Code beserta teks VERITAS DIGITAL SIGNATURE, nama, ID, dan waktu di sebelahnya.
                      </span>
                    </div>
                  </label>

                  <label
                    className={`p-4 border flex items-start gap-3 cursor-pointer transition-all ${
                      stampStyle === 'qr_only'
                        ? 'border-[#111111] bg-[#111111]/5'
                        : 'border-[#D6D5CF] hover:border-[#111111]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="stampStyle"
                      value="qr_only"
                      checked={stampStyle === 'qr_only'}
                      onChange={() => setStampStyle('qr_only')}
                      className="mt-0.5 accent-[#111111]"
                    />
                    <div>
                      <span className="font-mono text-xs font-bold text-[#111111] uppercase block">
                        QR Saja (Ringkas)
                      </span>
                      <span className="text-xs text-[#666666] leading-relaxed block mt-1">
                        Hanya menempelkan kotak QR Code verifikasi tanpa teks keterangan di sebelahnya.
                      </span>
                    </div>
                  </label>
                </div>
              </div>
            )}

            {/* Pratinjau PDF & Posisi Stempel QR (geser mouse / sentuh) */}
            {file && (
              <PdfStampPreview
                file={file}
                signerName={signerName}
                stampStyle={stampStyle}
                position={stampPos}
                onChange={setStampPos}
              />
            )}

            {/* Kartu Pemilihan Pengacara (wajib untuk klien setelah file diunggah) */}
            {file && userRole === 'klien' && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block label-mono text-[11px] text-[#555555]">
                    Pilih Pengacara Pemeriksa &amp; Penanda Tangan
                  </label>
                  <span className="font-mono text-[10px] text-[#777777]">
                    Gunakan klik atau tombol Tab + Spasi/Enter
                  </span>
                </div>
                <LawyerCards
                  lawyers={lawyers}
                  selectedId={selectedLawyerId}
                  onSelect={setSelectedLawyerId}
                  loading={loadingLawyers}
                />
              </div>
            )}

            {/* Input PIN 6 Angka / Peringatan Belum Ada PIN */}
            {!hasPin ? (
              <div className="border border-[#A63D3D] bg-[#A63D3D]/10 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="font-mono text-xs text-[#A63D3D]">
                  <span className="font-bold block uppercase mb-1">PIN Tanda Tangan Belum Diatur</span>
                  Anda harus membuat PIN 6 angka dan pasangan kunci RSA pribadi sebelum dapat menandatangani dokumen.
                </div>
                <Link
                  href="/pin"
                  className="btn-black px-5 py-3 text-xs shrink-0 text-center"
                >
                  ATUR PIN SEKARANG →
                </Link>
              </div>
            ) : (
              <div className="border border-[#D6D5CF] bg-[#FAF9F5]/80 p-6">
                <div className="flex items-center justify-between mb-2">
                  <label className="label-mono text-[11px] text-[#555555] flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" /> Masukkan PIN Tanda Tangan (6 Angka)
                  </label>
                  <Link href="/pin" className="font-mono text-[11px] text-[#555555] hover:underline">
                    Ganti / Lupa PIN?
                  </Link>
                </div>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full sm:max-w-xs p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-base tracking-[0.4em]"
                />
              </div>
            )}

            {errorMessage && (
              <div className="p-3.5 border border-[#A63D3D] bg-[#A63D3D]/10 text-[#A63D3D] font-mono text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Tombol Eksekusi Tanda Tangan / Pengajuan */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleSignDocument}
                disabled={
                  !file ||
                  !hasPin ||
                  pin.length !== 6 ||
                  isSubmitting ||
                  (userRole === 'klien' && !selectedLawyerId)
                }
                className="btn-black w-full py-4 text-xs tracking-[0.2em] flex items-center justify-center gap-3 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {userRole === 'klien' ? 'MENGIRIM PENGAJUAN...' : 'MEMPROSES & MENYEGEL DOKUMEN...'}
                  </>
                ) : userRole === 'klien' ? (
                  <>
                    <Send className="w-4 h-4" />
                    AJUKAN KE PENGACARA →
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    SELESAIKAN & TANDATANGANI DOKUMEN →
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          /* TAMPILAN HASIL SUKSES */
          <div className="flex flex-col gap-8 animate-in fade-in duration-300">
            {/* Banner Sukses */}
            <div className="border border-[#2E7D5B] bg-[#2E7D5B]/10 p-6 sm:p-8 flex items-start gap-4">
              <FileCheck className="w-8 h-8 text-[#2E7D5B] shrink-0 mt-0.5" />
              <div>
                <span className="label-mono text-[#2E7D5B] font-bold">STATUS: DOKUMEN BERHASIL DITANDATANGANI</span>
                <h2 className="text-2xl font-serif-light text-[#111111] mt-1 font-bold">
                  PDF Telah Disegel Kriptografis
                </h2>
                <p className="font-mono text-xs text-[#555555] mt-2">
                  Berkas PDF bertanda tangan digital Anda telah otomatis diunduh ke perangkat Anda ({signedDoc.fileName}).
                </p>
              </div>
            </div>

            {/* Rincian Verifikasi */}
            <div className="border border-[#111111] bg-[#FAF9F5] p-6 sm:p-8 flex flex-col gap-6">
              <div>
                <label className="block label-mono text-[10px] text-[#777777] mb-1">
                  ID UNIK DOKUMEN (10 KARAKTER)
                </label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-lg sm:text-xl font-black text-[#111111] tracking-widest">
                    {signedDoc.id}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(signedDoc.id, 'id')}
                    className="p-3 border border-[#111111] bg-[#111111] text-[#E9E8E3] hover:bg-transparent hover:text-[#111111] transition-colors"
                    title="Salin ID Dokumen"
                  >
                    {copiedId ? <Check className="w-5 h-5 text-[#2E7D5B]" /> : <Copy className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block label-mono text-[10px] text-[#777777] mb-1">
                  SIDIK JARI SHA-256 (PDF FINAL)
                </label>
                <div className="p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-xs text-[#333333] break-all select-all">
                  {signedDoc.hash}
                </div>
              </div>

              <div>
                <label className="block label-mono text-[10px] text-[#777777] mb-1">
                  TAUTAN VERIFIKASI DOKUMEN
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`https://digitalsignature-swart.vercel.app/verifikasi/${signedDoc.id}`}
                    className="flex-1 p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-xs text-[#555555]"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy(`https://digitalsignature-swart.vercel.app/verifikasi/${signedDoc.id}`, 'url')}
                    className="p-3 border border-[#D6D5CF] bg-[#FAF9F5] hover:border-[#111111] transition-colors"
                    title="Salin Tautan"
                  >
                    {copiedUrl ? <Check className="w-4 h-4 text-[#2E7D5B]" /> : <Copy className="w-4 h-4" />}
                  </button>
                  <Link
                    href={`/verifikasi/${signedDoc.id}`}
                    target="_blank"
                    className="p-3 border border-[#D6D5CF] bg-[#FAF9F5] hover:border-[#111111] transition-colors"
                    title="Buka Halaman Verifikasi"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </Link>
                </div>
              </div>

              {/* Peringatan Kritis Batasan Integritas */}
              <div className="p-4 border-l-4 border-[#A63D3D] bg-[#A63D3D]/5 mt-2">
                <div className="flex items-center gap-2 text-[#A63D3D] font-mono text-xs font-bold uppercase mb-1">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>PENTING: JANGAN MENGUBAH / MENYIMPAN ULANG FILE</span>
                </div>
                <p className="text-xs text-[#555555] font-mono leading-relaxed">
                  Verifikasi keaslian mensyaratkan berkas PDF yang identik 100% sampai tingkat bit. Jangan mengompres, mencetak ulang lalu memindai, atau melakukan &apos;Save As&apos; lewat pembaca PDF pihak ketiga karena akan mengubah nilai hash SHA-256 dan merusak pembuktian keaslian.
                </p>
              </div>

              {/* Aksi Unduh Manual & Tanda Tangan Ulang */}
              <div className="flex flex-col sm:flex-row items-center gap-4 pt-4 border-t border-[#D6D5CF]">
                <a
                  href={signedDoc.blobUrl}
                  download={signedDoc.fileName}
                  className="btn-black w-full sm:flex-1 py-3.5 text-xs flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  UNDUH ULANG FILE PDF
                </a>

                <button
                  type="button"
                  onClick={handleReset}
                  className="btn-outline w-full sm:flex-1 py-3.5 text-xs flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  TANDATANGANI DOKUMEN LAIN
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
