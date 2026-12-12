'use client';

import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, MapPin, Briefcase, Banknote, Building2, AlertCircle } from 'lucide-react';

export interface LawyerCardItem {
  user_id: string;
  full_name: string;
  photo: string | null;
  specialties: string;
  experience_years: number | null;
  bio: string;
  office: string;
  city: string;
  rate: string;
  profile_completed?: boolean;
}

interface LawyerCardsProps {
  lawyers: LawyerCardItem[];
  selectedId: string;
  onSelect: (lawyerId: string) => void;
  loading?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function LawyerCards({
  lawyers,
  selectedId,
  onSelect,
  loading = false,
}: LawyerCardsProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleBio = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (loading) {
    return (
      <div className="border border-[#D6D5CF] bg-[#FAF9F5] p-6 font-mono text-xs text-[#555555]">
        Memuat daftar pengacara...
      </div>
    );
  }

  if (lawyers.length === 0) {
    return (
      <div className="border border-[#A63D3D] bg-[#A63D3D]/10 p-6 font-mono text-xs text-[#A63D3D] flex items-start gap-3">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold uppercase">Belum Ada Pengacara Tersedia</p>
          <p className="mt-1 text-[#555555]">
            Belum ada akun berstatus pengacara di sistem. Hubungi admin untuk menunjuk akun pengacara melalui halaman /admin terlebih dahulu.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Pilih pengacara pemeriksa dokumen"
      className="grid grid-cols-1 sm:grid-cols-2 gap-4"
    >
      {lawyers.map((lawyer) => {
        const isSelected = selectedId === lawyer.user_id;
        const isCompleted =
          lawyer.profile_completed ??
          Boolean(
            lawyer.specialties.trim() ||
              lawyer.bio.trim() ||
              lawyer.office.trim() ||
              lawyer.city.trim() ||
              lawyer.rate.trim() ||
              lawyer.experience_years !== null,
          );
        const isBioOpen = Boolean(expandedIds[lawyer.user_id]);

        return (
          <div
            key={lawyer.user_id}
            className={`border transition-all flex flex-col justify-between ${
              isSelected
                ? 'border-[#111111] bg-[#FAF9F5] ring-2 ring-[#111111]'
                : 'border-[#D6D5CF] bg-[#FAF9F5]/70 hover:border-[#111111]/60'
            }`}
          >
            <button
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelect(lawyer.user_id)}
              className="w-full text-left p-4 sm:p-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {lawyer.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={lawyer.photo}
                      alt={`Foto ${lawyer.full_name}`}
                      className="w-12 h-12 rounded-full object-cover border border-[#D6D5CF] shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-[#111111] text-[#E9E8E3] flex items-center justify-center font-mono text-sm font-bold shrink-0">
                      {getInitials(lawyer.full_name)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-serif-light text-lg font-bold text-[#111111] truncate">
                      {lawyer.full_name}
                    </div>
                    {isCompleted ? (
                      <div className="font-mono text-[11px] text-[#555555] truncate">
                        {lawyer.specialties || 'Advokat / Konsultan Hukum'}
                      </div>
                    ) : (
                      <div className="font-mono text-[11px] text-[#9A6B16]">
                        Profil belum dilengkapi
                      </div>
                    )}
                  </div>
                </div>

                <span
                  className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'border-[#111111] bg-[#111111] text-[#E9E8E3]'
                      : 'border-[#D6D5CF] bg-white text-transparent'
                  }`}
                  aria-hidden="true"
                >
                  <Check className="w-3.5 h-3.5" />
                </span>
              </div>

              {isCompleted && (
                <div className="mt-4 pt-3 border-t border-[#D6D5CF]/60 grid grid-cols-1 gap-1.5 font-mono text-[11px] text-[#444444]">
                  {lawyer.experience_years !== null && (
                    <div className="flex items-center gap-2">
                      <Briefcase className="w-3.5 h-3.5 text-[#666666] shrink-0" />
                      <span>Pengalaman: {lawyer.experience_years} tahun</span>
                    </div>
                  )}
                  {(lawyer.city || lawyer.office) && (
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-[#666666] shrink-0" />
                      <span className="truncate">
                        {[lawyer.office, lawyer.city].filter(Boolean).join(' • ')}
                      </span>
                    </div>
                  )}
                  {lawyer.office && !lawyer.city && (
                    <div className="flex items-center gap-2">
                      <Building2 className="w-3.5 h-3.5 text-[#666666] shrink-0" />
                      <span className="truncate">{lawyer.office}</span>
                    </div>
                  )}
                  {lawyer.rate && (
                    <div className="flex items-center gap-2">
                      <Banknote className="w-3.5 h-3.5 text-[#666666] shrink-0" />
                      <span className="truncate">Tarif: {lawyer.rate}</span>
                    </div>
                  )}
                </div>
              )}
            </button>

            {lawyer.bio.trim() && (
              <div className="px-4 sm:px-5 pb-3.5 border-t border-[#D6D5CF]/50 pt-2.5">
                <button
                  type="button"
                  onClick={() => toggleBio(lawyer.user_id)}
                  aria-expanded={isBioOpen}
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#555555] hover:text-[#111111] focus:outline-none focus-visible:underline cursor-pointer"
                >
                  {isBioOpen ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" /> Tutup Bio
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" /> Lihat Bio
                    </>
                  )}
                </button>
                {isBioOpen && (
                  <p className="mt-2 font-mono text-xs text-[#444444] leading-relaxed whitespace-pre-line">
                    {lawyer.bio}
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
