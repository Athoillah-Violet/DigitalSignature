'use client';

import { useEffect, useState } from 'react';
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
} from 'lucide-react';

interface ContractDetail {
  id: string;
  client_name: string;
  lawyer_name: string;
  service_type: string;
  description: string;
  fee: string | null;
  valid_until: string | null;
  status: string;
  has_draft_pdf: boolean;
  draft_hash: string | null;
  has_final_pdf: boolean;
  final_hash: string | null;
  reason: string | null;
  created_at: string;
}

interface ViewerInfo {
  userId: string;
  role: string;
  isClient: boolean;
  isLawyer: boolean;
}

interface SignatureInfo {
  id: number;
  role: string;
  signer_name: string;
  key_id: string;
  signed_at: string;
}

interface AuditLogInfo {
  id: number;
  actor_name?: string;
  action: string;
  note: string | null;
  created_at: string;
}

export default function KontrakDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const contractId = params.id;

  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [contract, setContract] = useState<ContractDetail | null>(null);
  const [viewer, setViewer] = useState<ViewerInfo | null>(null);
  const [signatures, setSignatures] = useState<SignatureInfo[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Action states
  const [fee, setFee] = useState('2500000');
  const [validUntil, setValidUntil] = useState('2027-06-30');
  const [reason, setReason] = useState('');
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const reloadDetail = async () => {
    const res = await fetch(`/api/contracts/${contractId}`, { cache: 'no-store' });
    if (res.status === 401) {
      router.push(`/masuk?next=/kontrak/${contractId}`);
      return;
    }
    if (res.status === 403 || res.status === 404) {
      setForbidden(true);
      setLoading(false);
      return;
    }
    const d = await res.json();
    setContract(d.contract);
    setViewer(d.viewer);
    setSignatures(d.signatures || []);
    setAuditLogs(d.auditLogs || []);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch(`/api/contracts/${contractId}`, { cache: 'no-store' });
      if (!active) return;
      if (res.status === 401) {
        router.push(`/masuk?next=/kontrak/${contractId}`);
        return;
      }
      if (res.status === 403 || res.status === 404) {
        setForbidden(true);
        setLoading(false);
        return;
      }
      const d = await res.json();
      setContract(d.contract);
      setViewer(d.viewer);
      setSignatures(d.signatures || []);
      setAuditLogs(d.auditLogs || []);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [contractId, router]);

  const callAction = async (url: string, body: unknown, successMessage: string) => {
    try {
      setSubmitting(true);
      setError(null);
      setNotice(null);

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Aksi gagal diproses.');
      }

      setNotice(successMessage);
      setPin('');
      setReason('');
      await reloadDetail();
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
            href="/kontrak"
            className="inline-flex items-center gap-2 text-xs font-mono tracking-wider uppercase text-[#555555] hover:text-[#111111]"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Daftar Kontrak
          </Link>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20 gap-3 font-mono text-xs text-[#555555]">
            <Loader2 className="w-4 h-4 animate-spin text-[#111111]" />
            MEMUAT DETAIL KONTRAK...
          </div>
        ) : forbidden || !contract ? (
          <div className="border border-[#A63D3D] bg-[#A63D3D]/10 p-8 text-center">
            <ShieldAlert className="w-10 h-10 text-[#A63D3D] mx-auto mb-3" />
            <h2 className="font-serif-light text-2xl text-[#111111]">Akses Ditolak / Tidak Ditemukan</h2>
            <p className="font-mono text-xs text-[#555555] mt-2">
              Hanya klien dan pengacara terkait yang dapat membuka kontrak ini.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Header Kontrak */}
            <div className="border border-[#111111] bg-[#FAF9F5] p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D6D5CF] pb-4">
                <div>
                  <span className="label-mono text-[10px] text-[#777777]">KONTRAK JASA HUKUM // #{contract.id}</span>
                  <h1 className="text-2xl sm:text-3xl font-serif-light text-[#111111] mt-1">
                    {contract.service_type}
                  </h1>
                </div>
                <span className="px-3 py-1 border border-[#111111] bg-[#E9E8E3] font-mono text-xs font-bold uppercase">
                  STATUS: {contract.status}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5 font-mono text-xs">
                <div>
                  <span className="text-[#777777] block text-[10px] uppercase">Klien</span>
                  <span className="font-bold">{contract.client_name}</span>
                </div>
                <div>
                  <span className="text-[#777777] block text-[10px] uppercase">Pengacara</span>
                  <span className="font-bold">{contract.lawyer_name}</span>
                </div>
                <div>
                  <span className="text-[#777777] block text-[10px] uppercase">Biaya Jasa</span>
                  <span className="font-bold">
                    {contract.fee
                      ? new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(contract.fee))
                      : '-'}
                  </span>
                </div>
                <div>
                  <span className="text-[#777777] block text-[10px] uppercase">Masa Berlaku</span>
                  <span className="font-bold">{contract.valid_until ? String(contract.valid_until).slice(0, 10) : '-'}</span>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-[#D6D5CF] font-mono text-xs">
                <span className="text-[#777777] block text-[10px] uppercase mb-1">Uraian Perkara</span>
                <p className="text-[#333333] leading-relaxed whitespace-pre-wrap">{contract.description}</p>
              </div>

              {contract.reason && (
                <div className="mt-4 p-3 border-l-4 border-[#A63D3D] bg-[#A63D3D]/10 font-mono text-xs text-[#A63D3D]">
                  <strong>Alasan ({contract.status}):</strong> {contract.reason}
                </div>
              )}

              {/* Tombol Unduh PDF */}
              <div className="flex flex-wrap gap-3 mt-5 pt-4 border-t border-[#D6D5CF]">
                {contract.has_draft_pdf && (
                  <a
                    href={`/api/contracts/${contract.id}/pdf?type=draft`}
                    className="btn-outline px-4 py-2 text-xs inline-flex items-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5" /> Unduh PDF Draf
                  </a>
                )}
                {contract.has_final_pdf && (
                  <>
                    <a
                      href={`/api/contracts/${contract.id}/pdf?type=final`}
                      className="btn-black px-4 py-2 text-xs inline-flex items-center gap-2"
                    >
                      <Download className="w-3.5 h-3.5" /> Unduh PDF Final Ber-QR
                    </a>
                    <Link
                      href={`/verifikasi/${contract.id}`}
                      className="btn-outline px-4 py-2 text-xs inline-flex items-center gap-2"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Halaman Verifikasi Publik
                    </Link>
                  </>
                )}
              </div>
            </div>

            {error && (
              <div className="p-4 border border-[#A63D3D] bg-[#A63D3D]/10 text-[#A63D3D] font-mono text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {notice && (
              <div className="p-4 border border-[#2E7D5B] bg-[#2E7D5B]/10 text-[#2E7D5B] font-mono text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            {/* Panel Aksi Pengacara: Review DIAJUKAN */}
            {contract.status === 'DIAJUKAN' && viewer?.isLawyer && (
              <div className="border border-[#111111] bg-[#FAF9F5] p-6 flex flex-col gap-4">
                <h2 className="font-mono text-xs font-bold uppercase">Tinjauan Pengacara — Buat Draf atau Tolak</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block label-mono text-[10px] mb-1">Biaya Jasa (IDR)</label>
                    <input
                      type="number"
                      value={fee}
                      onChange={(e) => setFee(e.target.value)}
                      className="w-full p-2.5 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block label-mono text-[10px] mb-1">Masa Berlaku (YYYY-MM-DD)</label>
                    <input
                      type="date"
                      value={validUntil}
                      onChange={(e) => setValidUntil(e.target.value)}
                      className="w-full p-2.5 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-xs"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    callAction(
                      `/api/contracts/${contract.id}/review`,
                      { decision: 'approve', fee: Number(fee), validUntil },
                      'Draf kontrak berhasil dibuat dan dikirim ke klien.',
                    )
                  }
                  className="btn-black py-3 text-xs"
                >
                  SETUJUI &amp; BUAT PDF DRAF →
                </button>

                <div className="border-t border-[#D6D5CF] pt-4 flex flex-col gap-2">
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Alasan penolakan (jika menolak pengajuan)..."
                    className="w-full p-2.5 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-xs"
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      callAction(
                        `/api/contracts/${contract.id}/review`,
                        { decision: 'reject', reason },
                        'Pengajuan kontrak ditolak.',
                      )
                    }
                    className="p-2.5 border border-[#A63D3D] text-[#A63D3D] font-mono text-xs uppercase hover:bg-[#A63D3D] hover:text-white"
                  >
                    Tolak Pengajuan
                  </button>
                </div>
              </div>
            )}

            {/* Panel Aksi Klien: Tanda Tangan / Tolak Draf */}
            {contract.status === 'MENUNGGU_KLIEN' && viewer?.isClient && (
              <div className="border border-[#111111] bg-[#FAF9F5] p-6 flex flex-col gap-4">
                <h2 className="font-mono text-xs font-bold uppercase">Persetujuan Klien — Tanda Tangani Draf</h2>
                <p className="font-mono text-xs text-[#555555]">
                  Silakan unduh dan baca PDF Draf di atas terlebih dahulu, lalu masukkan PIN 6 angka Anda untuk menandatangani hash draf (pastikan sudah membuat PIN di <Link href="/pin" className="underline">/pin</Link>).
                </p>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="PIN 6 angka"
                    className="p-2.5 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-sm tracking-[0.3em]"
                  />
                  <button
                    type="button"
                    disabled={submitting || pin.length !== 6}
                    onClick={() =>
                      callAction(
                        `/api/contracts/${contract.id}/client-sign`,
                        { decision: 'sign', pin },
                        'Draf kontrak berhasil ditandatangani klien.',
                      )
                    }
                    className="btn-black px-5 py-2.5 text-xs disabled:opacity-40"
                  >
                    TANDA TANGANI DRAF →
                  </button>
                </div>

                <div className="border-t border-[#D6D5CF] pt-4 flex flex-col gap-2">
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Alasan penolakan draf (jika menolak)..."
                    className="w-full p-2.5 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-xs"
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      callAction(
                        `/api/contracts/${contract.id}/client-sign`,
                        { decision: 'reject', reason },
                        'Draf kontrak ditolak oleh klien.',
                      )
                    }
                    className="p-2.5 border border-[#A63D3D] text-[#A63D3D] font-mono text-xs uppercase hover:bg-[#A63D3D] hover:text-white"
                  >
                    Tolak Draf
                  </button>
                </div>
              </div>
            )}

            {/* Panel Aksi Pengacara: Finalisasi TTD */}
            {contract.status === 'MENUNGGU_PENGACARA' && viewer?.isLawyer && (
              <div className="border border-[#111111] bg-[#FAF9F5] p-6 flex flex-col gap-4">
                <h2 className="font-mono text-xs font-bold uppercase">Finalisasi Pengacara — Terbitkan PDF Final Ber-QR</h2>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="PIN 6 angka"
                    className="p-2.5 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-sm tracking-[0.3em]"
                  />
                  <button
                    type="button"
                    disabled={submitting || pin.length !== 6}
                    onClick={() =>
                      callAction(
                        `/api/contracts/${contract.id}/lawyer-sign`,
                        { pin },
                        'Kontrak FINAL berhasil ditandatangani pengacara dan diterbitkan.',
                      )
                    }
                    className="btn-black px-5 py-2.5 text-xs disabled:opacity-40"
                  >
                    TANDA TANGANI &amp; TERBITKAN FINAL →
                  </button>
                </div>
              </div>
            )}

            {/* Panel Aksi Pengacara: Cabut Kontrak FINAL */}
            {contract.status === 'FINAL' && viewer?.isLawyer && (
              <div className="border border-[#A63D3D]/60 bg-[#FAF9F5] p-6 flex flex-col gap-3">
                <h2 className="font-mono text-xs font-bold uppercase text-[#A63D3D]">Batalkan / Cabut Kontrak Final</h2>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Alasan pencabutan kontrak (wajib)..."
                  className="w-full p-2.5 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-xs"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    callAction(
                      `/api/contracts/${contract.id}/revoke`,
                      { reason },
                      'Kontrak final telah dicabut.',
                    )
                  }
                  className="p-2.5 border border-[#A63D3D] text-[#A63D3D] font-mono text-xs uppercase hover:bg-[#A63D3D] hover:text-white self-start px-5"
                >
                  Cabut Kontrak
                </button>
              </div>
            )}

            {/* Tanda Tangan & Riwayat Aktivitas */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="border border-[#D6D5CF] bg-[#FAF9F5] p-5">
                <h3 className="font-mono text-xs font-bold uppercase mb-3 border-b border-[#D6D5CF] pb-2">
                  Tanda Tangan Kriptografis ({signatures.length})
                </h3>
                {signatures.length === 0 ? (
                  <p className="font-mono text-xs text-[#777777]">Belum ada tanda tangan.</p>
                ) : (
                  <ul className="flex flex-col gap-2.5 font-mono text-xs">
                    {signatures.map((s) => (
                      <li key={s.id} className="p-2.5 border border-[#D6D5CF] bg-[#E9E8E3]/50">
                        <div className="font-bold uppercase text-[10px] text-[#2E7D5B]">{s.role}</div>
                        <div className="font-bold text-[#111111]">{s.signer_name}</div>
                        <div className="text-[10px] text-[#666666]">Kunci: {s.key_id}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border border-[#D6D5CF] bg-[#FAF9F5] p-5">
                <h3 className="font-mono text-xs font-bold uppercase mb-3 border-b border-[#D6D5CF] pb-2">
                  Riwayat Aktivitas (Audit Log)
                </h3>
                <ul className="flex flex-col gap-2 font-mono text-xs">
                  {auditLogs.map((log) => (
                    <li key={log.id} className="border-l-2 border-[#111111] pl-3 py-1">
                      <span className="font-bold uppercase text-[10px]">{log.action}</span>
                      {log.note && <p className="text-[#555555] text-[11px]">{log.note}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
