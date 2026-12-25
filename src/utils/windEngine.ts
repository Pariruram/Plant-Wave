import type { FlowDirection, FlowParams, SpriteData, TimelineFrame, WaveEffectLayer } from '../types';

export interface WaveSample {
  dx: number;
  dy: number;
  /** Positive when shifted UP (+normal), negative when shifted DOWN (-normal), 0 neutral */
  mapState: -1 | 0 | 1;
}

export function isAnchorLocked(x: number, y: number, width: number, height: number, params: FlowParams): boolean {
  if (!params.anchorEnabled) return false;
  if (params.anchorDirection === 'left') {
    const ax = Math.round(params.anchorPos * (width - 1));
    return x <= ax + params.preserveRootRows;
  }
  const ay = Math.round(params.anchorPos * (height - 1));
  if (params.anchorDirection === 'up') {
    return y >= ay - params.preserveRootRows;
  }
  return y <= ay + params.preserveRootRows;
}

/**
 * Evaluates a single wave effect layer at pixel (x, y) for frameIdx/totalFrames.
 * Wave 1 shifts a `bandWidth`-px strip UP (+normal) traveling Start -> End.
 * Wave 2 (when enabled) shifts a `bandWidth`-px strip DOWN (-normal) offset by `secondWaveOffset`.
 */
export function evaluateLayerAtPixel(
  layer: WaveEffectLayer,
  x: number,
  y: number,
  frameIdx: number,
  totalFrames: number
): { dx: number; dy: number; dir: -1 | 0 | 1 } {
  if (!layer.enabled) return { dx: 0, dy: 0, dir: 0 };

  const vx = layer.end.x - layer.start.x;
  const vy = layer.end.y - layer.start.y;
  const len = Math.hypot(vx, vy);
  if (len < 0.5) return { dx: 0, dy: 0, dir: 0 };

  // Unit tangent along wave direction (Start -> End)
  const ux = vx / len;
  const uy = vy / len;

  // Unit normal pointing UP when arrow goes left -> right (1, 0) => (0, -1)
  const nx = uy;
  const ny = -ux;

  const rx = x - layer.start.x;
  const ry = y - layer.start.y;

  // Signed projection along Start -> End segment, snapped cleanly to integer pixel bins
  const segLen = Math.floor(len + 1e-6) + 1;
  const s = rx * ux + ry * uy;
  const si = Math.floor(s + 1e-6);
  if (si < 0 || si >= segLen) return { dx: 0, dy: 0, dir: 0 };

  // Optional corridor restriction perpendicular to the vector
  if (layer.corridorWidth > 0) {
    const perp = Math.abs(rx * nx + ry * ny);
    if (perp > layer.corridorWidth * 0.5 + 1e-6) return { dx: 0, dy: 0, dir: 0 };
  }

  const safeTotal = Math.max(1, totalFrames);
  const startPhase = Math.round(layer.phaseOffset * segLen);
  const rawPos = Math.floor((frameIdx * layer.cycles * segLen) / safeTotal) + startPhase;
  const pos1 = ((rawPos % segLen) + segLen) % segLen;
  const rel1 = ((si - pos1) % segLen + segLen) % segLen;
  const inUpWave = rel1 < layer.bandWidth;

  let inDownWave = false;
  if (layer.enableDownWave) {
    // Lock the offset between wave 1 and wave 2 as a constant integer pixel distance
    const downShift = Math.round(layer.secondWaveOffset * segLen);
    const pos2 = (pos1 + downShift) % segLen;
    const rel2 = ((si - pos2) % segLen + segLen) % segLen;
    inDownWave = rel2 < layer.bandWidth;
  }

  let dir: -1 | 0 | 1 = 0;
  if (inUpWave && !inDownWave) dir = 1;
  else if (inDownWave && !inUpWave) dir = -1;

  if (dir === 0) return { dx: 0, dy: 0, dir: 0 };

  return {
    dx: Math.round(nx * layer.shiftPx * dir),
    dy: Math.round(ny * layer.shiftPx * dir),
    dir,
  };
}

/**
 * Sums all active wave layers at pixel (x, y).
 */
export function evaluateCompositeAtPixel(
  x: number,
  y: number,
  width: number,
  height: number,
  frameIdx: number,
  totalFrames: number,
  params: FlowParams
): WaveSample {
  const locked = isAnchorLocked(x, y, width, height, params);
  let dx = 0;
  let dy = 0;
  let netDir = 0;

  for (const layer of params.effects) {
    if (!layer.enabled) continue;
    if (locked && layer.respectAnchor) continue;
    const res = evaluateLayerAtPixel(layer, x, y, frameIdx, totalFrames);
    if (res.dir !== 0) {
      dx += res.dx;
      dy += res.dy;
      netDir += res.dir;
    }
  }

  const mapState: -1 | 0 | 1 = netDir > 0 ? 1 : netDir < 0 ? -1 : 0;
  return { dx, dy, mapState };
}

/**
 * Renders one crisp pixel-art frame using inverse sampling so multi-layer opposing
 * waves never tear holes in the sprite while keeping 3px columns razor sharp.
 */
export function renderFrameImageData(
  sprite: SpriteData,
  frameIdx: number,
  totalFrames: number,
  params: FlowParams
): ImageData {
  const { width, height, data } = sprite;
  const out = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sample = evaluateCompositeAtPixel(x, y, width, height, frameIdx, totalFrames, params);
      const sx = x - sample.dx;
      const sy = y - sample.dy;
      if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue;
      const sIdx = (sy * width + sx) * 4;
      if (data[sIdx + 3] === 0) continue;
      const dIdx = (y * width + x) * 4;
      out[dIdx] = data[sIdx];
      out[dIdx + 1] = data[sIdx + 1];
      out[dIdx + 2] = data[sIdx + 2];
      out[dIdx + 3] = data[sIdx + 3];
    }
  }

  return new ImageData(out, width, height);
}

export function buildTimelineFrames(sprite: SpriteData, params: FlowParams): TimelineFrame[] {
  const result: TimelineFrame[] = [];
  for (let i = 0; i < params.frames; i++) {
    result.push({
      index: i,
      totalFrames: params.frames,
      imageData: renderFrameImageData(sprite, i, params.frames, params),
    });
  }
  return result;
}

/**
 * Draws the displacement map:
 * - Green cells for pixels moved UP (+normal) by a wave band
 * - Red cells for pixels moved DOWN (-normal) by a wave band
 */
export function drawDisplacementMap(
  ctx: CanvasRenderingContext2D,
  sprite: SpriteData,
  frameIdx: number,
  params: FlowParams,
  zoom: number,
  alpha = 0.42
) {
  const { width, height } = sprite;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const { mapState } = evaluateCompositeAtPixel(x, y, width, height, frameIdx, params.frames, params);
      if (mapState === 0) continue;
      ctx.fillStyle =
        mapState === 1
          ? `rgba(34, 197, 94, ${alpha})` // Green = UP
          : `rgba(239, 68, 68, ${alpha})`; // Red = DOWN
      ctx.fillRect(x * zoom, y * zoom, zoom, zoom);
    }
  }
}

export function drawAnchorGuide(
  ctx: CanvasRenderingContext2D,
  sprite: SpriteData,
  params: FlowParams,
  zoom: number
) {
  if (!params.anchorEnabled) return;
  const { width, height } = sprite;
  if (params.anchorDirection === 'left') {
    const ax = Math.round(params.anchorPos * (width - 1));
    ctx.fillStyle = '#0b0e12';
    ctx.fillRect(ax * zoom - 2, 0, zoom + 4, height * zoom);
    ctx.fillStyle = '#38b27c';
    ctx.fillRect(ax * zoom, 0, Math.max(2, Math.floor(zoom * 0.45)), height * zoom);
  } else {
    const ay = Math.round(params.anchorPos * (height - 1));
    ctx.fillStyle = '#0b0e12';
    ctx.fillRect(0, ay * zoom, width * zoom, Math.max(3, Math.floor(zoom * 0.35)));
    ctx.fillStyle = '#38b27c';
    ctx.fillRect(0, ay * zoom + Math.max(3, Math.floor(zoom * 0.38)), width * zoom, Math.max(3, Math.floor(zoom * 0.35)));
  }
}

export function renderSpriteSheetCanvas(
  frames: TimelineFrame[],
  sprite: SpriteData,
  columns?: number
): HTMLCanvasElement {
  const cols = columns && columns > 0 ? Math.min(columns, frames.length) : frames.length;
  const rows = Math.ceil(frames.length / cols);

  const canvas = document.createElement('canvas');
  canvas.width = cols * sprite.width;
  canvas.height = rows * sprite.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = false;

  const scratch = document.createElement('canvas');
  scratch.width = sprite.width;
  scratch.height = sprite.height;
  const sctx = scratch.getContext('2d');
  if (!sctx) return canvas;

  frames.forEach((f, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    sctx.putImageData(f.imageData, 0, 0);
    ctx.drawImage(scratch, col * sprite.width, row * sprite.height);
  });

  return canvas;
}

export function buildAsepriteJsonMeta(
  frames: TimelineFrame[],
  sprite: SpriteData,
  params: FlowParams
): string {
  const durationMs = Math.round(1000 / Math.max(1, params.fps));
  const frameMap: Record<string, object> = {};

  frames.forEach((f, idx) => {
    frameMap[`${sprite.id}_wave_${f.index}.aseprite`] = {
      frame: { x: idx * sprite.width, y: 0, w: sprite.width, h: sprite.height },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: sprite.width, h: sprite.height },
      sourceSize: { w: sprite.width, h: sprite.height },
      duration: durationMs,
    };
  });

  return JSON.stringify(
    {
      frames: frameMap,
      meta: {
        app: 'PlantWave',
        image: `${sprite.id}_sheet.png`,
        format: 'RGBA8888',
        size: { w: frames.length * sprite.width, h: sprite.height },
        scale: '1',
        frameTags: [
          {
            name: 'WaveFlow',
            from: 0,
            to: Math.max(0, frames.length - 1),
            direction: 'forward',
          },
        ],
        anchor: {
          enabled: params.anchorEnabled,
          direction: params.anchorDirection,
          position: Number(params.anchorPos.toFixed(3)),
          preserveRootRows: params.preserveRootRows,
        },
        effects: params.effects.map((fx) => ({
          name: fx.name,
          enabled: fx.enabled,
          start: fx.start,
          end: fx.end,
          bandWidth: fx.bandWidth,
          shiftPx: fx.shiftPx,
          enableDownWave: fx.enableDownWave,
          secondWaveOffset: Number(fx.secondWaveOffset.toFixed(2)),
          phaseOffset: Number(fx.phaseOffset.toFixed(2)),
          cycles: fx.cycles,
          corridorWidth: fx.corridorWidth,
          respectAnchor: fx.respectAnchor,
        })),
      },
    },
    null,
    2
  );
}

export function getDirectionLabel(direction: FlowDirection): string {
  if (direction === 'up') return 'Bottom anchor (UpFlow)';
  if (direction === 'down') return 'Top anchor (DownFlow)';
  return 'Left anchor (LeftFlow)';
}
