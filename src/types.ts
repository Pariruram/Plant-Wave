export type FlowDirection = 'up' | 'down' | 'left';

export type ScriptLang = 'extension' | 'lua' | 'python' | 'gdshader';

export type AppView = 'studio' | 'script' | 'export' | 'breakdown';

export interface Vec2 {
  x: number; // pixel coordinate in sprite space (0 .. width - 1)
  y: number; // pixel coordinate in sprite space (0 .. height - 1)
}

export interface WaveEffectLayer {
  id: string;
  name: string;
  enabled: boolean;
  start: Vec2;
  end: Vec2;
  bandWidth: number; // width of moving wave band in pixels (default 3)
  shiftPx: number; // perpendicular shift in pixels (default 1)
  enableDownWave: boolean; // second wave shifting -normal (red)
  secondWaveOffset: number; // 0.05..0.95 phase offset of second wave
  phaseOffset: number; // 0..1 global phase offset for this layer
  cycles: number; // 1..3 wave cycles per loop
  corridorWidth: number; // 0 = full perpendicular span, >0 = localized band radius (px)
  respectAnchor: boolean; // lock pixels on anchor side
}

export interface FlowParams {
  effects: WaveEffectLayer[];
  activeEffectId: string;
  anchorEnabled: boolean;
  anchorDirection: FlowDirection;
  anchorPos: number; // 0..1 normalized position along active anchor axis
  preserveRootRows: number; // frozen pixels near anchor (0..8)
  frames: number; // 2..48
  fps: number; // 1..24
  showDisplacementMap: boolean; // green = UP 3px wave, red = DOWN 3px wave
  showArrows: boolean; // show draggable S -> E vector arrows
  showAnchorLine: boolean; // show green/dark baseline anchor guide
  showGrid: boolean;
  compareOriginal: boolean;
  zoom: number; // 6..18
}

export interface SpriteData {
  id: string;
  name: string;
  width: number;
  height: number;
  data: Uint8ClampedArray;
  defaultDirection: FlowDirection;
  defaultAnchor: number;
  description: string;
}

export interface TimelineFrame {
  index: number;
  totalFrames: number;
  imageData: ImageData;
}

export function createWaveLayer(
  id: string,
  name: string,
  start: Vec2,
  end: Vec2,
  overrides: Partial<WaveEffectLayer> = {}
): WaveEffectLayer {
  return {
    id,
    name,
    enabled: true,
    start,
    end,
    bandWidth: 3,
    shiftPx: 1,
    enableDownWave: true,
    secondWaveOffset: 0.5,
    phaseOffset: 0,
    cycles: 1,
    corridorWidth: 0,
    respectAnchor: true,
    ...overrides,
  };
}

export function getLayerSegmentLength(layer: Pick<WaveEffectLayer, 'start' | 'end'>): number {
  const len = Math.hypot(layer.end.x - layer.start.x, layer.end.y - layer.start.y);
  return len < 0.5 ? 0 : Math.floor(len + 1e-6) + 1;
}

export function buildEffectPreset(
  preset: 'single' | 'twoOut' | 'threeOut' | 'opposing',
  w: number,
  h: number
): WaveEffectLayer[] {
  const cx = Math.round((w - 1) / 2);
  const cy = Math.round((h - 1) / 2);
  const margin = Math.max(2, Math.round(Math.min(w, h) * 0.1));

  if (preset === 'twoOut') {
    return [
      createWaveLayer('fx-1', 'Effect 1', { x: cx, y: cy }, { x: w - 1 - margin, y: cy }),
      createWaveLayer('fx-2', 'Effect 2', { x: cx, y: cy }, { x: margin, y: cy }),
    ];
  }

  if (preset === 'threeOut') {
    const r = Math.max(6, Math.round(Math.min(w, h) * 0.4));
    const angles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
    return angles.map((ang, idx) =>
      createWaveLayer(
        `fx-${idx + 1}`,
        `Effect ${idx + 1}`,
        { x: cx, y: cy },
        {
          x: Math.max(0, Math.min(w - 1, Math.round(cx + Math.cos(ang) * r))),
          y: Math.max(0, Math.min(h - 1, Math.round(cy + Math.sin(ang) * r))),
        },
        { respectAnchor: false }
      )
    );
  }

  if (preset === 'opposing') {
    return [
      createWaveLayer('fx-1', 'Effect 1', { x: margin, y: cy }, { x: cx, y: cy }),
      createWaveLayer('fx-2', 'Effect 2', { x: w - 1 - margin, y: cy }, { x: cx, y: cy }),
    ];
  }

  // Default: 16 discrete pixels (e.g. x=8..23 on 32x32) for exact 1px/frame at 16 frames
  const singleStart = Math.max(0, Math.floor(w * 0.25));
  const singleEnd = Math.min(w - 1, singleStart + Math.max(7, Math.round(w * 0.5) - 1));
  return [
    createWaveLayer('fx-1', 'Effect 1', { x: singleStart, y: cy }, { x: singleEnd, y: cy }),
  ];
}

export const DEFAULT_FLOW_PARAMS: FlowParams = {
  effects: buildEffectPreset('single', 32, 32),
  activeEffectId: 'fx-1',
  anchorEnabled: true,
  anchorDirection: 'up',
  anchorPos: 0.875,
  preserveRootRows: 2,
  frames: 16,
  fps: 8,
  showDisplacementMap: true,
  showArrows: true,
  showAnchorLine: true,
  showGrid: false,
  compareOriginal: false,
  zoom: 12,
};
