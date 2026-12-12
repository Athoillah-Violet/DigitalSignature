'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import TopBar from '@/components/TopBar';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import {
  ArrowLeft,
  Download,
  Loader2,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  XCircle,
  KeyRound,
  Ban,
  User,
} from 'lucide-react';

interface SignRequestDetail {
  id: string;
  client_id: string;
  lawyer_id: string;
  client_name: string;
  lawyer_name: string;
  file_name: string;
  status: 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK' | 'DIBATALKAN';
  page_number: number | null;
  x_ratio: number | null;
  y_ratio: number | null;
  original_hash: string;
  final_hash: string | null;
  client_key_id: string;
  client_signed_at: string;
  lawyer_key_id: string | null;
  lawyer_signed_at: string | null;
  reason: string | null;
  created_at: string;
  has_final_pdf: boolean;
}

interface LawyerProfileSummary {
  photo: string | null;
  specialties: string;
  experience_years: number | null;
  bio: string;
  office: string;
  city: string;
  rate: string;
}

interface ViewerInfo {
  userId: string;
  role: string;
  isClient: boolean;
  isLawyer: boolean;
}

const STATUS_BADGE: Record<string, string> = {
  MENUNGGU: 'border-[#9A6B16] bg-[#9A6B16]/10 text-[#9A6B16]',
  DISETUJUI: 'border-[#2E7D5B] bg-[#2E7D5B]/10 text-[#2E7D5B]',
  DITOLAK: 'border-[#A63D3D] bg-[#A63D3D]/10 text-[#A63D3D]',
  DIBATALKAN: 'border-[#777777] bg-[#E9E8E3] text-[#555555]',
};

export default function PengajuanDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const requestId = params.id;

  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState<string | null>(null);
  const [reqDetail, setReqDetail] = useState<SignRequestDetail | null>(null);
  const [lawyerProfile, setLawyerProfile] = useState<LawyerProfileSummary | null>(null);
  const [viewer, setViewer] = useState<ViewerInfo | null>(null);
  const [hasPin, setHasPin] = useState(true);

  const [pin, setPin] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    const [res, pinRes] = await Promise.all([
      fetch(`/api/requests/${requestId}`, { cache: 'no-store' }),
      fetch('/api/pin', { cache: 'no-store' }).catch(() => null),
    ]);

    if (res.status === 401) {
      router.push(`/masuk?next=/pengajuan/${requestId}`);
      return;
    }
    if (res.status === 403 || res.status === 404) {
      const d = await res.json().catch(() => ({}));
      setAccessDenied(d.error || 'Pengajuan tidak ditemukan atau tidak dapat diakses.');
      setLoading(false);
      return;
    }
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || 'Gagal memuat detail pengajuan.');
      setLoading(false);
      return;
    }

    const d = await res.json();
    setReqDetail(d.request);
    setLawyerProfile(d.lawyerProfile || null);
    setViewer(d.viewer);
    if (pinRes && pinRes.ok) {
      const pinData = await pinRes.json();
      setHasPin(Boolean(pinData.hasPin));
    }
    setLoading(false);
  }, [requestId, router]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await loadDetail();
    })();
    return () => {
      active = false;
    };
  }, [loadDetail]);

  const sendDecision = async (
    payload: { action: 'approve'; pin: string } | { action: 'reject'; reason: string } | { action: 'cancel' },
    successMsg: string,
  ) => {
    try {
      setSubmitting(true);
      setError(null);
      setNotice(null);

      const res = await fetch(`/api/requests/${requestId}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memproses keputusan.');
      }

      setPin('');
      setRejectReason('');
      setConfirmCancel(false);
      setNotice(successMsg);
      await loadDetail();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Terjadi galat.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#E9E8E3] text-[#111111]">
      <TopBar />
      <Navbar />

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-8 py-10 sm:py-14">
        <div className="mb-6">
          <Link
            href="/pengajuan"
            className="inline-flex items-center gap-2 text-xs font-mono tracking-wider uppercase text-[#555555] hover:text-[#111111]"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Daftar Pengajuan
          </Link>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20 gap-3 font-mono text-xs text-[#555555]">
            <Loader2 className="w-4 h-4 animate-spin text-[#111111]" />
            MEMUAT DETAIL PENGAJUAN...
          </div>
        ) : accessDenied || !reqDetail ? (
          <div className="border border-[#A63D3D] bg-[#A63D3D]/10 p-8 text-center">
            <ShieldAlert className="w-10 h-10 text-[#A63D3D] mx-auto mb-3" />
            <h1 className="font-serif-light text-2xl text-[#111111]">Pengajuan Tidak Dapat Dibuka</h1>
            <p className="font-mono text-xs text-[#555555] mt-2">
              {accessDenied || 'Pengajuan tidak ditemukan.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Header Detail */}
            <div className="border border-[#111111] bg-[#FAF9F5] p-5 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D6D5CF] pb-4">
                <div>
                  <span className="label-mono text-[10px] text-[#777777]">ID PENGAJUAN &amp; DOKUMEN</span>
                  <div className="font-mono text-xl font-black tracking-widest mt-1">{reqDetail.id}</div>
                </div>
                <span
                  className={`font-mono text-xs font-bold uppercase px-3 py-1 border ${
                    STATUS_BADGE[reqDetail.status] || 'border-[#777777] text-[#333333]'
                  }`}
                >
                  {reqDetail.status}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5 font-mono text-xs">
                <div>
                  <span className="text-[#777777] block text-[10px] uppercase">Nama Berkas PDF</span>
                  <span className="font-bold text-[#111111] break-words">{reqDetail.file_name}</span>
                </div>
                <div>
                  <span className="text-[#777777] block text-[10px] uppercase">Waktu Pengajuan Klien</span>
                  <span className="text-[#111111]">
                    {new Date(reqDetail.client_signed_at).toLocaleString('id-ID', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
                <div>
                  <span className="text-[#777777] block text-[10px] uppercase">Klien Pengaju</span>
                  <span className="font-bold text-[#111111]">{reqDetail.client_name}</span>
                </div>
                <div>
                  <span className="text-[#777777] block text-[10px] uppercase">Pengacara Ditunjuk</span>
                  <span className="font-bold text-[#111111]">{reqDetail.lawyer_name}</span>
                </div>
                {reqDetail.lawyer_signed_at && (
                  <div>
                    <span className="text-[#777777] block text-[10px] uppercase">Waktu Disetujui Pengacara</span>
                    <span className="text-[#111111]">
                      {new Date(reqDetail.lawyer_signed_at).toLocaleString('id-ID', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>
                )}
                {reqDetail.page_number && (
                  <div>
                    <span className="text-[#777777] block text-[10px] uppercase">Posisi Stempel</span>
                    <span className="text-[#111111]">Halaman {reqDetail.page_number}</span>
                  </div>
                )}
              </div>

              {reqDetail.status === 'DITOLAK' && reqDetail.reason && (
                <div className="mt-5 p-3.5 border border-[#A63D3D] bg-[#A63D3D]/10 font-mono text-xs text-[#A63D3D]">
                  <strong className="uppercase block mb-1">Alasan Penolakan Pengacara:</strong>
                  <span>{reqDetail.reason}</span>
                </div>
              )}

              {/* Tombol Unduh & Cek Keaslian */}
              <div className="mt-6 pt-5 border-t border-[#D6D5CF] flex flex-col sm:flex-row flex-wrap gap-3">
                <a
                  href={`/api/requests/${reqDetail.id}/pdf?type=original`}
                  className="btn-outline px-4 py-2.5 text-xs flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  UNDUH PDF ASLI
                </a>

                {reqDetail.has_final_pdf && (
                  <>
                    <a
                      href={`/api/requests/${reqDetail.id}/pdf?type=final`}
                      className="btn-black px-4 py-2.5 text-xs flex items-center justify-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      UNDUH PDF FINAL BERTANDA TANGAN
                    </a>
                    <Link
                      href={`/verifikasi/${reqDetail.id}`}
                      className="btn-outline px-4 py-2.5 text-xs flex items-center justify-center gap-2"
                    >
                      <ExternalLink className="w-4 h-4" />
                      VERIFIKASI PUBLIK
                    </Link>
                  </>
                )}
              </div>
            </div>

            {/* Ringkasan Profil Pengacara */}
            {lawyerProfile && (
              <div className="border border-[#D6D5CF] bg-[#FAF9F5]/80 p-5 sm:p-6">
                <span className="label-mono text-[10px] text-[#777777]">PROFIL PENGACARA TERKAIT</span>
                <div className="mt-3 flex items-start gap-3.5">
                  {lawyerProfile.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={lawyerProfile.photo}
                      alt={reqDetail.lawyer_name}
                      className="w-12 h-12 rounded-full object-cover border border-[#D6D5CF] shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-[#111111] text-[#E9E8E3] flex items-center justify-center shrink-0">
                      <User className="w-5 h-5" />
                    </div>
                  )}
                  <div className="font-mono text-xs space-y-1 min-w-0">
                    <div className="font-bold text-sm text-[#111111]">{reqDetail.lawyer_name}</div>
                    {lawyerProfile.specialties && (
                      <div className="text-[#444444]">Bidang: {lawyerProfile.specialties}</div>
                    )}
                    {(lawyerProfile.office || lawyerProfile.city) && (
                      <div className="text-[#555555]">
                        {[lawyerProfile.office, lawyerProfile.city].filter(Boolean).join(' • ')}
                      </div>
                    )}
                    {lawyerProfile.experience_years !== null && (
                      <div className="text-[#555555]">
                        Pengalaman: {lawyerProfile.experience_years} tahun
                      </div>
                    )}
                    {lawyerProfile.rate && (
                      <div className="text-[#555555]">Tarif: {lawyerProfile.rate}</div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="p-3.5 border border-[#A63D3D] bg-[#A63D3D]/10 text-[#A63D3D] font-mono text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div className="p-3.5 border border-[#2E7D5B] bg-[#2E7D5B]/10 text-[#2E7D5B] font-mono text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            {/* Panel Keputusan Pengacara */}
            {reqDetail.status === 'MENUNGGU' && viewer?.isLawyer && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Setuju & Tanda Tangani */}
                <div className="border border-[#111111] bg-[#FAF9F5] p-5 sm:p-6 flex flex-col gap-4">
                  <h2 className="font-serif-light text-2xl text-[#111111]">Setujui &amp; Tanda Tangani</h2>
                  <p className="font-mono text-xs text-[#555555] leading-relaxed">
                    Sistem akan menempelkan stempel QR dua nama (klien &amp; pengacara) lalu menerbitkan PDF final.
                  </p>

                  {!hasPin ? (
                    <div className="p-3 border border-[#A63D3D] bg-[#A63D3D]/10 font-mono text-xs text-[#A63D3D]">
                      Anda belum memiliki PIN 6 angka.{' '}
                      <Link href="/pin" className="underline font-bold">
                        Buat PIN di /pin
                      </Link>{' '}
                      terlebih dahulu.
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block label-mono text-[11px] text-[#555555] mb-1.5 flex items-center gap-1.5">
                          <KeyRound className="w-3.5 h-3.5" /> PIN Tanda Tangan (6 Angka)
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          value={pin}
                          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="••••••"
                          className="w-full p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-base tracking-[0.4em]"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={submitting || pin.length !== 6}
                        onClick={() =>
                          sendDecision(
                            { action: 'approve', pin },
                            'Pengajuan berhasil disetujui dan PDF final bertanda tangan telah diterbitkan.',
                          )
                        }
                        className="btn-black w-full py-3 text-xs flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
                      >
                        {submitting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        SETUJU &amp; TERBITKAN PDF FINAL
                      </button>
                    </>
                  )}
                </div>

                {/* Tolak Pengajuan */}
                <div className="border border-[#D6D5CF] bg-[#FAF9F5] p-5 sm:p-6 flex flex-col gap-4">
                  <h2 className="font-serif-light text-2xl text-[#111111]">Tolak Pengajuan</h2>
                  <p className="font-mono text-xs text-[#555555] leading-relaxed">
                    Wajib menyertakan alasan penolakan minimal 5 karakter untuk disampaikan ke klien.
                  </p>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Tuliskan alasan penolakan (minimal 5 karakter)..."
                    className="w-full p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-xs"
                  />
                  <button
                    type="button"
                    disabled={submitting || rejectReason.trim().length < 5}
                    onClick={() =>
                      sendDecision(
                        { action: 'reject', reason: rejectReason.trim() },
                        'Pengajuan telah ditolak.',
                      )
                    }
                    className="w-full py-3 border border-[#A63D3D] text-[#A63D3D] hover:bg-[#A63D3D] hover:text-white transition-colors font-mono text-xs uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    TOLAK PENGAJUAN
                  </button>
                </div>
              </div>
            )}

            {/* Panel Pembatalan Klien */}
            {reqDetail.status === 'MENUNGGU' && viewer?.isClient && (
              <div className="border border-[#D6D5CF] bg-[#FAF9F5] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif-light text-xl text-[#111111]">Menunggu Tinjauan Pengacara</h2>
                  <p className="font-mono text-xs text-[#555555] mt-1">
                    Anda masih dapat membatalkan pengajuan ini selama pengacara belum mengambil keputusan.
                  </p>
                </div>

                {!confirmCancel ? (
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(true)}
                    className="px-4 py-2.5 border border-[#A63D3D] text-[#A63D3D] hover:bg-[#A63D3D] hover:text-white transition-colors font-mono text-xs uppercase flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                  >
                    <Ban className="w-4 h-4" />
                    Batalkan Pengajuan
                  </button>
                ) : (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        sendDecision({ action: 'cancel' }, 'Pengajuan berhasil dibatalkan.')
                      }
                      className="px-4 py-2.5 bg-[#A63D3D] text-white font-mono text-xs uppercase cursor-pointer disabled:opacity-40"
                    >
                      Ya, Batalkan
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setConfirmCancel(false)}
                      className="px-3 py-2.5 border border-[#D6D5CF] font-mono text-xs uppercase cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
