'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import TopBar from '@/components/TopBar';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { ArrowLeft, ArrowRight, FileCheck2, Loader2, Plus, ShieldAlert } from 'lucide-react';

interface SignRequestItem {
  id: string;
  client_id: string;
  lawyer_id: string;
  client_name: string;
  lawyer_name: string;
  file_name: string;
  status: 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK' | 'DIBATALKAN';
  created_at: string;
  has_final_pdf: boolean;
}

const STATUS_BADGE: Record<string, string> = {
  MENUNGGU: 'border-[#9A6B16] bg-[#9A6B16]/10 text-[#9A6B16]',
  DISETUJUI: 'border-[#2E7D5B] bg-[#2E7D5B]/10 text-[#2E7D5B]',
  DITOLAK: 'border-[#A63D3D] bg-[#A63D3D]/10 text-[#A63D3D]',
  DIBATALKAN: 'border-[#777777] bg-[#E9E8E3] text-[#555555]',
};

export default function PengajuanListPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [role, setRole] = useState<string>('klien');
  const [requests, setRequests] = useState<SignRequestItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch('/api/requests', { cache: 'no-store' });
      if (!active) return;

      if (res.status === 401) {
        router.push('/masuk?next=/pengajuan');
        return;
      }
      if (res.status === 403) {
        setForbidden(true);
        setLoading(false);
        return;
      }
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Gagal memuat daftar pengajuan.');
        setLoading(false);
        return;
      }

      const d = await res.json();
      setRequests(d.requests || []);
      setRole(d.role || 'klien');
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#E9E8E3] text-[#111111]">
      <TopBar />
      <Navbar />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-8 py-10 sm:py-14">
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-mono tracking-wider uppercase text-[#555555] hover:text-[#111111]"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Beranda
          </Link>
        </div>

        <div className="mb-8 border-b border-[#D6D5CF] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="label-mono text-[#555555]">MODUL // PENGAJUAN TANDA TANGAN</span>
            <h1 className="text-3xl sm:text-4xl font-serif-light text-[#111111] mt-2">
              {role === 'pengacara' ? 'Pengajuan Dokumen Masuk' : 'Daftar Pengajuan Saya'}
            </h1>
            <p className="font-mono text-xs text-[#666666] mt-2 leading-relaxed">
              {role === 'pengacara'
                ? 'Tinjau berkas PDF yang diajukan klien untuk ditandatangani bersama atau ditolak.'
                : 'Pantau status peninjauan pengacara dan unduh PDF final yang telah disetujui.'}
            </p>
          </div>
          {!forbidden && role === 'klien' && (
            <Link
              href="/tanda-tangan"
              className="btn-black px-5 py-3 text-xs flex items-center gap-2 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" /> AJUKAN DOKUMEN BARU
            </Link>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20 gap-3 font-mono text-xs text-[#555555]">
            <Loader2 className="w-4 h-4 animate-spin text-[#111111]" />
            MEMUAT PENGAJUAN...
          </div>
        ) : forbidden ? (
          <div className="border border-[#A63D3D] bg-[#A63D3D]/10 p-8 text-center">
            <ShieldAlert className="w-10 h-10 text-[#A63D3D] mx-auto mb-3" />
            <h2 className="font-serif-light text-2xl text-[#111111]">Akses Dibatasi</h2>
            <p className="font-mono text-xs text-[#555555] mt-2">
              Akun berperan <strong>admin</strong> tidak diizinkan mengakses pengajuan dokumen pengguna.
            </p>
          </div>
        ) : error ? (
          <div className="p-4 border border-[#A63D3D] bg-[#A63D3D]/10 text-[#A63D3D] font-mono text-xs">
            {error}
          </div>
        ) : requests.length === 0 ? (
          <div className="border border-[#D6D5CF] bg-[#FAF9F5] p-8 sm:p-10 text-center">
            <FileCheck2 className="w-10 h-10 text-[#777777] mx-auto mb-3" />
            <h2 className="font-serif-light text-2xl text-[#111111]">Belum Ada Pengajuan</h2>
            <p className="font-mono text-xs text-[#666666] mt-2">
              {role === 'klien'
                ? 'Unggah dokumen PDF dan pilih pengacara melalui menu Tanda Tangan.'
                : 'Belum ada dokumen klien yang ditujukan kepada Anda.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {requests.map((item) => (
              <Link
                key={item.id}
                href={`/pengajuan/${item.id}`}
                className="border border-[#D6D5CF] bg-[#FAF9F5] hover:border-[#111111] transition-colors p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 bg-[#111111] text-[#E9E8E3]">
                      {item.id}
                    </span>
                    <span
                      className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 border ${
                        STATUS_BADGE[item.status] || 'border-[#777777] text-[#333333]'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <h2 className="font-serif-light text-xl text-[#111111] font-bold break-words">
                    {item.file_name}
                  </h2>
                  <p className="font-mono text-xs text-[#555555] mt-1 break-words">
                    Klien: {item.client_name} • Pengacara: {item.lawyer_name}
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 font-mono text-xs text-[#111111]">
                  <span className="text-[11px] text-[#666666]">
                    {new Date(item.created_at).toLocaleDateString('id-ID', {
                      dateStyle: 'medium',
                    })}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
