import React, { useEffect, useRef, useState } from 'react';
import { Columns2, Eye, Grid3x3, Minus, MoveRight, Plus } from 'lucide-react';
import type { FlowParams, SpriteData, TimelineFrame, WaveEffectLayer } from '../types';
import {
  drawAnchorGuide,
  drawDisplacementMap,
  getDirectionLabel,
} from '../utils/windEngine';

interface CanvasStageProps {
  sprite: SpriteData;
  frame: TimelineFrame | undefined;
  params: FlowParams;
  onChangeParams: (patch: Partial<FlowParams>) => void;
  onUpdateEffect: (id: string, patch: Partial<WaveEffectLayer>) => void;
  onSelectEffect: (id: string) => void;
}

type DragTarget =
  | { type: 'start'; effectId: string }
  | { type: 'end'; effectId: string }
  | { type: 'anchor' }
  | null;

const LAYER_COLORS = ['#38b27c', '#60a5fa', '#f59e0b', '#c084fc', '#fb7185'];

export function CanvasStage({
  sprite,
  frame,
  params,
  onChangeParams,
  onUpdateEffect,
  onSelectEffect,
}: CanvasStageProps) {
  const animCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<SVGSVGElement | null>(null);
  const [dragTarget, setDragTarget] = useState<DragTarget>(null);
  const [hoverCursor, setHoverCursor] = useState<string>('crosshair');

  const zoom = params.zoom;
  const stageW = sprite.width * zoom;
  const stageH = sprite.height * zoom;
  const frameIdx = frame?.index ?? 0;

  // Render animated sprite + green/red wave displacement map
  useEffect(() => {
    const canvas = animCanvasRef.current;
    if (!canvas || !frame) return;
    canvas.width = stageW;
    canvas.height = stageH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, stageW, stageH);
    ctx.imageSmoothingEnabled = false;

    if (params.showDisplacementMap) {
      drawDisplacementMap(ctx, sprite, frameIdx, params, zoom, 0.42);
    }

    if (!scratchRef.current) {
      scratchRef.current = document.createElement('canvas');
    }
    const scratch = scratchRef.current;
    if (scratch.width !== sprite.width || scratch.height !== sprite.height) {
      scratch.width = sprite.width;
      scratch.height = sprite.height;
    }
    const sctx = scratch.getContext('2d');
    if (sctx) {
      sctx.clearRect(0, 0, sprite.width, sprite.height);
      sctx.putImageData(frame.imageData, 0, 0);
      ctx.drawImage(scratch, 0, 0, stageW, stageH);
    }

    // Subtle top pass so the green/red 3px bands stay readable across solid sprite pixels too
    if (params.showDisplacementMap) {
      drawDisplacementMap(ctx, sprite, frameIdx, params, zoom, 0.16);
    }

    if (params.showAnchorLine && params.anchorEnabled) {
      drawAnchorGuide(ctx, sprite, params, zoom);
    }

    if (params.showGrid && zoom >= 6) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 1; x < sprite.width; x++) {
        ctx.moveTo(x * zoom + 0.5, 0);
        ctx.lineTo(x * zoom + 0.5, stageH);
      }
      for (let y = 1; y < sprite.height; y++) {
        ctx.moveTo(0, y * zoom + 0.5);
        ctx.lineTo(stageW, y * zoom + 0.5);
      }
      ctx.stroke();
    }
  }, [sprite, frame, frameIdx, params, zoom, stageW, stageH]);

  // Render original comparison sprite
  useEffect(() => {
    if (!params.compareOriginal) return;
    const canvas = origCanvasRef.current;
    if (!canvas) return;
    canvas.width = stageW;
    canvas.height = stageH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, stageW, stageH);
    ctx.imageSmoothingEnabled = false;

    const scratch = document.createElement('canvas');
    scratch.width = sprite.width;
    scratch.height = sprite.height;
    const sctx = scratch.getContext('2d');
    if (sctx) {
      sctx.putImageData(
        new ImageData(new Uint8ClampedArray(sprite.data), sprite.width, sprite.height),
        0,
        0
      );
      ctx.drawImage(scratch, 0, 0, stageW, stageH);
    }

    if (params.showAnchorLine && params.anchorEnabled) {
      drawAnchorGuide(ctx, sprite, params, zoom);
    }
  }, [
    sprite,
    params.compareOriginal,
    params.showAnchorLine,
    params.anchorEnabled,
    params.anchorPos,
    params.anchorDirection,
    zoom,
    stageW,
    stageH,
  ]);

  const clientToPixel = (clientX: number, clientY: number) => {
    const svg = overlayRef.current;
    if (!svg) return { px: 0, py: 0, sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    const rx = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const ry = Math.max(0, Math.min(rect.height, clientY - rect.top));
    const sx = (rx / Math.max(1, rect.width)) * stageW;
    const sy = (ry / Math.max(1, rect.height)) * stageH;
    const px = Math.max(0, Math.min(sprite.width - 1, Math.round(sx / zoom - 0.5)));
    const py = Math.max(0, Math.min(sprite.height - 1, Math.round(sy / zoom - 0.5)));
    return { px, py, sx, sy };
  };

  const hitTestTarget = (clientX: number, clientY: number): DragTarget => {
    const svg = overlayRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const scaleX = stageW / Math.max(1, rect.width);
    const hitRadius = 16 * scaleX;
    const { sx, sy } = clientToPixel(clientX, clientY);

    if (params.showArrows) {
      // Prioritize active effect's handles first
      const ordered = [
        ...params.effects.filter((e) => e.id === params.activeEffectId),
        ...params.effects.filter((e) => e.id !== params.activeEffectId),
      ];

      for (const fx of ordered) {
        if (!fx.enabled) continue;
        const hx1 = (fx.start.x + 0.5) * zoom;
        const hy1 = (fx.start.y + 0.5) * zoom;
        const hx2 = (fx.end.x + 0.5) * zoom;
        const hy2 = (fx.end.y + 0.5) * zoom;

        if (Math.hypot(sx - hx1, sy - hy1) <= hitRadius) {
          return { type: 'start', effectId: fx.id };
        }
        if (Math.hypot(sx - hx2, sy - hy2) <= hitRadius) {
          return { type: 'end', effectId: fx.id };
        }
      }
    }

    if (params.showAnchorLine && params.anchorEnabled) {
      const anchorDist = 10 * scaleX;
      if (params.anchorDirection === 'left') {
        const ax = Math.round(params.anchorPos * (sprite.width - 1)) * zoom + zoom * 0.25;
        if (Math.abs(sx - ax) <= anchorDist) return { type: 'anchor' };
      } else {
        const ay = Math.round(params.anchorPos * (sprite.height - 1)) * zoom + zoom * 0.4;
        if (Math.abs(sy - ay) <= anchorDist) return { type: 'anchor' };
      }
    }

    return null;
  };

  const applyDrag = (target: DragTarget, clientX: number, clientY: number) => {
    if (!target) return;
    if (target.type === 'anchor') {
      const svg = overlayRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const norm =
        params.anchorDirection === 'left'
          ? (clientX - rect.left) / Math.max(1, rect.width)
          : (clientY - rect.top) / Math.max(1, rect.height);
      const clamped = Math.max(0.05, Math.min(0.95, norm));
      onChangeParams({ anchorPos: Number(clamped.toFixed(3)) });
      return;
    }

    const { px, py } = clientToPixel(clientX, clientY);
    if (target.type === 'start') {
      onUpdateEffect(target.effectId, { start: { x: px, y: py } });
    } else {
      onUpdateEffect(target.effectId, { end: { x: px, y: py } });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const hit = hitTestTarget(e.clientX, e.clientY);
    if (!hit) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (hit.type === 'start' || hit.type === 'end') {
      onSelectEffect(hit.effectId);
    }
    setDragTarget(hit);
    setHoverCursor('grabbing');
    applyDrag(hit, e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragTarget) {
      applyDrag(dragTarget, e.clientX, e.clientY);
      return;
    }
    const hit = hitTestTarget(e.clientX, e.clientY);
    if (!hit) {
      setHoverCursor('default');
    } else if (hit.type === 'anchor') {
      setHoverCursor(params.anchorDirection === 'left' ? 'ew-resize' : 'ns-resize');
    } else {
      setHoverCursor('grab');
    }
  };

  const handlePointerUp = () => {
    setDragTarget(null);
    setHoverCursor('default');
  };

  const activeEffect =
    params.effects.find((fx) => fx.id === params.activeEffectId) ?? params.effects[0];
  const anchorPx =
    params.anchorDirection === 'left'
      ? Math.round(params.anchorPos * (sprite.width - 1))
      : Math.round(params.anchorPos * (sprite.height - 1));

  const displayW = Math.min(stageW, params.compareOriginal ? 420 : 500);

  return (
    <div className="flex flex-col flex-1 min-h-[420px] bg-[#12151a] border border-[#262b34] rounded-xl overflow-hidden">
      {/* Compact viewport toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-[#262b34] bg-[#16191e]">
        <div className="flex items-center gap-2 text-xs text-[#94a3b8] min-w-0">
          <span className="font-medium text-[#f1f5f9] truncate">{sprite.name}</span>
          <span aria-hidden="true" className="text-[#475569]">·</span>
          <span className="font-mono tabular-nums whitespace-nowrap">
            {sprite.width}×{sprite.height} px
          </span>
          {params.anchorEnabled && (
            <>
              <span aria-hidden="true" className="text-[#475569]">·</span>
              <span className="whitespace-nowrap">{getDirectionLabel(params.anchorDirection)}</span>
              <span aria-hidden="true" className="text-[#475569]">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap">
                {params.anchorDirection === 'left' ? `X=${anchorPx}` : `Y=${anchorPx}`}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onChangeParams({ showDisplacementMap: !params.showDisplacementMap })}
            title="Wave map: green = UP, red = DOWN"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              params.showDisplacementMap
                ? 'bg-[#38b27c]/15 text-[#6ee7b7]'
                : 'text-[#94a3b8] hover:text-[#f1f5f9] hover:bg-[#1f242c]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Map
          </button>

          <button
            type="button"
            onClick={() => onChangeParams({ showArrows: !params.showArrows })}
            title="Show Start → End direction arrows"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              params.showArrows
                ? 'bg-[#38b27c]/15 text-[#6ee7b7]'
                : 'text-[#94a3b8] hover:text-[#f1f5f9] hover:bg-[#1f242c]'
            }`}
          >
            <MoveRight className="w-3.5 h-3.5" />
            Arrows
          </button>

          <button
            type="button"
            onClick={() => onChangeParams({ showGrid: !params.showGrid })}
            title="Pixel grid"
            className={`inline-flex items-center justify-center w-8 h-8 rounded-md transition-colors shrink-0 cursor-pointer ${
              params.showGrid
                ? 'bg-[#38b27c]/15 text-[#6ee7b7]'
                : 'text-[#94a3b8] hover:text-[#f1f5f9] hover:bg-[#1f242c]'
            }`}
          >
            <Grid3x3 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onChangeParams({ compareOriginal: !params.compareOriginal })}
            title="Compare with original"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              params.compareOriginal
                ? 'bg-[#38b27c]/15 text-[#6ee7b7]'
                : 'text-[#94a3b8] hover:text-[#f1f5f9] hover:bg-[#1f242c]'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            Compare
          </button>

          <div className="w-px h-4 bg-[#262b34] mx-1" aria-hidden="true" />

          <button
            type="button"
            onClick={() => onChangeParams({ zoom: Math.max(6, zoom - 2) })}
            aria-label="Zoom out"
            className="inline-flex items-center justify-center w-7 h-7 rounded-md text-[#94a3b8] hover:text-[#f1f5f9] hover:bg-[#1f242c] transition-colors shrink-0 cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-xs text-[#cbd5e1] tabular-nums w-9 text-center select-none">
            {zoom}×
          </span>
          <button
            type="button"
            onClick={() => onChangeParams({ zoom: Math.min(18, zoom + 2) })}
            aria-label="Zoom in"
            className="inline-flex items-center justify-center w-7 h-7 rounded-md text-[#94a3b8] hover:text-[#f1f5f9] hover:bg-[#1f242c] transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Checkerboard viewport */}
      <div className="relative flex-1 flex items-center justify-center p-6 overflow-auto bg-[#0e1013]">
        <div
          className={`flex items-center justify-center gap-6 ${
            params.compareOriginal ? 'flex-col xl:flex-row' : ''
          }`}
        >
          {params.compareOriginal && (
            <div className="flex flex-col items-center gap-2">
              <div className="checker-bg rounded-lg overflow-hidden border border-[#2b313c]">
                <canvas
                  ref={origCanvasRef}
                  className="block pixelated max-w-full h-auto"
                  style={{ width: displayW, height: 'auto' }}
                />
              </div>
              <span className="text-xs text-[#64748b]">Original sprite</span>
            </div>
          )}

          <div className="flex flex-col items-center gap-2.5">
            <div
              className="relative checker-bg rounded-lg overflow-hidden border border-[#2b313c] select-none"
              style={{ width: displayW, maxWidth: '100%' }}
            >
              <canvas
                ref={animCanvasRef}
                className="block pixelated w-full h-auto"
              />

              {/* Crisp vector overlay for draggable Start -> End arrows */}
              <svg
                ref={overlayRef}
                viewBox={`0 0 ${stageW} ${stageH}`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onPointerLeave={() => {
                  if (!dragTarget) setHoverCursor('default');
                }}
                className="absolute inset-0 w-full h-full touch-none"
                style={{ cursor: hoverCursor }}
              >
                {params.showArrows &&
                  params.effects.map((fx, idx) => {
                    if (!fx.enabled) return null;
                    const isActive = fx.id === params.activeEffectId;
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

                    // Arrowhead slightly pulled back from End handle center
                    const tipOffset = Math.min(len * 0.45, Math.max(9, zoom * 1.1));
                    const tipX = x2 - ux * tipOffset;
                    const tipY = y2 - uy * tipOffset;
                    const headLen = Math.max(8, zoom * 1.0);
                    const headW = headLen * 0.52;
                    const arrowPts = [
                      `${tipX},${tipY}`,
                      `${tipX - ux * headLen + px * headW},${tipY - uy * headLen + py * headW}`,
                      `${tipX - ux * headLen - px * headW},${tipY - uy * headLen - py * headW}`,
                    ].join(' ');

                    const handleR = isActive ? Math.max(7, zoom * 0.72) : Math.max(5, zoom * 0.5);

                    return (
                      <g key={fx.id} opacity={isActive ? 1 : 0.6}>
                        {/* Dark outline for contrast over any sprite pixel */}
                        {len > 2 && (
                          <line
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke="#090c10"
                            strokeWidth={isActive ? 4.5 : 3}
                            strokeLinecap="round"
                          />
                        )}
                        {/* Active colored arrow shaft */}
                        {len > 2 && (
                          <line
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke={color}
                            strokeWidth={isActive ? 2.4 : 1.6}
                            strokeDasharray={isActive ? undefined : '5 4'}
                            strokeLinecap="round"
                          />
                        )}
                        {/* Direction arrowhead pointing Start -> End */}
                        {len > 6 && (
                          <polygon
                            points={arrowPts}
                            fill={color}
                            stroke="#090c10"
                            strokeWidth={1.2}
                            strokeLinejoin="round"
                          />
                        )}

                        {/* Start handle (S) */}
                        <circle
                          cx={x1}
                          cy={y1}
                          r={handleR}
                          fill="#f8fafc"
                          stroke="#090c10"
                          strokeWidth={1.8}
                        />
                        <circle
                          cx={x1}
                          cy={y1}
                          r={handleR - 2}
                          fill="none"
                          stroke={color}
                          strokeWidth={isActive ? 2 : 1.5}
                        />
                        {isActive && (
                          <text
                            x={x1}
                            y={y1 + 0.5}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="#090c10"
                            fontSize={Math.max(8, handleR * 1.1)}
                            fontWeight={700}
                            fontFamily="JetBrains Mono, monospace"
                          >
                            S
                          </text>
                        )}

                        {/* End handle (E) */}
                        <circle
                          cx={x2}
                          cy={y2}
                          r={handleR}
                          fill={color}
                          stroke="#090c10"
                          strokeWidth={1.8}
                        />
                        {isActive && (
                          <text
                            x={x2}
                            y={y2 + 0.5}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="#090c10"
                            fontSize={Math.max(8, handleR * 1.1)}
                            fontWeight={700}
                            fontFamily="JetBrains Mono, monospace"
                          >
                            E
                          </text>
                        )}
                      </g>
                    );
                  })}
              </svg>
            </div>

            {/* Quiet legend / hint below canvas */}
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#64748b]">
              {params.showDisplacementMap && (
                <>
                  <span className="inline-flex items-center gap-1.5 text-[#94a3b8]">
                    <span className="inline-block w-2.5 h-2.5 rounded-[2px] bg-[#22c55e]/75" />
                    Up ({activeEffect?.bandWidth ?? 3}px)
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#94a3b8]">
                    <span className="inline-block w-2.5 h-2.5 rounded-[2px] bg-[#ef4444]/75" />
                    Down ({activeEffect?.bandWidth ?? 3}px)
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>
                Drag <span className="text-[#cbd5e1] font-mono">S</span> (start) and{' '}
                <span className="text-[#cbd5e1] font-mono">E</span> (end)
                {params.anchorEnabled ? ' or the anchor line' : ''}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
