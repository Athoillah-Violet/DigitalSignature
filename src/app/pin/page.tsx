'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import TopBar from '@/components/TopBar';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import {
  KeyRound,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

interface PinStatus {
  hasPin: boolean;
  keyId: string | null;
  failedAttempts: number;
  lockedUntil: string | null;
  isLocked: boolean;
}

export default function PinPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<PinStatus | null>(null);
  const [mode, setMode] = useState<'create' | 'change' | 'reset'>('create');

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadPinStatus = async () => {
    const res = await fetch('/api/pin', { cache: 'no-store' });
    if (res.status === 401) {
      router.push('/masuk?next=/pin');
      return;
    }
    const data: PinStatus = await res.json();
    setStatus(data);
    setMode(data.hasPin ? 'change' : 'create');
  };

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) {
        router.push('/masuk?next=/pin');
        return;
      }
      await loadPinStatus();
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!/^\d{6}$/.test(newPin)) {
      setError('PIN baru harus terdiri dari tepat 6 angka.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('Konfirmasi PIN tidak cocok.');
      return;
    }
    if (mode === 'change' && !/^\d{6}$/.test(currentPin)) {
      setError('PIN lama harus terdiri dari 6 angka.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch('/api/pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: mode,
          pin: newPin,
          ...(mode === 'change' ? { currentPin } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan PIN.');
      }

      setSuccessMsg(data.message || 'PIN berhasil disimpan.');
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      await loadPinStatus();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Terjadi galat.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-[#E9E8E3] text-[#111111]">
        <TopBar />
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-8">
          <div className="flex items-center gap-3 font-mono text-xs text-[#555555]">
            <Loader2 className="w-4 h-4 animate-spin text-[#111111]" />
            MEMUAT STATUS KUNCI &amp; PIN...
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const isLocked = Boolean(status?.isLocked);

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#E9E8E3] text-[#111111]">
      <TopBar />
      <Navbar />

      <main className="flex-1 max-w-2xl mx-auto w-full px-4 sm:px-8 py-10 sm:py-14">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/tanda-tangan"
            className="inline-flex items-center gap-2 text-xs font-mono tracking-wider uppercase text-[#555555] hover:text-[#111111] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Ke Halaman Tanda Tangan
          </Link>
        </div>

        <div className="mb-8 border-b border-[#D6D5CF] pb-6">
          <span className="label-mono text-[#555555]">MODUL // KUNCI KRIPTOGRAFI &amp; PIN</span>
          <h1 className="text-3xl sm:text-4xl font-serif-light text-[#111111] mt-2">
            PIN Tanda Tangan (6 Angka)
          </h1>
          <p className="font-mono text-xs text-[#666666] mt-3 leading-relaxed">
            Setiap pengguna memiliki pasangan kunci RSA-2048 pribadi. Kunci privat dienkripsi dengan AES-256-GCM menggunakan PIN 6 angka Anda. Salah PIN 5 kali berturut-turut akan mengunci akses selama 15 menit.
          </p>
        </div>

        {status?.hasPin && (
          <div className="mb-6 border border-[#D6D5CF] bg-[#FAF9F5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="font-mono text-xs">
              <span className="text-[#777777] block text-[10px] uppercase">KUNCI AKTIF ANDA</span>
              <span className="font-bold text-[#111111]">{status.keyId}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode('change');
                  setError(null);
                  setSuccessMsg(null);
                }}
                className={`px-3 py-1.5 text-[11px] font-mono border ${
                  mode === 'change'
                    ? 'border-[#111111] bg-[#111111] text-[#E9E8E3]'
                    : 'border-[#D6D5CF] bg-[#E9E8E3]'
                }`}
              >
                Ganti PIN
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setError(null);
                  setSuccessMsg(null);
                }}
                className={`px-3 py-1.5 text-[11px] font-mono border flex items-center gap-1 ${
                  mode === 'reset'
                    ? 'border-[#111111] bg-[#111111] text-[#E9E8E3]'
                    : 'border-[#D6D5CF] bg-[#E9E8E3]'
                }`}
              >
                <RefreshCw className="w-3 h-3" /> Lupa PIN (Kunci Baru)
              </button>
            </div>
          </div>
        )}

        {isLocked && (
          <div className="mb-6 p-4 border border-[#A63D3D] bg-[#A63D3D]/10 text-[#A63D3D] font-mono text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              PIN sedang terkunci sementara karena 5 kali percobaan gagal. Anda dapat menunggu 15 menit atau memilih &quot;Lupa PIN (Kunci Baru)&quot; untuk membuat pasangan kunci baru.
            </span>
          </div>
        )}

        {error && (
          <div className="mb-6 p-4 border border-[#A63D3D] bg-[#A63D3D]/10 text-[#A63D3D] font-mono text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-6 p-4 border border-[#2E7D5B] bg-[#2E7D5B]/10 text-[#2E7D5B] font-mono text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="border border-[#111111] bg-[#FAF9F5] p-6 sm:p-8 flex flex-col gap-5"
        >
          <div className="flex items-center gap-2 border-b border-[#D6D5CF] pb-3">
            <KeyRound className="w-4 h-4 text-[#111111]" />
            <span className="font-mono text-xs font-bold uppercase tracking-wider">
              {mode === 'create'
                ? 'Buat PIN & Kunci Pribadi Baru'
                : mode === 'change'
                  ? 'Ganti PIN (Kunci Tetap)'
                  : 'Lupa PIN — Buat Pasangan Kunci Baru'}
            </span>
          </div>

          {mode === 'reset' && (
            <p className="font-mono text-[11px] text-[#666666] leading-relaxed bg-[#E9E8E3] p-3 border border-[#D6D5CF]">
              Membuat kunci baru akan menonaktifkan kunci lama untuk penandatanganan berikutnya. Kunci publik lama tetap disimpan di server sehingga dokumen lama Anda tetap terverifikasi ASLI.
            </p>
          )}

          {mode === 'change' && (
            <div>
              <label className="block label-mono text-[11px] text-[#555555] mb-1.5">
                PIN Lama (6 Angka)
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                className="w-full p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-base tracking-[0.4em]"
                required
              />
            </div>
          )}

          <div>
            <label className="block label-mono text-[11px] text-[#555555] mb-1.5">
              PIN Baru (6 Angka)
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="w-full p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-base tracking-[0.4em]"
              required
            />
          </div>

          <div>
            <label className="block label-mono text-[11px] text-[#555555] mb-1.5">
              Ulangi PIN Baru (6 Angka)
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="w-full p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-base tracking-[0.4em]"
              required
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-black w-full py-3.5 text-xs tracking-[0.2em] flex items-center justify-center gap-2 disabled:opacity-40"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                MEMPROSES KRIPTOGRAFI...
              </>
            ) : (
              'SIMPAN PIN & KUNCI'
            )}
          </button>
        </form>
      </main>

      <Footer />
    </div>
  );
}
