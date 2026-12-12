'use client';

import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { ChevronLeft, ChevronRight, Move, Loader2, AlertCircle } from 'lucide-react';

const STAMP_WIDTH_PT = 220;
const STAMP_HEIGHT_PT = 64;
const STAMP_QR_ONLY_PT = 64;

export interface StampPosition {
  pageNumber: number;
  xRatio: number;
  yRatio: number;
}

interface PdfStampPreviewProps {
  file: File;
  signerName: string;
  stampStyle?: 'full' | 'qr_only';
  position: StampPosition;
  onChange: (pos: StampPosition) => void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(Math.max(val, min), max);
}

export default function PdfStampPreview({
  file,
  signerName,
  stampStyle = 'full',
  position,
  onChange,
}: PdfStampPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);

  const [totalPages, setTotalPages] = useState(1);
  const [pageSizePt, setPageSizePt] = useState<{ width: number; height: number }>({
    width: 595,
    height: 842,
  });
  const [loading, setLoading] = useState(true);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    startXRatio: number;
    startYRatio: number;
  } | null>(null);

  // Muat dokumen PDF saat file berubah
  useEffect(() => {
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;

    async function loadPdf() {
      try {
        setLoading(true);
        setRenderError(null);

        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

        const buffer = await file.arrayBuffer();
        const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
        const doc = await loadingTask.promise;

        if (cancelled) {
          await doc.cleanup();
          return;
        }

        loadedDoc = doc;
        pdfDocRef.current = doc;
        setTotalPages(doc.numPages);

        // Default ke halaman terakhir, pojok kanan bawah
        const lastPage = await doc.getPage(doc.numPages);
        const vp = lastPage.getViewport({ scale: 1 });
        const defX = Math.max(0, (vp.width - STAMP_WIDTH_PT - 24) / vp.width);
        const defY = Math.max(0, (vp.height - STAMP_HEIGHT_PT - 20) / vp.height);

        onChange({
          pageNumber: doc.numPages,
          xRatio: clamp(defX, 0, Math.max(0, 1 - STAMP_WIDTH_PT / vp.width)),
          yRatio: clamp(defY, 0, Math.max(0, 1 - STAMP_HEIGHT_PT / vp.height)),
        });
      } catch (err) {
        if (!cancelled) {
          console.error('Gagal memuat pratinjau PDF:', err);
          setRenderError('Pratinjau PDF gagal dimuat. Pastikan berkas PDF valid dan tidak terenkripsi.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadPdf();

    return () => {
      cancelled = true;
      pdfDocRef.current = null;
      loadedDoc?.cleanup().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  // Render halaman terpilih ke canvas
  useEffect(() => {
    let cancelled = false;
    let renderTask: RenderTask | null = null;

    async function renderPage() {
      const doc = pdfDocRef.current;

      if (!doc || !canvasRef.current) return;

      const safePage = clamp(position.pageNumber, 1, doc.numPages);
      const page = await doc.getPage(safePage);
      if (cancelled || !canvasRef.current) return;

      const baseVp = page.getViewport({ scale: 1 });
      setPageSizePt({ width: baseVp.width, height: baseVp.height });

      const containerWidth = containerRef.current?.clientWidth || 640;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const scale = Math.max(0.5, (containerWidth / baseVp.width) * dpr);
      const viewport = page.getViewport({ scale });

      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);

      renderTask = page.render({ canvasContext: ctx, canvas, viewport });
      try {
        await renderTask.promise;
      } catch {
        // Abaikan pembatalan render saat ganti halaman cepat
      }
    }

    renderPage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [position.pageNumber, totalPages, loading]);

  const activeStampWidthPt = stampStyle === 'qr_only' ? STAMP_QR_ONLY_PT : STAMP_WIDTH_PT;
  const stampWidthRatio = Math.min(1, activeStampWidthPt / pageSizePt.width);
  const stampHeightRatio = Math.min(1, STAMP_HEIGHT_PT / pageSizePt.height);
  const maxXRatio = Math.max(0, 1 - stampWidthRatio);
  const maxYRatio = Math.max(0, 1 - stampHeightRatio);

  const clampedXRatio = clamp(position.xRatio, 0, maxXRatio);
  const clampedYRatio = clamp(position.yRatio, 0, maxYRatio);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startXRatio: clampedXRatio,
      startYRatio: clampedYRatio,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dxRatio = (e.clientX - dragStartRef.current.pointerX) / rect.width;
    const dyRatio = (e.clientY - dragStartRef.current.pointerY) / rect.height;

    onChange({
      pageNumber: position.pageNumber,
      xRatio: clamp(dragStartRef.current.startXRatio + dxRatio, 0, maxXRatio),
      yRatio: clamp(dragStartRef.current.startYRatio + dyRatio, 0, maxYRatio),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Abaikan jika sudah dilepas
    }
    setDragging(false);
    dragStartRef.current = null;
  };

  const goToPage = (nextPage: number) => {
    const target = clamp(nextPage, 1, totalPages);
    onChange({
      ...position,
      pageNumber: target,
    });
  };

  return (
    <div className="border border-[#D6D5CF] bg-[#FAF9F5]/60 p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-[#D6D5CF]">
        <div>
          <span className="label-mono text-[10px] text-[#777777] block">
            PRATINJAU &amp; POSISI STEMPEL QR
          </span>
          <p className="font-mono text-xs text-[#444444] mt-1">
            Geser kotak stempel ke posisi yang diinginkan (mendukung mouse dan sentuh).
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => goToPage(position.pageNumber - 1)}
            disabled={position.pageNumber <= 1 || loading}
            className="p-2 border border-[#D6D5CF] bg-[#E9E8E3] hover:border-[#111111] disabled:opacity-40"
            title="Halaman Sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono text-xs px-2 min-w-[110px] text-center">
            Hal {position.pageNumber} / {totalPages}
          </span>
          <button
            type="button"
            onClick={() => goToPage(position.pageNumber + 1)}
            disabled={position.pageNumber >= totalPages || loading}
            className="p-2 border border-[#D6D5CF] bg-[#E9E8E3] hover:border-[#111111] disabled:opacity-40"
            title="Halaman Berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {renderError ? (
        <div className="p-4 border border-[#A63D3D] bg-[#A63D3D]/10 text-[#A63D3D] font-mono text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{renderError}</span>
        </div>
      ) : (
        <div
          ref={containerRef}
          className="relative w-full max-w-2xl mx-auto border border-[#D6D5CF] bg-white overflow-hidden select-none"
        >
          {loading && (
            <div className="flex items-center justify-center gap-2 py-24 font-mono text-xs text-[#555555]">
              <Loader2 className="w-4 h-4 animate-spin" />
              MEMUAT PRATINJAU HALAMAN...
            </div>
          )}

          <canvas
            ref={canvasRef}
            className={`w-full h-auto block ${loading ? 'hidden' : ''}`}
          />

          {!loading && (
            <div
              role="button"
              tabIndex={0}
              aria-label="Kotak stempel tanda tangan QR"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                left: `${clampedXRatio * 100}%`,
                top: `${clampedYRatio * 100}%`,
                width: `${stampWidthRatio * 100}%`,
                height: `${stampHeightRatio * 100}%`,
              }}
              className={`absolute touch-none border-2 border-[#111111] bg-[#FAF9F5]/90 shadow-sm flex items-center ${
                stampStyle === 'qr_only' ? 'justify-center p-1' : 'gap-1.5 px-1.5'
              } cursor-grab active:cursor-grabbing ${
                dragging ? 'ring-2 ring-[#111111]/40' : ''
              }`}
            >
              <div
                className={`${
                  stampStyle === 'qr_only' ? 'w-[82%] h-[82%]' : 'h-[80%] aspect-square'
                } border border-[#111111] bg-[#111111]/10 flex items-center justify-center shrink-0`}
              >
                <Move className="w-3.5 h-3.5 text-[#111111]" />
              </div>
              {stampStyle === 'full' && (
                <div className="min-w-0 leading-tight overflow-hidden">
                  <div className="font-mono text-[8px] sm:text-[9px] font-bold text-[#111111] truncate">
                    VERITAS QR
                  </div>
                  <div className="font-mono text-[7px] sm:text-[8px] text-[#333333] truncate">
                    {signerName || 'Penandatangan'}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
