import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import type { SpriteData, TimelineFrame } from '../types';

interface TimelineThumbProps {
  frame: TimelineFrame;
  sprite: SpriteData;
  active: boolean;
  onSelect: () => void;
}

function TimelineThumb({ frame, sprite, active, onSelect }: TimelineThumbProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = sprite.width;
    c.height = sprite.height;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, sprite.width, sprite.height);
    ctx.putImageData(frame.imageData, 0, 0);
  }, [frame, sprite.width, sprite.height]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group flex flex-col items-center gap-1 p-1 rounded-md border transition-colors shrink-0 cursor-pointer ${
        active
          ? 'bg-[#1f2924] border-[#38b27c]'
          : 'bg-[#12151a] border-[#262b34] hover:border-[#3d4554]'
      }`}
      title={`Frame ${frame.index + 1}`}
    >
      <div className="w-10 h-10 checker-bg-sm rounded-sm overflow-hidden flex items-center justify-center">
        <canvas ref={ref} className="w-full h-full object-contain pixelated" />
      </div>
      <span
        className={`text-[11px] font-mono tabular-nums leading-none ${
          active ? 'text-[#6ee7b7]' : 'text-[#64748b] group-hover:text-[#94a3b8]'
        }`}
      >
        {frame.index + 1}
      </span>
    </button>
  );
}

interface TimelineBarProps {
  frames: TimelineFrame[];
  sprite: SpriteData;
  currentIndex: number;
  isPlaying: boolean;
  fps: number;
  activeEffectCount: number;
  onTogglePlay: () => void;
  onSelectFrame: (idx: number) => void;
  onStep: (delta: number) => void;
}

export function TimelineBar({
  frames,
  sprite,
  currentIndex,
  isPlaying,
  fps,
  activeEffectCount,
  onTogglePlay,
  onSelectFrame,
  onStep,
}: TimelineBarProps) {
  return (
    <div className="bg-[#16191e] border border-[#262b34] rounded-xl p-3 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onStep(-1)}
            aria-label="Previous frame"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#94a3b8] hover:text-[#f1f5f9] hover:bg-[#232832] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="inline-flex items-center gap-1.5 px-3 h-8 rounded-md text-xs font-medium bg-[#38b27c] text-[#09120d] hover:bg-[#46c48c] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>

          <button
            type="button"
            onClick={() => onStep(1)}
            aria-label="Next frame"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#94a3b8] hover:text-[#f1f5f9] hover:bg-[#232832] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#94a3b8]">
          <span className="font-medium text-[#cbd5e1]">
            Active layers: {activeEffectCount}
          </span>
          <span aria-hidden="true" className="text-[#475569]">·</span>
          <span className="font-mono tabular-nums">
            Frame {currentIndex + 1} / {frames.length}
          </span>
          <span aria-hidden="true" className="text-[#475569]">·</span>
          <span className="font-mono tabular-nums">{fps} FPS</span>
          <span aria-hidden="true" className="text-[#475569]">·</span>
          <span className="font-mono tabular-nums">{Math.round(1000 / Math.max(1, fps))} ms</span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {frames.map((f, idx) => (
          <TimelineThumb
            key={f.index}
            frame={f}
            sprite={sprite}
            active={idx === currentIndex}
            onSelect={() => onSelectFrame(idx)}
          />
        ))}
      </div>
    </div>
  );
}
