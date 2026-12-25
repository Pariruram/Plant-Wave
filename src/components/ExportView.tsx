import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileJson, Film, Image as ImageIcon } from 'lucide-react';
import type { FlowParams, SpriteData, TimelineFrame } from '../types';
import { encodeAnimatedGif } from '../utils/gifEncoder';
import { buildAsepriteJsonMeta, renderSpriteSheetCanvas } from '../utils/windEngine';

interface ExportViewProps {
  sprite: SpriteData;
  frames: TimelineFrame[];
  params: FlowParams;
  onNotify: (msg: string) => void;
}

export function ExportView({ sprite, frames, params, onNotify }: ExportViewProps) {
  const [columns, setColumns] = useState<'auto' | '4' | '6' | '8'>('auto');
  const [gifScale, setGifScale] = useState<number>(6);
  const [gifTransparent, setGifTransparent] = useState<boolean>(true);
  const [isEncoding, setIsEncoding] = useState(false);
  const sheetPreviewRef = useRef<HTMLCanvasElement | null>(null);

  const colNum = columns === 'auto' ? frames.length : Number(columns);
  const rows = Math.ceil(frames.length / Math.max(1, colNum));
  const jsonMeta = useMemo(() => buildAsepriteJsonMeta(frames, sprite, params), [frames, sprite, params]);

  useEffect(() => {
    const target = sheetPreviewRef.current;
    if (!target || frames.length === 0) return;
    const sheet = renderSpriteSheetCanvas(frames, sprite, colNum);
    target.width = sheet.width;
    target.height = sheet.height;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, 0, 0);
  }, [frames, sprite, colNum]);

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadSheet = () => {
    const sheet = renderSpriteSheetCanvas(frames, sprite, colNum);
    sheet.toBlob((blob) => {
      if (!blob) return;
      triggerDownload(blob, `${sprite.id}_sheet.png`);
      onNotify(`Saved ${sprite.id}_sheet.png`);
    }, 'image/png');
  };

  const handleDownloadJson = () => {
    const blob = new Blob([jsonMeta], { type: 'application/json' });
    triggerDownload(blob, `${sprite.id}_sheet.json`);
    onNotify(`Saved ${sprite.id}_sheet.json`);
  };

  const handleDownloadGif = () => {
    setIsEncoding(true);
    window.setTimeout(() => {
      try {
        const blob = encodeAnimatedGif(
          frames,
          sprite.width,
          sprite.height,
          params.fps,
          gifScale,
          gifTransparent ? null : '#1f242c'
        );
        triggerDownload(blob, `${sprite.id}_wave.gif`);
        onNotify(`Saved ${sprite.id}_wave.gif (${sprite.width * gifScale}×${sprite.height * gifScale})`);
      } finally {
        setIsEncoding(false);
      }
    }, 30);
  };

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-8 flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-[#f1f5f9]">
          Export Sprite Sheet & GIF
        </h1>
        <p className="text-sm text-[#94a3b8]">
          {sprite.name} · {frames.length} frames · sheet size{' '}
          <span className="font-mono tabular-nums text-[#f1f5f9]">
            {colNum * sprite.width}×{rows * sprite.height} px
          </span>
        </p>
      </div>

      {/* Preview box */}
      <div className="bg-[#16191e] border border-[#262b34] rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#262b34]">
          <span className="text-xs font-medium text-[#cbd5e1]">Sprite sheet preview</span>
          <div className="flex items-center gap-1 p-0.5 bg-[#0e1013] rounded-md border border-[#262b34]">
            {(
              [
                { id: 'auto', label: '1 row' },
                { id: '4', label: '4 cols' },
                { id: '6', label: '6 cols' },
                { id: '8', label: '8 cols' },
              ] as Array<{ id: 'auto' | '4' | '6' | '8'; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setColumns(opt.id)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  columns === opt.id
                    ? 'bg-[#262c36] text-[#f1f5f9]'
                    : 'text-[#64748b] hover:text-[#cbd5e1]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-6 overflow-x-auto bg-[#0e1013] flex items-center justify-center min-h-[220px]">
          <div className="checker-bg rounded-lg border border-[#2b313c] p-2 inline-block">
            <canvas
              ref={sheetPreviewRef}
              className="block pixelated"
              style={{
                width: Math.min(1080, colNum * sprite.width * 3),
                height: 'auto',
              }}
            />
          </div>
        </div>
      </div>

      {/* Download cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        <div className="bg-[#16191e] border border-[#262b34] rounded-xl p-5 flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-[#f1f5f9] font-semibold text-sm">
              <ImageIcon className="w-4 h-4 text-[#6ee7b7]" />
              PNG Sprite Sheet
            </div>
            <p className="text-xs text-[#94a3b8] leading-relaxed">
              Transparent RGBA8888 sheet with zero blurring — ready for Unity, Godot, GameMaker, and Defold.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadSheet}
            className="inline-flex items-center justify-center gap-1.5 w-full py-2 px-4 rounded-lg text-xs font-medium bg-[#38b27c] text-[#09120d] hover:bg-[#46c48c] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download PNG
          </button>
        </div>

        <div className="bg-[#16191e] border border-[#262b34] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-[#f1f5f9] font-semibold text-sm">
              <Film className="w-4 h-4 text-[#6ee7b7]" />
              Animated GIF
            </div>
            <div className="flex items-center justify-between text-xs text-[#94a3b8]">
              <span>Scale</span>
              <div className="flex items-center gap-1">
                {[2, 4, 6].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setGifScale(s)}
                    className={`px-2 py-0.5 rounded font-mono tabular-nums cursor-pointer ${
                      gifScale === s
                        ? 'bg-[#262c36] text-[#f1f5f9]'
                        : 'text-[#64748b] hover:text-[#cbd5e1]'
                    }`}
                  >
                    {s}×
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setGifTransparent((v) => !v)}
              className="flex items-center justify-between text-xs text-[#94a3b8] hover:text-[#f1f5f9] cursor-pointer"
            >
              <span>Transparent background</span>
              <span className="font-medium text-[#cbd5e1]">{gifTransparent ? 'Yes' : 'Dark'}</span>
            </button>
          </div>

          <button
            type="button"
            disabled={isEncoding}
            onClick={handleDownloadGif}
            className="inline-flex items-center justify-center gap-1.5 w-full py-2 px-4 rounded-lg text-xs font-medium bg-[#12151a] border border-[#2f3642] text-[#f1f5f9] hover:border-[#38b27c] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {isEncoding ? 'Encoding…' : 'Download GIF'}
          </button>
        </div>

        <div className="bg-[#16191e] border border-[#262b34] rounded-xl p-5 flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-[#f1f5f9] font-semibold text-sm">
              <FileJson className="w-4 h-4 text-[#6ee7b7]" />
              JSON (Aseprite format)
            </div>
            <p className="text-xs text-[#94a3b8] leading-relaxed">
              Frame coordinates, durations, Start → End vectors, and every effect layer configuration.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center justify-center gap-1.5 w-full py-2 px-4 rounded-lg text-xs font-medium bg-[#12151a] border border-[#2f3642] text-[#f1f5f9] hover:border-[#38b27c] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download JSON
          </button>
        </div>
      </div>

      {/* JSON Preview */}
      <div className="bg-[#12151a] border border-[#262b34] rounded-xl p-4 overflow-auto max-h-[260px]">
        <pre className="font-mono text-xs text-[#94a3b8] leading-relaxed">{jsonMeta}</pre>
      </div>
    </div>
  );
}
