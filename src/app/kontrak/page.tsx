'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import TopBar from '@/components/TopBar';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { Scale, Plus, ArrowRight, Loader2, ShieldAlert, ArrowLeft } from 'lucide-react';

interface ContractItem {
  id: string;
  client_id: string;
  lawyer_id: string;
  client_name: string;
  lawyer_name: string | null;
  service_type: string;
  fee: string | null;
  valid_until: string | null;
  status: string;
  created_at: string;
}

const STATUS_BADGE: Record<string, string> = {
  DIAJUKAN: 'border-[#777777] bg-[#E9E8E3] text-[#333333]',
  MENUNGGU_KLIEN: 'border-[#9A6B16] bg-[#9A6B16]/10 text-[#9A6B16]',
  MENUNGGU_PENGACARA: 'border-[#1E4F8A] bg-[#1E4F8A]/10 text-[#1E4F8A]',
  FINAL: 'border-[#2E7D5B] bg-[#2E7D5B]/10 text-[#2E7D5B]',
  DITOLAK: 'border-[#A63D3D] bg-[#A63D3D]/10 text-[#A63D3D]',
  DICABUT: 'border-[#A63D3D] bg-[#A63D3D]/10 text-[#A63D3D]',
};

export default function KontrakListPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [role, setRole] = useState<string>('klien');
  const [contracts, setContracts] = useState<ContractItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch('/api/contracts', { cache: 'no-store' });
      if (!active) return;
      if (res.status === 401) {
        router.push('/masuk?next=/kontrak');
        return;
      }
      if (res.status === 403) {
        setForbidden(true);
        setLoading(false);
        return;
      }
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Gagal memuat daftar kontrak.');
        setLoading(false);
        return;
      }
      const d = await res.json();
      setContracts(d.contracts || []);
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
            <span className="label-mono text-[#555555]">MODUL // KONTRAK JASA HUKUM</span>
            <h1 className="text-3xl sm:text-4xl font-serif-light text-[#111111] mt-2">
              Daftar Kontrak Jasa Hukum
            </h1>
            <p className="font-mono text-xs text-[#666666] mt-2">
              Contoh alur kontrak jasa hukum untuk tugas kuliah (bukan nasihat hukum resmi).
            </p>
          </div>
          {!forbidden && role === 'klien' && (
            <Link
              href="/kontrak/baru"
              className="btn-black px-5 py-3 text-xs flex items-center gap-2 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" /> AJUKAN KONTRAK BARU
            </Link>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20 gap-3 font-mono text-xs text-[#555555]">
            <Loader2 className="w-4 h-4 animate-spin text-[#111111]" />
            MEMUAT KONTRAK...
          </div>
        ) : forbidden ? (
          <div className="border border-[#A63D3D] bg-[#A63D3D]/10 p-8 text-center">
            <ShieldAlert className="w-10 h-10 text-[#A63D3D] mx-auto mb-3" />
            <h2 className="font-serif-light text-2xl text-[#111111]">Akses Dibatasi</h2>
            <p className="font-mono text-xs text-[#555555] mt-2">
              Peran <strong>admin</strong> hanya mengelola peran akun dan tidak diizinkan melihat isi kontrak.
            </p>
          </div>
        ) : error ? (
          <div className="p-4 border border-[#A63D3D] bg-[#A63D3D]/10 text-[#A63D3D] font-mono text-xs">
            {error}
          </div>
        ) : contracts.length === 0 ? (
          <div className="border border-[#D6D5CF] bg-[#FAF9F5] p-10 text-center">
            <Scale className="w-8 h-8 text-[#777777] mx-auto mb-3" />
            <p className="font-mono text-xs text-[#555555]">
              Belum ada kontrak jasa hukum pada akun Anda.
            </p>
            {role === 'klien' && (
              <Link href="/kontrak/baru" className="btn-black inline-flex items-center gap-2 px-5 py-2.5 text-xs mt-4">
                AJUKAN KONTRAK PERTAMA
              </Link>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {contracts.map((c) => (
              <Link
                key={c.id}
                href={`/kontrak/${c.id}`}
                className="border border-[#D6D5CF] hover:border-[#111111] bg-[#FAF9F5] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-mono text-xs font-black tracking-wider text-[#111111]">
                      #{c.id}
                    </span>
                    <span
                      className={`px-2 py-0.5 border font-mono text-[10px] font-bold uppercase ${
                        STATUS_BADGE[c.status] || 'border-[#777777]'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <h2 className="font-serif-light text-xl text-[#111111] mt-1 truncate">
                    {c.service_type}
                  </h2>
                  <p className="font-mono text-[11px] text-[#555555] mt-1">
                    Klien: {c.client_name} &bull; Pengacara: {c.lawyer_name || '-'}
                  </p>
                </div>
                <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase shrink-0">
                  Buka Detail <ArrowRight className="w-4 h-4" />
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
