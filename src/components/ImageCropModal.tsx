import {
  Check,
  Crop,
  Loader2,
  Move,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';

export type CropMode = 'avatar' | 'banner';

interface ImageCropModalProps {
  isOpen: boolean;
  file: File | null;
  mode: CropMode;
  lang: 'ar' | 'en' | 'fr';
  isSaving?: boolean;
  onClose: () => void;
  onConfirm: (dataUrl: string, info: { mime: string; sizeBytes: number }) => void;
}

const OUTPUT_SPECS: Record<
  CropMode,
  { outW: number; outH: number; aspect: number; previewW: number; previewH: number }
> = {
  avatar: { outW: 512, outH: 512, aspect: 1, previewW: 260, previewH: 260 },
  banner: { outW: 1200, outH: 400, aspect: 3, previewW: 360, previewH: 120 },
};

function encodeCanvasSafe(
  canvas: HTMLCanvasElement,
  quality = 0.86
): { dataUrl: string; mime: string } {
  try {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp;base64,')) {
      return { dataUrl: webp, mime: 'image/webp' };
    }
  } catch {
    // Fallback to JPEG below
  }
  return {
    dataUrl: canvas.toDataURL('image/jpeg', quality),
    mime: 'image/jpeg',
  };
}

function estimateBase64Bytes(dataUrl: string): number {
  const idx = dataUrl.indexOf(',');
  if (idx === -1) return 0;
  const b64 = dataUrl.slice(idx + 1);
  return Math.round((b64.length * 3) / 4);
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  isOpen,
  file,
  mode,
  lang,
  isSaving = false,
  onClose,
  onConfirm,
}) => {
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';
  const spec = OUTPUT_SPECS[mode];

  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [previewSize, setPreviewSize] = useState<{ w: number; h: number }>({
    w: spec.previewW,
    h: spec.previewH,
  });

  const imgRef = useRef<HTMLImageElement | null>(null);
  const viewportWrapRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const updateSize = () => {
      const avail = viewportWrapRef.current?.clientWidth || window.innerWidth - 72;
      const w = Math.max(180, Math.min(spec.previewW, avail));
      const h = Math.round(w / spec.aspect);
      setPreviewSize({ w, h });
    };
    if (isOpen) {
      updateSize();
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }
  }, [isOpen, spec.aspect, spec.previewW]);

  const resetTransform = useCallback(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    if (!isOpen || !file) {
      setImgSrc(null);
      setNaturalSize(null);
      setError(null);
      resetTransform();
      return;
    }

    const allowed = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);
    const mimeLower = (file.type || '').toLowerCase();
    const extOk = /\.(jpe?g|png|webp|gif)$/i.test(file.name || '');
    if (mimeLower ? !allowed.has(mimeLower) : !extOk) {
      setError(
        isAr
          ? 'صيغة الملف غير مدعومة. اختر JPG أو PNG أو WEBP.'
          : isFr
          ? 'Format non pris en charge. Choisissez JPG, PNG ou WEBP.'
          : 'Unsupported file format. Please choose JPG, PNG, or WEBP.'
      );
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError(
        isAr
          ? 'الملف الأصلي كبير جداً (الحد الأقصى 12MB قبل الضغط).'
          : isFr
          ? 'Le fichier source est trop volumineux (max 12MB).'
          : 'Source image is too large (max 12MB before compression).'
      );
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setImgSrc(objectUrl);
    setError(null);
    resetTransform();

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [isOpen, file, isAr, isFr, resetTransform]);

  if (!isOpen) return null;

  const getBaseScale = () => {
    if (!naturalSize) return 1;
    return Math.max(previewSize.w / naturalSize.w, previewSize.h / naturalSize.h);
  };

  const clampOffset = (nextX: number, nextY: number, currentZoom: number) => {
    if (!naturalSize) return { x: 0, y: 0 };
    const base = getBaseScale();
    const drawnW = naturalSize.w * base * currentZoom;
    const drawnH = naturalSize.h * base * currentZoom;
    const maxX = Math.max(0, (drawnW - previewSize.w) / 2);
    const maxY = Math.max(0, (drawnH - previewSize.h) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nextX)),
      y: Math.max(-maxY, Math.min(maxY, nextY)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize || isSaving || processing) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(clampOffset(dragStartRef.current.ox + dx, dragStartRef.current.oy + dy, zoom));
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleZoomChange = (nextZoom: number) => {
    const clampedZ = Math.max(1, Math.min(3, nextZoom));
    setZoom(clampedZ);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZ));
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    handleZoomChange(zoom + delta);
  };

  const handleApplyCrop = () => {
    const img = imgRef.current;
    if (!img || !naturalSize) return;
    setProcessing(true);
    setError(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = spec.outW;
      canvas.height = spec.outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      ctx.fillStyle = '#080B16';
      ctx.fillRect(0, 0, spec.outW, spec.outH);

      const base = getBaseScale();
      const totalScale = base * zoom;
      const ratioX = spec.outW / previewSize.w;
      const ratioY = spec.outH / previewSize.h;

      const drawnW = naturalSize.w * totalScale * ratioX;
      const drawnH = naturalSize.h * totalScale * ratioY;
      const drawX = (spec.outW - drawnW) / 2 + offset.x * ratioX;
      const drawY = (spec.outH - drawnH) / 2 + offset.y * ratioY;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, drawX, drawY, drawnW, drawnH);

      let encoded = encodeCanvasSafe(canvas, 0.85);
      let bytes = estimateBase64Bytes(encoded.dataUrl);
      if (bytes > 1.2 * 1024 * 1024) {
        encoded = encodeCanvasSafe(canvas, 0.72);
        bytes = estimateBase64Bytes(encoded.dataUrl);
      }
      if (bytes > 1.2 * 1024 * 1024) {
        encoded = encodeCanvasSafe(canvas, 0.58);
        bytes = estimateBase64Bytes(encoded.dataUrl);
      }

      onConfirm(encoded.dataUrl, { mime: encoded.mime, sizeBytes: bytes });
    } catch {
      setError(
        isAr
          ? 'تعذّرت معالجة الصورة. جرّب صورة أخرى.'
          : isFr
          ? "Échec du recadrage de l'image."
          : 'Failed to crop image. Please try another file.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const baseScale = getBaseScale();
  const displayW = naturalSize ? naturalSize.w * baseScale * zoom : previewSize.w;
  const displayH = naturalSize ? naturalSize.h * baseScale * zoom : previewSize.h;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'avatar' ? 'Crop Avatar' : 'Crop Banner'}
    >
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#0E1326] shadow-2xl overflow-hidden text-[#F8FAFC]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#00E5FF]/15 text-[#00E5FF]">
              <Crop className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold">
                {mode === 'avatar'
                  ? isAr
                    ? 'قص وتعديل الصورة الشخصية'
                    : isFr
                    ? "Recadrer l'avatar"
                    : 'Crop & Frame Avatar'
                  : isAr
                  ? 'قص وتعديل غلاف الحساب'
                  : isFr
                  ? 'Recadrer la bannière'
                  : 'Crop & Frame Banner'}
              </h3>
              <p className="text-[11px] text-[#94A3B8]">
                {mode === 'avatar'
                  ? '512 × 512 · WEBP / JPG'
                  : '1200 × 400 · 3:1 WEBP / JPG'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSaving || processing}
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[#94A3B8] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Crop Viewport */}
        <div className="p-5 space-y-4">
          {error ? (
            <div className="rounded-2xl border border-red-400/35 bg-red-500/10 p-4 text-xs text-red-200 text-center">
              {error}
            </div>
          ) : (
            <>
              <div ref={viewportWrapRef} className="w-full flex flex-col items-center gap-2">
                <div
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onWheel={handleWheel}
                  style={{ width: previewSize.w, height: previewSize.h }}
                  className={`relative overflow-hidden border-2 border-[#00E5FF]/60 bg-[#080B16] select-none touch-none max-w-full ${
                    mode === 'avatar' ? 'rounded-full' : 'rounded-2xl'
                  } ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
                >
                  {imgSrc && (
                    <img
                      ref={imgRef}
                      src={imgSrc}
                      alt="Crop preview"
                      draggable={false}
                      onLoad={(e) => {
                        const target = e.currentTarget;
                        setNaturalSize({
                          w: target.naturalWidth || 1,
                          h: target.naturalHeight || 1,
                        });
                      }}
                      style={{
                        width: displayW,
                        height: displayH,
                        left: `calc(50% + ${offset.x}px)`,
                        top: `calc(50% + ${offset.y}px)`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className="pointer-events-none absolute max-w-none select-none"
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 border border-white/25 ${
                      mode === 'avatar' ? 'rounded-full' : 'rounded-2xl'
                    }`}
                  />
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                  <Move className="h-3.5 w-3.5 text-[#00E5FF]" />
                  <span>
                    {isAr
                      ? 'اسحب الصورة لتحريكها واستخدم الشريط للتكبير'
                      : isFr
                      ? 'Glissez pour déplacer et zoomez avec le curseur'
                      : 'Drag to reposition and use the slider to zoom'}
                  </span>
                </div>
              </div>

              {/* Zoom Controls */}
              <div className="rounded-2xl border border-white/10 bg-[#080B16]/80 px-4 py-3 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleZoomChange(zoom - 0.15)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-[#CBD5E1] hover:text-white cursor-pointer"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.02}
                  value={zoom}
                  onChange={(e) => handleZoomChange(Number(e.target.value))}
                  className="flex-1 accent-[#00E5FF] cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => handleZoomChange(zoom + 0.15)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-[#CBD5E1] hover:text-white cursor-pointer"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <span className="w-11 text-right font-mono-tabular text-[11px] text-[#00E5FF]">
                  {zoom.toFixed(1)}×
                </span>
                <button
                  type="button"
                  onClick={resetTransform}
                  title={isAr ? 'إعادة ضبط' : 'Reset'}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-[#94A3B8] hover:text-white cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2.5 border-t border-white/10 px-5 py-4 bg-[#080B16]/50">
          <button
            type="button"
            disabled={isSaving || processing}
            onClick={onClose}
            className="min-h-[42px] rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-[#CBD5E1] hover:bg-white/5 cursor-pointer"
          >
            {isAr ? 'إلغاء' : isFr ? 'Annuler' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={Boolean(error) || !naturalSize || isSaving || processing}
            onClick={handleApplyCrop}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#2563EB] px-5 py-2 text-xs font-bold text-[#080B16] shadow-lg shadow-[#00E5FF]/20 hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            {isSaving || processing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            <span>
              {isSaving
                ? isAr
                  ? 'جارٍ الحفظ...'
                  : isFr
                  ? 'Enregistrement...'
                  : 'Saving...'
                : isAr
                ? 'اعتماد وحفظ الصورة'
                : isFr
                ? 'Appliquer & Enregistrer'
                : 'Crop & Save'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
