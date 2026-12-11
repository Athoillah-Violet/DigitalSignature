'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import TopBar from '@/components/TopBar';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { ArrowLeft, Loader2, Send, AlertTriangle } from 'lucide-react';

interface LawyerOption {
  user_id: string;
  full_name: string;
}

export default function KontrakBaruPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [lawyers, setLawyers] = useState<LawyerOption[]>([]);
  const [clientName, setClientName] = useState('');
  const [lawyerId, setLawyerId] = useState('');
  const [serviceType, setServiceType] = useState('Konsultasi & Pendampingan Perdata');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const [meRes, lawyersRes] = await Promise.all([
        fetch('/api/me', { cache: 'no-store' }),
        fetch('/api/lawyers', { cache: 'no-store' }),
      ]);
      if (!active) return;

      const meData = await meRes.json().catch(() => ({ user: null }));
      if (!meData.user) {
        router.push('/masuk?next=/kontrak/baru');
        return;
      }
      if (meData.user.role !== 'klien') {
        setError('Hanya akun dengan peran klien yang dapat mengajukan kontrak baru.');
        setLoading(false);
        return;
      }
      setClientName(meData.user.name || '');

      if (lawyersRes.ok) {
        const lData = await lawyersRes.json();
        const list: LawyerOption[] = lData.lawyers || [];
        setLawyers(list);
        if (list.length > 0) setLawyerId(list[0].user_id);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!lawyerId) {
      setError('Belum ada pengacara yang tersedia. Minta admin menunjuk akun pengacara.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch('/api/contracts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName,
          lawyerId,
          serviceType,
          description,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengajukan kontrak.');
      }
      router.push(`/kontrak/${data.id}`);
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

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-8 py-10 sm:py-14">
        <div className="mb-6">
          <Link
            href="/kontrak"
            className="inline-flex items-center gap-2 text-xs font-mono tracking-wider uppercase text-[#555555] hover:text-[#111111]"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Daftar Kontrak
          </Link>
        </div>

        <div className="mb-8 border-b border-[#D6D5CF] pb-6">
          <span className="label-mono text-[#555555]">MODUL // PENGAJUAN KONTRAK</span>
          <h1 className="text-3xl sm:text-4xl font-serif-light text-[#111111] mt-2">
            Ajukan Kontrak Jasa Hukum
          </h1>
          <p className="font-mono text-xs text-[#666666] mt-2">
            Contoh formulir untuk tugas kuliah. Gunakan data contoh/simulasi, bukan kasus hukum nyata.
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20 gap-3 font-mono text-xs text-[#555555]">
            <Loader2 className="w-4 h-4 animate-spin text-[#111111]" />
            MEMUAT FORMULIR...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="border border-[#111111] bg-[#FAF9F5] p-6 sm:p-8 flex flex-col gap-5">
            {error && (
              <div className="p-3 border border-[#A63D3D] bg-[#A63D3D]/10 text-[#A63D3D] font-mono text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block label-mono text-[11px] text-[#555555] mb-1.5">
                Nama Klien
              </label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                required
                className="w-full p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-sm"
              />
            </div>

            <div>
              <label className="block label-mono text-[11px] text-[#555555] mb-1.5">
                Pilih Pengacara
              </label>
              {lawyers.length === 0 ? (
                <div className="p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-xs text-[#A63D3D]">
                  Belum ada akun berstatus pengacara. Admin dapat menunjuk pengacara melalui halaman /admin.
                </div>
              ) : (
                <select
                  value={lawyerId}
                  onChange={(e) => setLawyerId(e.target.value)}
                  required
                  className="w-full p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-sm"
                >
                  {lawyers.map((l) => (
                    <option key={l.user_id} value={l.user_id}>
                      {l.full_name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block label-mono text-[11px] text-[#555555] mb-1.5">
                Jenis Layanan Hukum
              </label>
              <input
                type="text"
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
                required
                className="w-full p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-sm"
              />
            </div>

            <div>
              <label className="block label-mono text-[11px] text-[#555555] mb-1.5">
                Uraian Perkara (Data Contoh)
              </label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tuliskan ringkasan kebutuhan layanan hukum (minimal 10 karakter)..."
                required
                className="w-full p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || lawyers.length === 0}
              className="btn-black w-full py-3.5 text-xs tracking-[0.2em] flex items-center justify-center gap-2 disabled:opacity-40"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  MENGIRIM PENGAJUAN...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  AJUKAN KONTRAK →
                </>
              )}
            </button>
          </form>
        )}
      </main>

      <Footer />
    </div>
  );
}
