import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Eraser, PenTool, RotateCcw } from 'lucide-react';

interface SignaturePadProps {
  label: string;
  subtitle?: string;
  value?: string;
  signedAt?: string;
  onChange: (base64: string, signedAt?: string) => void;
  required?: boolean;
  badgeText?: string;
  badgeVariant?: 'required' | 'optional' | 'warning';
  disabled?: boolean;
  signerNameHint?: string;
}

const LOGICAL_WIDTH = 420;
const LOGICAL_HEIGHT = 132;

export const SignaturePad: React.FC<SignaturePadProps> = ({
  label,
  subtitle,
  value,
  signedAt,
  onChange,
  required = false,
  badgeText,
  badgeVariant = 'optional',
  disabled = false,
  signerNameHint,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [isEditingCanvas, setIsEditingCanvas] = useState<boolean>(!value);
  const [hasCanvasStrokes, setHasCanvasStrokes] = useState<boolean>(false);

  // Sync edit mode if external value clears
  useEffect(() => {
    if (!value) {
      setIsEditingCanvas(true);
    }
  }, [value]);

  const initCanvasBackground = (canvas: HTMLCanvasElement) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_WIDTH * dpr;
    canvas.height = LOGICAL_HEIGHT * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Baseline guide
    ctx.save();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(20, LOGICAL_HEIGHT - 26);
    ctx.lineTo(LOGICAL_WIDTH - 20, LOGICAL_HEIGHT - 26);
    ctx.stroke();
    ctx.restore();

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#0f172a';
    hasStrokeRef.current = false;
    setHasCanvasStrokes(false);
  };

  useEffect(() => {
    if (isEditingCanvas && canvasRef.current) {
      initCanvasBackground(canvasRef.current);
    }
  }, [isEditingCanvas]);

  const getRelativePoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = LOGICAL_WIDTH / rect.width;
    const scaleY = LOGICAL_HEIGHT / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled || !canvasRef.current) return;
    e.preventDefault();
    canvasRef.current.setPointerCapture(e.pointerId);
    const point = getRelativePoint(e);
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    isDrawingRef.current = true;
    lastPointRef.current = point;

    // Draw initial dot for quick taps
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(point.x, point.y, 1.2, 0, Math.PI * 2);
    ctx.fill();
    hasStrokeRef.current = true;
    setHasCanvasStrokes(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || disabled || !canvasRef.current) return;
    e.preventDefault();
    const point = getRelativePoint(e);
    const last = lastPointRef.current;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx || !last) return;

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();

    lastPointRef.current = point;
    hasStrokeRef.current = true;
  };

  const exportCompactSignature = (canvas: HTMLCanvasElement): string => {
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = 380;
    exportCanvas.height = 120;
    const exportCtx = exportCanvas.getContext('2d');
    if (!exportCtx) return canvas.toDataURL('image/png');
    exportCtx.fillStyle = '#ffffff';
    exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    exportCtx.drawImage(canvas, 0, 0, exportCanvas.width, exportCanvas.height);
    return exportCanvas.toDataURL('image/png');
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    if (canvasRef.current && canvasRef.current.hasPointerCapture(e.pointerId)) {
      try {
        canvasRef.current.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    }
    if (hasStrokeRef.current && canvasRef.current) {
      const dataUrl = exportCompactSignature(canvasRef.current);
      onChange(dataUrl, new Date().toISOString());
    }
  };

  const handleClear = () => {
    if (disabled) return;
    if (canvasRef.current) {
      initCanvasBackground(canvasRef.current);
    }
    hasStrokeRef.current = false;
    setHasCanvasStrokes(false);
    setIsEditingCanvas(true);
    onChange('', undefined);
  };

  const handleResign = () => {
    if (disabled) return;
    setIsEditingCanvas(true);
    onChange('', undefined);
  };

  const badgeStyle =
    badgeVariant === 'warning'
      ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-700'
      : badgeVariant === 'required'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-700'
      : 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';

  const isSigned = Boolean(value && value.startsWith('data:image/'));

  return (
    <div
      className={`rounded-xl border p-3.5 transition-colors ${
        isSigned
          ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-700/60 dark:bg-emerald-900/10'
          : 'border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/40'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div>
          <div className="flex items-center gap-1.5">
            <PenTool className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
              {label}
              {required && <span className="text-rose-500 ml-0.5">*</span>}
            </span>
          </div>
          {subtitle && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {badgeText && (
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${badgeStyle}`}>
              {badgeText}
            </span>
          )}
          {isSigned && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-600 text-white">
              <CheckCircle2 className="w-3 h-3" />
              Assinado
            </span>
          )}
        </div>
      </div>

      {!isEditingCanvas && isSigned ? (
        <div className="space-y-2">
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-700 bg-white p-2 flex items-center justify-center">
            <img
              src={value}
              alt={label}
              className="max-h-24 w-auto object-contain select-none pointer-events-none"
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {signedAt
                ? `Registada em ${new Date(signedAt).toLocaleString('pt-AO', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}`
                : 'Assinatura digital registada'}
            </span>
            {!disabled && (
              <button
                type="button"
                onClick={handleResign}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 font-semibold transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                Assinar novamente
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="relative rounded-lg border border-slate-300 dark:border-slate-600 bg-white overflow-hidden shadow-inner">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              className={`w-full h-32 block touch-none select-none ${
                disabled ? 'cursor-not-allowed opacity-60' : 'cursor-crosshair'
              }`}
              style={{ touchAction: 'none' }}
            />
            {!hasCanvasStrokes && !isSigned && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-slate-400 select-none px-4 text-center">
                <span className="text-xs font-medium">
                  Desenhe a sua assinatura aqui com o dedo ou rato
                </span>
                {signerNameHint && (
                  <span className="text-[10px] text-slate-400/90 mt-0.5 truncate max-w-full">
                    Assinante: {signerNameHint}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {isSigned
                ? 'Assinatura capturada automaticamente ao soltar o traço.'
                : 'Assine sobre a linha tracejada acima.'}
            </span>
            {!disabled && (hasCanvasStrokes || isSigned) && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 dark:hover:bg-rose-900/20 text-[11px] font-semibold transition-colors"
              >
                <Eraser className="w-3 h-3" />
                Limpar
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
