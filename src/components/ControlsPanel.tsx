import React, { useRef } from 'react';
import {
  ArrowLeftRight,
  Copy,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { FlowDirection, FlowParams, SpriteData, WaveEffectLayer } from '../types';
import { getLayerSegmentLength } from '../types';

interface ControlsPanelProps {
  presets: SpriteData[];
  selectedSprite: SpriteData;
  params: FlowParams;
  uploadError: string | null;
  onSelectPreset: (sprite: SpriteData) => void;
  onUploadFile: (file: File) => void;
  onChangeParams: (patch: Partial<FlowParams>) => void;
  onSelectEffect: (id: string) => void;
  onUpdateEffect: (id: string, patch: Partial<WaveEffectLayer>) => void;
  onAddEffect: () => void;
  onDuplicateEffect: (id: string) => void;
  onDeleteEffect: (id: string) => void;
  onSwapEffectDirection: (id: string) => void;
  onApplyEffectPreset: (preset: 'single' | 'twoOut' | 'threeOut' | 'opposing') => void;
  onReset: () => void;
}

const LAYER_COLORS = ['#38b27c', '#60a5fa', '#f59e0b', '#c084fc', '#fb7185'];

export function ControlsPanel({
  presets,
  selectedSprite,
  params,
  uploadError,
  onSelectPreset,
  onUploadFile,
  onChangeParams,
  onSelectEffect,
  onUpdateEffect,
  onAddEffect,
  onDuplicateEffect,
  onDeleteEffect,
  onSwapEffectDirection,
  onApplyEffectPreset,
  onReset,
}: ControlsPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    e.target.value = '';
  };

  const activeEffect =
    params.effects.find((fx) => fx.id === params.activeEffectId) ?? params.effects[0];
  const activeSegLen = activeEffect ? getLayerSegmentLength(activeEffect) : 0;
  const clampedMatchFrames = Math.max(2, Math.min(48, activeSegLen));

  return (
    <aside className="w-full lg:w-[360px] shrink-0 bg-[#16191e] border border-[#262b34] rounded-xl p-4 flex flex-col gap-5 h-fit">
      {/* Sprite picker */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#f1f5f9]">Sprite</h2>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6ee7b7] hover:text-[#a7f3d0] transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload PNG
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/webp,image/gif"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {presets.map((p) => {
            const active = selectedSprite.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPreset(p)}
                className={`px-3 py-1.5 text-left rounded-lg text-xs font-medium border transition-colors truncate cursor-pointer ${
                  active
                    ? 'bg-[#1f2924] border-[#38b27c] text-[#f1f5f9]'
                    : 'bg-[#12151a] border-[#262b34] text-[#94a3b8] hover:text-[#f1f5f9] hover:border-[#394150]'
                }`}
              >
                {p.name}
              </button>
            );
          })}
        </div>
        {uploadError && <p className="text-xs text-[#f87171]">{uploadError}</p>}
      </section>

      <div className="h-px bg-[#262b34]" />

      {/* Multi-layer Effect Stack */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#f1f5f9]">Effect Layers</h2>
          <button
            type="button"
            onClick={onAddEffect}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#6ee7b7] hover:text-[#a7f3d0] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Layer
          </button>
        </div>

        {/* Quick direction presets */}
        <div className="grid grid-cols-4 gap-1 p-1 bg-[#0e1013] rounded-lg border border-[#262b34]">
          {(
            [
              { id: 'single', label: '1 Wave' },
              { id: 'twoOut', label: '2 Out' },
              { id: 'threeOut', label: '3 Out' },
              { id: 'opposing', label: 'Inward' },
            ] as Array<{ id: 'single' | 'twoOut' | 'threeOut' | 'opposing'; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onApplyEffectPreset(item.id)}
              title={
                item.id === 'single'
                  ? 'Single wave left to right'
                  : item.id === 'twoOut'
                    ? 'Two waves outward from center'
                    : item.id === 'threeOut'
                      ? 'Three waves outward from center (120°)'
                      : 'Two opposing waves inward toward center'
              }
              className="py-1 px-1.5 rounded text-[11px] font-medium text-[#94a3b8] hover:text-[#f1f5f9] hover:bg-[#1f242c] transition-colors whitespace-nowrap cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Layer list */}
        <div className="flex flex-col gap-1.5">
          {params.effects.map((fx, idx) => {
            const isActive = fx.id === params.activeEffectId;
            const color = LAYER_COLORS[idx % LAYER_COLORS.length];
            return (
              <div
                key={fx.id}
                onClick={() => onSelectEffect(fx.id)}
                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#1c222b] border-[#3d4859]'
                    : 'bg-[#12151a] border-[#262b34] hover:border-[#343c4a]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: fx.enabled ? color : '#3b4252' }}
                    aria-hidden="true"
                  />
                  <div className="flex flex-col min-w-0">
                    <span
                      className={`text-xs font-medium truncate ${
                        fx.enabled ? 'text-[#f1f5f9]' : 'text-[#64748b] line-through'
                      }`}
                    >
                      {fx.name}
                    </span>
                    <span className="text-[11px] font-mono text-[#64748b] tabular-nums whitespace-nowrap">
                      ({Math.round(fx.start.x)},{Math.round(fx.start.y)}) → ({Math.round(fx.end.x)},
                      {Math.round(fx.end.y)})
                    </span>
                  </div>
                </div>

                <div
                  className="flex items-center gap-0.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onSwapEffectDirection(fx.id)}
                    title="Swap Start and End"
                    className="p-1 rounded text-[#94a3b8] hover:text-[#f1f5f9] hover:bg-[#262c36] cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateEffect(fx.id, { enabled: !fx.enabled })}
                    title={fx.enabled ? 'Hide effect' : 'Enable effect'}
                    className="p-1 rounded text-[#94a3b8] hover:text-[#f1f5f9] hover:bg-[#262c36] cursor-pointer"
                  >
                    {fx.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateEffect(fx.id)}
                    title="Duplicate layer"
                    className="p-1 rounded text-[#94a3b8] hover:text-[#f1f5f9] hover:bg-[#262c36] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {params.effects.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteEffect(fx.id)}
                      title="Delete layer"
                      className="p-1 rounded text-[#94a3b8] hover:text-[#f87171] hover:bg-[#262c36] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Active Layer Properties */}
      {activeEffect && (
        <>
          <div className="h-px bg-[#262b34]" />
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#cbd5e1] truncate">
                Settings: {activeEffect.name}
              </h3>
              <button
                type="button"
                onClick={() => onSwapEffectDirection(activeEffect.id)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6ee7b7] hover:text-[#a7f3d0] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeftRight className="w-3 h-3" />
                Swap S ⇄ E
              </button>
            </div>

            <SliderField
              label="Wave Band Width"
              valueLabel={`${activeEffect.bandWidth} px`}
              min={1}
              max={8}
              step={1}
              value={activeEffect.bandWidth}
              onChange={(v) => onUpdateEffect(activeEffect.id, { bandWidth: v })}
            />

            <SliderField
              label="Pixel Shift"
              valueLabel={`${activeEffect.shiftPx} px`}
              min={1}
              max={3}
              step={1}
              value={activeEffect.shiftPx}
              onChange={(v) => onUpdateEffect(activeEffect.id, { shiftPx: v })}
            />

            <ToggleRow
              label="Second wave (down, red)"
              checked={activeEffect.enableDownWave}
              onChange={(v) => onUpdateEffect(activeEffect.id, { enableDownWave: v })}
            />

            {activeEffect.enableDownWave && (
              <SliderField
                label="2nd Wave Offset"
                valueLabel={`${Math.round(activeEffect.secondWaveOffset * 100)}%`}
                min={0.05}
                max={0.95}
                step={0.05}
                value={activeEffect.secondWaveOffset}
                onChange={(v) => onUpdateEffect(activeEffect.id, { secondWaveOffset: v })}
              />
            )}

            <SliderField
              label="Layer Phase Offset"
              valueLabel={`${Math.round(activeEffect.phaseOffset * 100)}%`}
              min={0}
              max={0.95}
              step={0.05}
              value={activeEffect.phaseOffset}
              onChange={(v) => onUpdateEffect(activeEffect.id, { phaseOffset: v })}
            />

            <SliderField
              label="Corridor Width (0 = Full)"
              valueLabel={activeEffect.corridorWidth === 0 ? 'Full' : `${activeEffect.corridorWidth} px`}
              min={0}
              max={Math.max(24, Math.max(selectedSprite.width, selectedSprite.height))}
              step={2}
              value={activeEffect.corridorWidth}
              onChange={(v) => onUpdateEffect(activeEffect.id, { corridorWidth: v })}
            />

            <ToggleRow
              label="Respect anchor line"
              checked={activeEffect.respectAnchor}
              onChange={(v) => onUpdateEffect(activeEffect.id, { respectAnchor: v })}
            />
          </section>
        </>
      )}

      <div className="h-px bg-[#262b34]" />

      {/* Global Timeline & Anchor Settings */}
      <section className="flex flex-col gap-3">
        <h3 className="text-xs font-semibold text-[#cbd5e1]">Timeline & Anchor</h3>

        <SliderField
          label="Frames per Loop"
          valueLabel={`${params.frames}`}
          min={2}
          max={48}
          step={1}
          value={params.frames}
          onChange={(v) => onChangeParams({ frames: v })}
        />

        {activeSegLen >= 2 && activeSegLen !== params.frames && activeSegLen <= 48 && (
          <div className="flex items-center justify-between -mt-1.5 text-[11px] text-[#64748b]">
            <span className="font-mono tabular-nums">
              Span: {activeSegLen} px
            </span>
            <button
              type="button"
              onClick={() => onChangeParams({ frames: clampedMatchFrames })}
              className="font-medium text-[#6ee7b7] hover:text-[#a7f3d0] transition-colors cursor-pointer"
            >
              Match {clampedMatchFrames} frames (1px/frame)
            </button>
          </div>
        )}

        <SliderField
          label="Speed (FPS)"
          valueLabel={`${params.fps}`}
          min={1}
          max={24}
          step={1}
          value={params.fps}
          onChange={(v) => onChangeParams({ fps: v })}
        />

        <ToggleRow
          label="Lock anchor line"
          checked={params.anchorEnabled}
          onChange={(v) => onChangeParams({ anchorEnabled: v })}
        />

        {params.anchorEnabled && (
          <>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#0e1013] rounded-lg border border-[#262b34]">
              {(
                [
                  { id: 'up', label: 'Bottom' },
                  { id: 'down', label: 'Top' },
                  { id: 'left', label: 'Left' },
                ] as Array<{ id: FlowDirection; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    onChangeParams({
                      anchorDirection: item.id,
                      anchorPos: item.id === 'up' ? 0.875 : item.id === 'down' ? 0.1 : 0.22,
                    })
                  }
                  className={`py-1 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    params.anchorDirection === item.id
                      ? 'bg-[#232832] text-[#6ee7b7]'
                      : 'text-[#64748b] hover:text-[#cbd5e1]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <SliderField
              label="Locked Base"
              valueLabel={`${params.preserveRootRows} px`}
              min={0}
              max={8}
              step={1}
              value={params.preserveRootRows}
              onChange={(v) => onChangeParams({ preserveRootRows: v })}
            />
          </>
        )}

        <button
          type="button"
          onClick={onReset}
          className="mt-1 inline-flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-lg text-xs font-medium text-[#cbd5e1] bg-[#12151a] border border-[#262b34] hover:border-[#3c4555] hover:text-[#f1f5f9] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Parameters
        </button>
      </section>
    </aside>
  );
}

interface SliderFieldProps {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
}

function SliderField({ label, valueLabel, min, max, step, value, onChange }: SliderFieldProps) {
  return (
    <label className="flex flex-col gap-1.5 cursor-pointer">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#cbd5e1]">{label}</span>
        <span className="font-mono text-[#94a3b8] tabular-nums">{valueLabel}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider"
      />
    </label>
  );
}

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}

function ToggleRow({ label, checked, onChange }: ToggleRowProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center justify-between py-0.5 text-xs text-[#cbd5e1] hover:text-[#f1f5f9] transition-colors cursor-pointer"
    >
      <span>{label}</span>
      <span
        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
          checked ? 'bg-[#38b27c]' : 'bg-[#262b34]'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[#f1f5f9] transition-transform ${
            checked ? 'translate-x-4.5' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}
