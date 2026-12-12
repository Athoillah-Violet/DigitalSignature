'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import TopBar from '@/components/TopBar';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import {
  ArrowLeft,
  Loader2,
  Save,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Upload,
  Trash2,
  User,
} from 'lucide-react';

async function resizeImageToJpegDataUrl(file: File, maxSize = 320): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar kanvas.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export default function ProfilPengacaraPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  const [fullName, setFullName] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [specialties, setSpecialties] = useState('');
  const [experienceYears, setExperienceYears] = useState<string>('');
  const [office, setOffice] = useState('');
  const [city, setCity] = useState('');
  const [rate, setRate] = useState('');
  const [bio, setBio] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch('/api/lawyer-profile', { cache: 'no-store' });
      if (!active) return;

      if (res.status === 401) {
        router.push('/masuk?next=/profil-pengacara');
        return;
      }
      if (res.status === 403) {
        setForbidden(true);
        setLoading(false);
        return;
      }
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Gagal memuat profil pengacara.');
        setLoading(false);
        return;
      }

      const data = await res.json();
      const p = data.profile;
      setFullName(p.full_name || '');
      setPhoto(p.photo || null);
      setSpecialties(p.specialties || '');
      setExperienceYears(
        p.experience_years !== null && p.experience_years !== undefined
          ? String(p.experience_years)
          : '',
      );
      setOffice(p.office || '');
      setCity(p.city || '');
      setRate(p.rate || '');
      setBio(p.bio || '');
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [router]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Format foto harus JPG, PNG, atau WEBP.');
      e.target.value = '';
      return;
    }

    try {
      const dataUrl = await resizeImageToJpegDataUrl(file, 320);
      setPhoto(dataUrl);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedExp = experienceYears.trim();
    const parsedExp = trimmedExp === '' ? null : Number(trimmedExp);
    if (
      parsedExp !== null &&
      (!Number.isInteger(parsedExp) || parsedExp < 0 || parsedExp > 70)
    ) {
      setError('Pengalaman harus berupa angka bulat antara 0 hingga 70 tahun.');
      return;
    }

    try {
      setSaving(true);
      const res = await fetch('/api/lawyer-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photo,
          specialties,
          experience_years: parsedExp,
          office,
          city,
          rate,
          bio,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan profil pengacara.');
      }
      setPhoto(data.profile?.photo ?? photo);
      setNotice('Profil pengacara berhasil disimpan dan tampil di kartu pemilihan klien.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Terjadi galat.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#E9E8E3] text-[#111111]">
      <TopBar />
      <Navbar />

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-8 py-10 sm:py-14">
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-mono tracking-wider uppercase text-[#555555] hover:text-[#111111]"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Beranda
          </Link>
        </div>

        <div className="mb-8 border-b border-[#D6D5CF] pb-6">
          <span className="label-mono text-[#555555]">MODUL // PROFIL PENGACARA</span>
          <h1 className="text-3xl sm:text-4xl font-serif-light text-[#111111] mt-2">
            Profil Publik Pengacara
          </h1>
          <p className="font-mono text-xs text-[#666666] mt-2 leading-relaxed">
            Informasi ini ditampilkan pada kartu pemilihan pengacara saat klien mengajukan tanda tangan dokumen.
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20 gap-3 font-mono text-xs text-[#555555]">
            <Loader2 className="w-4 h-4 animate-spin text-[#111111]" />
            MEMUAT PROFIL...
          </div>
        ) : forbidden ? (
          <div className="border border-[#A63D3D] bg-[#A63D3D]/10 p-8 text-center">
            <ShieldAlert className="w-10 h-10 text-[#A63D3D] mx-auto mb-3" />
            <h2 className="font-serif-light text-2xl text-[#111111]">Khusus Akun Pengacara</h2>
            <p className="font-mono text-xs text-[#555555] mt-2">
              Halaman ini hanya dapat diakses oleh akun yang ditetapkan sebagai <strong>pengacara</strong> oleh admin.
            </p>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="border border-[#111111] bg-[#FAF9F5] p-5 sm:p-8 flex flex-col gap-5"
          >
            {error && (
              <div className="p-3 border border-[#A63D3D] bg-[#A63D3D]/10 text-[#A63D3D] font-mono text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div className="p-3 border border-[#2E7D5B] bg-[#2E7D5B]/10 text-[#2E7D5B] font-mono text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            <div>
              <label className="block label-mono text-[11px] text-[#555555] mb-1.5">
                Nama Resmi (Dari Akun Google)
              </label>
              <div className="p-3 border border-[#D6D5CF] bg-[#E9E8E3]/70 font-mono text-sm font-bold text-[#111111]">
                {fullName}
              </div>
            </div>

            <div>
              <label className="block label-mono text-[11px] text-[#555555] mb-2">
                Foto Profil (Otomatis Diperkecil ke 320×320 JPEG)
              </label>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="w-20 h-20 rounded-full border border-[#D6D5CF] bg-[#E9E8E3] overflow-hidden flex items-center justify-center shrink-0">
                  {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo} alt="Preview foto pengacara" className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-8 h-8 text-[#777777]" />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="btn-outline px-4 py-2 text-xs inline-flex items-center gap-2 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    PILIH FOTO
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoChange}
                      className="sr-only"
                    />
                  </label>

                  {photo && (
                    <button
                      type="button"
                      onClick={() => setPhoto(null)}
                      className="px-3.5 py-2 border border-[#A63D3D] text-[#A63D3D] hover:bg-[#A63D3D] hover:text-white transition-colors font-mono text-xs uppercase inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Hapus Foto
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="specialties" className="block label-mono text-[11px] text-[#555555] mb-1.5">
                  Bidang Keahlian
                </label>
                <input
                  id="specialties"
                  type="text"
                  maxLength={200}
                  value={specialties}
                  onChange={(e) => setSpecialties(e.target.value)}
                  placeholder="Mis. Hukum Perdata & Kontrak Bisnis"
                  className="w-full p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-sm"
                />
              </div>

              <div>
                <label htmlFor="experience" className="block label-mono text-[11px] text-[#555555] mb-1.5">
                  Pengalaman (Tahun)
                </label>
                <input
                  id="experience"
                  type="number"
                  min={0}
                  max={70}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  placeholder="Mis. 5"
                  className="w-full p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="office" className="block label-mono text-[11px] text-[#555555] mb-1.5">
                  Kantor / Firma Hukum
                </label>
                <input
                  id="office"
                  type="text"
                  maxLength={150}
                  value={office}
                  onChange={(e) => setOffice(e.target.value)}
                  placeholder="Mis. Firma Hukum Nusantara"
                  className="w-full p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-sm"
                />
              </div>

              <div>
                <label htmlFor="city" className="block label-mono text-[11px] text-[#555555] mb-1.5">
                  Kota Praktik
                </label>
                <input
                  id="city"
                  type="text"
                  maxLength={100}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Mis. Jakarta Selatan"
                  className="w-full p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="rate" className="block label-mono text-[11px] text-[#555555] mb-1.5">
                Tarif / Biaya Layanan (Contoh)
              </label>
              <input
                id="rate"
                type="text"
                maxLength={100}
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                placeholder="Mis. Rp 500.000 / dokumen"
                className="w-full p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-sm"
              />
            </div>

            <div>
              <label htmlFor="bio" className="block label-mono text-[11px] text-[#555555] mb-1.5">
                Bio Singkat
              </label>
              <textarea
                id="bio"
                rows={4}
                maxLength={1000}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Ringkasan latar belakang pendidikan, izin praktik, dan fokus layanan..."
                className="w-full p-3 border border-[#D6D5CF] bg-[#E9E8E3] font-mono text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="btn-black w-full py-3.5 text-xs tracking-[0.2em] flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  MENYIMPAN PROFIL...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  SIMPAN PROFIL PENGACARA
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
