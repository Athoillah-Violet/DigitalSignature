'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import TopBar from '@/components/TopBar';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { ShieldAlert, Users, Loader2, ArrowLeft, CheckCircle2 } from 'lucide-react';

type UserRole = 'klien' | 'pengacara' | 'admin';

interface AdminUserRow {
  user_id: string;
  full_name: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export default function AdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch('/api/admin/users', { cache: 'no-store' });
      if (!active) return;
      if (res.status === 401) {
        router.push('/masuk?next=/admin');
        return;
      }
      if (res.status === 403) {
        setForbidden(true);
        setLoading(false);
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Gagal memuat data akun.');
        setLoading(false);
        return;
      }
      const data = await res.json();
      setUsers(data.users || []);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [router]);

  const handleRoleChange = async (userId: string, nextRole: UserRole) => {
    try {
      setSavingId(userId);
      setError(null);
      setNotice(null);

      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, role: nextRole }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengubah peran.');
      }

      setUsers((prev) =>
        prev.map((u) => (u.user_id === userId ? { ...u, role: nextRole } : u)),
      );
      setNotice(`Peran untuk ${data.user?.full_name || 'akun'} diperbarui menjadi ${nextRole}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Terjadi galat.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#E9E8E3] text-[#111111]">
      <TopBar />
      <Navbar />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-8 py-10 sm:py-14">
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-mono tracking-wider uppercase text-[#555555] hover:text-[#111111] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Beranda
          </Link>
        </div>

        <div className="mb-8 border-b border-[#D6D5CF] pb-6">
          <span className="label-mono text-[#555555]">MODUL // ADMINISTRASI PERAN</span>
          <h1 className="text-3xl sm:text-4xl font-serif-light text-[#111111] mt-2">
            Manajemen Peran Akun
          </h1>
          <p className="font-mono text-xs text-[#666666] mt-3 max-w-2xl leading-relaxed">
            Admin dapat menunjuk peran akun (`klien`, `pengacara`, atau `admin`). Admin tidak memiliki akses untuk melihat isi kontrak jasa hukum.
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20 gap-3 font-mono text-xs text-[#555555]">
            <Loader2 className="w-4 h-4 animate-spin text-[#111111]" />
            MEMVERIFIKASI HAK AKSES ADMIN...
          </div>
        ) : forbidden ? (
          <div className="border border-[#A63D3D] bg-[#A63D3D]/10 p-8 text-center">
            <ShieldAlert className="w-10 h-10 text-[#A63D3D] mx-auto mb-3" />
            <h2 className="font-serif-light text-2xl text-[#111111]">Akses Ditolak (403)</h2>
            <p className="font-mono text-xs text-[#555555] mt-2">
              Halaman ini hanya dapat diakses oleh akun dengan peran <strong>admin</strong>.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {error && (
              <div className="p-3 border border-[#A63D3D] bg-[#A63D3D]/10 text-[#A63D3D] font-mono text-xs">
                {error}
              </div>
            )}
            {notice && (
              <div className="p-3 border border-[#2E7D5B] bg-[#2E7D5B]/10 text-[#2E7D5B] font-mono text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            <div className="border border-[#111111] bg-[#FAF9F5] overflow-x-auto">
              <div className="px-4 py-3 border-b border-[#D6D5CF] flex items-center gap-2 font-mono text-xs font-bold uppercase">
                <Users className="w-4 h-4" /> Daftar Akun Terdaftar ({users.length})
              </div>
              <table className="w-full text-left border-collapse font-mono text-xs">
                <thead>
                  <tr className="border-b border-[#D6D5CF] bg-[#E9E8E3]/60 text-[10px] uppercase text-[#555555]">
                    <th className="p-3">Nama</th>
                    <th className="p-3">Email</th>
                    <th className="p-3">Peran Saat Ini</th>
                    <th className="p-3">Ubah Peran</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.user_id} className="border-b border-[#D6D5CF]/60">
                      <td className="p-3 font-bold text-[#111111]">{u.full_name}</td>
                      <td className="p-3 text-[#555555]">{u.email}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 border border-[#111111] bg-[#E9E8E3] uppercase text-[10px]">
                          {u.role}
                        </span>
                      </td>
                      <td className="p-3">
                        <select
                          aria-label={`Ubah peran ${u.full_name}`}
                          value={u.role}
                          disabled={savingId === u.user_id}
                          onChange={(e) =>
                            handleRoleChange(u.user_id, e.target.value as UserRole)
                          }
                          className="p-1.5 border border-[#D6D5CF] bg-white font-mono text-xs"
                        >
                          <option value="klien">klien</option>
                          <option value="pengacara">pengacara</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
