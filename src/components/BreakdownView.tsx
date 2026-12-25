import { useEffect, useRef } from 'react';
import { SPRITE_PRESETS } from '../data/presets';
import type { FlowParams, SpriteData } from '../types';
import { buildEffectPreset, DEFAULT_FLOW_PARAMS } from '../types';
import {
  drawAnchorGuide,
  drawDisplacementMap,
  renderFrameImageData,
} from '../utils/windEngine';

interface MiniDemoProps {
  sprite: SpriteData;
  preset: 'single' | 'twoOut' | 'threeOut';
  anchorEnabled: boolean;
  title: string;
  caption: string;
  tick: number;
}

const LAYER_COLORS = ['#38b27c', '#60a5fa', '#f59e0b'];

function MiniDemo({ sprite, preset, anchorEnabled, title, caption, tick }: MiniDemoProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const zoom = 6;
  const stageW = sprite.width * zoom;
  const stageH = sprite.height * zoom;
  const effects = buildEffectPreset(preset, sprite.width, sprite.height);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width = stageW;
    canvas.height = stageH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const params: FlowParams = {
      ...DEFAULT_FLOW_PARAMS,
      effects,
      anchorEnabled,
      anchorDirection: sprite.defaultDirection,
      anchorPos: sprite.defaultAnchor,
      frames: 16,
      showDisplacementMap: true,
    };

    const frameIdx = tick % params.frames;
    const imageData = renderFrameImageData(sprite, frameIdx, params.frames, params);

    ctx.clearRect(0, 0, stageW, stageH);
    ctx.imageSmoothingEnabled = false;
    drawDisplacementMap(ctx, sprite, frameIdx, params, zoom, 0.42);

    const scratch = document.createElement('canvas');
    scratch.width = sprite.width;
    scratch.height = sprite.height;
    const sctx = scratch.getContext('2d');
    if (sctx) {
      sctx.putImageData(imageData, 0, 0);
      ctx.drawImage(scratch, 0, 0, stageW, stageH);
    }

    drawDisplacementMap(ctx, sprite, frameIdx, params, zoom, 0.16);
    if (anchorEnabled) {
      drawAnchorGuide(ctx, sprite, params, zoom);
    }
  }, [sprite, preset, anchorEnabled, tick, stageW, stageH, effects]);

  return (
    <div className="bg-[#16191e] border border-[#262b34] rounded-xl p-5 flex flex-col items-center gap-3 text-center">
      <div className="relative checker-bg rounded-lg border border-[#2b313c] overflow-hidden w-[192px] h-[192px]">
        <canvas ref={ref} className="block pixelated w-full h-full" />
        <svg viewBox={`0 0 ${stageW} ${stageH}`} className="absolute inset-0 w-full h-full pointer-events-none">
          {effects.map((fx, idx) => {
            const color = LAYER_COLORS[idx % LAYER_COLORS.length];
            const x1 = (fx.start.x + 0.5) * zoom;
            const y1 = (fx.start.y + 0.5) * zoom;
            const x2 = (fx.end.x + 0.5) * zoom;
            const y2 = (fx.end.y + 0.5) * zoom;
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.hypot(dx, dy);
            const ux = len > 0.1 ? dx / len : 1;
            const uy = len > 0.1 ? dy / len : 0;
            const px = -uy;
            const py = ux;
            const tipX = x2 - ux * 6;
            const tipY = y2 - uy * 6;
            const pts = `${tipX},${tipY} ${tipX - ux * 9 + px * 5},${tipY - uy * 9 + py * 5} ${tipX - ux * 9 - px * 5},${tipY - uy * 9 - py * 5}`;
            return (
              <g key={fx.id}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#090c10" strokeWidth={3.5} strokeLinecap="round" />
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={2} strokeLinecap="round" />
                <polygon points={pts} fill={color} stroke="#090c10" strokeWidth={1} />
                <circle cx={x1} cy={y1} r={3.5} fill="#f8fafc" stroke="#090c10" strokeWidth={1.2} />
                <circle cx={x2} cy={y2} r={3.5} fill={color} stroke="#090c10" strokeWidth={1.2} />
              </g>
            );
          })}
        </svg>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold text-[#f1f5f9]">{title}</h3>
        <p className="text-xs text-[#94a3b8] leading-relaxed max-w-[260px]">{caption}</p>
      </div>
    </div>
  );
}

interface BreakdownViewProps {
  tick: number;
  onTryPreset: (spriteId: string, preset: 'single' | 'twoOut' | 'threeOut' | 'opposing') => void;
}

export function BreakdownView({ tick, onTryPreset }: BreakdownViewProps) {
  const daisy = SPRITE_PRESETS[0];
  const tree = SPRITE_PRESETS[2];

  return (
    <div className="max-w-[1160px] mx-auto px-6 py-8 flex flex-col gap-8">
      <div className="flex flex-col gap-2 max-w-2xl">
        <h1 className="text-2xl font-bold tracking-tight text-[#f1f5f9]">
          How the 3px Wave & Effect Layers Work
        </h1>
        <p className="text-sm text-[#94a3b8] leading-relaxed">
          Each wave lifts a <span className="text-[#f1f5f9] font-mono">3px</span> band upward
          (shown in <span className="text-[#4ade80]">green</span> on the map) along the vector
          from <span className="text-[#f1f5f9] font-mono">S</span> to{' '}
          <span className="text-[#f1f5f9] font-mono">E</span>. A trailing second wave shifts{' '}
          <span className="text-[#f1f5f9] font-mono">3px</span> downward (shown in{' '}
          <span className="text-[#f87171]">red</span>). Stack as many layers as you need in any
          direction — outward from center, opposing inward, or diagonal.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <MiniDemo
          sprite={daisy}
          preset="single"
          anchorEnabled={true}
          title="1 Wave Left → Right"
          caption="A 3px band travels along arrow S → E. Green shifts pixels up; red trails behind shifting pixels down."
          tick={tick}
        />
        <MiniDemo
          sprite={daisy}
          preset="twoOut"
          anchorEnabled={true}
          title="2 Waves Outward"
          caption="Two independent layers start at the center and sweep left and right simultaneously."
          tick={tick}
        />
        <MiniDemo
          sprite={tree}
          preset="threeOut"
          anchorEnabled={false}
          title="3 Waves Radial"
          caption="Three layers radiate from the center at 120° — great for foliage canopies, bushes, and pulses."
          tick={tick}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onTryPreset('daisy', 'single')}
          className="px-4 py-2 rounded-lg text-xs font-medium bg-[#38b27c] text-[#09120d] hover:bg-[#46c48c] transition-colors cursor-pointer"
        >
          Try: 1 Wave
        </button>
        <button
          type="button"
          onClick={() => onTryPreset('daisy', 'twoOut')}
          className="px-4 py-2 rounded-lg text-xs font-medium bg-[#16191e] border border-[#262b34] text-[#f1f5f9] hover:border-[#38b27c] transition-colors cursor-pointer"
        >
          Try: 2 Outward
        </button>
        <button
          type="button"
          onClick={() => onTryPreset('tree', 'threeOut')}
          className="px-4 py-2 rounded-lg text-xs font-medium bg-[#16191e] border border-[#262b34] text-[#f1f5f9] hover:border-[#38b27c] transition-colors cursor-pointer"
        >
          Try: 3 Radial
        </button>
        <button
          type="button"
          onClick={() => onTryPreset('daisy', 'opposing')}
          className="px-4 py-2 rounded-lg text-xs font-medium bg-[#16191e] border border-[#262b34] text-[#f1f5f9] hover:border-[#38b27c] transition-colors cursor-pointer"
        >
          Try: Inward
        </button>
      </div>
    </div>
  );
}
