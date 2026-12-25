/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Github } from 'lucide-react';
import { BreakdownView } from './components/BreakdownView';
import { CanvasStage } from './components/CanvasStage';
import { ControlsPanel } from './components/ControlsPanel';
import { ExportView } from './components/ExportView';
import { ScriptView } from './components/ScriptView';
import { TimelineBar } from './components/TimelineBar';
import { loadImageFileToSprite, SPRITE_PRESETS } from './data/presets';
import type { AppView, FlowParams, SpriteData, WaveEffectLayer } from './types';
import { buildEffectPreset, createWaveLayer, DEFAULT_FLOW_PARAMS } from './types';
import { buildAsepriteExtensionBlob } from './utils/asepriteExtension';
import { buildTimelineFrames } from './utils/windEngine';

const STORAGE_KEY = 'plantwave_flow_params_v3';

function loadInitialParams(): FlowParams {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_FLOW_PARAMS;
    const parsed = JSON.parse(raw) as Partial<FlowParams>;
    if (!Array.isArray(parsed.effects) || parsed.effects.length === 0) {
      return DEFAULT_FLOW_PARAMS;
    }
    return {
      ...DEFAULT_FLOW_PARAMS,
      ...parsed,
      frames: Math.max(2, Math.min(48, Math.round(parsed.frames ?? DEFAULT_FLOW_PARAMS.frames))),
      fps: Math.max(1, Math.min(24, Math.round(parsed.fps ?? DEFAULT_FLOW_PARAMS.fps))),
    };
  } catch {
    return DEFAULT_FLOW_PARAMS;
  }
}

export default function App() {
  const [view, setView] = useState<AppView>('studio');
  const [params, setParams] = useState<FlowParams>(() => loadInitialParams());
  const [selectedSprite, setSelectedSprite] = useState<SpriteData>(SPRITE_PRESETS[0]);
  const [currentFrameIdx, setCurrentFrameIdx] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(params));
    } catch {
      // Ignore storage quota errors
    }
  }, [params]);

  const timelineFrames = useMemo(
    () => buildTimelineFrames(selectedSprite, params),
    [selectedSprite, params]
  );

  useEffect(() => {
    if (currentFrameIdx >= timelineFrames.length) {
      setCurrentFrameIdx(0);
    }
  }, [timelineFrames.length, currentFrameIdx]);

  useEffect(() => {
    if (!isPlaying || timelineFrames.length === 0) return;
    let rafId = 0;
    let lastTime = performance.now();
    const intervalMs = 1000 / Math.max(1, params.fps);

    const tick = (now: number) => {
      const elapsed = now - lastTime;
      if (elapsed >= intervalMs) {
        lastTime = elapsed > intervalMs * 2 ? now : now - (elapsed % intervalMs);
        setCurrentFrameIdx((prev) => (prev + 1) % timelineFrames.length);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, params.fps, timelineFrames.length]);

  const handleChangeParams = useCallback((patch: Partial<FlowParams>) => {
    setParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectEffect = useCallback((id: string) => {
    setParams((prev) => ({ ...prev, activeEffectId: id }));
  }, []);

  const handleUpdateEffect = useCallback((id: string, patch: Partial<WaveEffectLayer>) => {
    setParams((prev) => ({
      ...prev,
      effects: prev.effects.map((fx) => (fx.id === id ? { ...fx, ...patch } : fx)),
    }));
  }, []);

  const handleAddEffect = useCallback(() => {
    setParams((prev) => {
      const nextNum = prev.effects.length + 1;
      const cx = Math.round((selectedSprite.width - 1) / 2);
      const cy = Math.round((selectedSprite.height - 1) / 2);
      const margin = Math.max(2, Math.round(Math.min(selectedSprite.width, selectedSprite.height) * 0.1));
      const newLayer = createWaveLayer(
        `fx-${Date.now()}`,
        `Effect ${nextNum}`,
        { x: cx, y: cy },
        {
          x: nextNum % 2 === 0 ? margin : selectedSprite.width - 1 - margin,
          y: Math.max(2, Math.min(selectedSprite.height - 3, cy + (nextNum % 3 - 1) * 4)),
        }
      );
      return {
        ...prev,
        effects: [...prev.effects, newLayer],
        activeEffectId: newLayer.id,
      };
    });
  }, [selectedSprite.width, selectedSprite.height]);

  const handleDuplicateEffect = useCallback((id: string) => {
    setParams((prev) => {
      const src = prev.effects.find((e) => e.id === id);
      if (!src) return prev;
      const clone: WaveEffectLayer = {
        ...src,
        id: `fx-${Date.now()}`,
        name: `${src.name} (copy)`,
        start: { ...src.start },
        end: { ...src.end },
        phaseOffset: Number(((src.phaseOffset + 0.25) % 1).toFixed(2)),
      };
      return {
        ...prev,
        effects: [...prev.effects, clone],
        activeEffectId: clone.id,
      };
    });
  }, []);

  const handleDeleteEffect = useCallback((id: string) => {
    setParams((prev) => {
      if (prev.effects.length <= 1) return prev;
      const remaining = prev.effects.filter((e) => e.id !== id);
      const activeId =
        prev.activeEffectId === id ? remaining[0].id : prev.activeEffectId;
      return { ...prev, effects: remaining, activeEffectId: activeId };
    });
  }, []);

  const handleSwapEffectDirection = useCallback((id: string) => {
    setParams((prev) => ({
      ...prev,
      effects: prev.effects.map((fx) =>
        fx.id === id ? { ...fx, start: { ...fx.end }, end: { ...fx.start } } : fx
      ),
    }));
  }, []);

  const handleApplyEffectPreset = useCallback(
    (preset: 'single' | 'twoOut' | 'threeOut' | 'opposing') => {
      const layers = buildEffectPreset(preset, selectedSprite.width, selectedSprite.height);
      setParams((prev) => ({
        ...prev,
        effects: layers,
        activeEffectId: layers[0].id,
      }));
      setCurrentFrameIdx(0);
    },
    [selectedSprite.width, selectedSprite.height]
  );

  const handleSelectPreset = useCallback((sprite: SpriteData) => {
    setUploadError(null);
    setSelectedSprite(sprite);
    setCurrentFrameIdx(0);
    setParams((prev) => ({
      ...prev,
      anchorDirection: sprite.defaultDirection,
      anchorPos: sprite.defaultAnchor,
    }));
  }, []);

  const handleUploadFile = useCallback(
    async (file: File) => {
      setUploadError(null);
      try {
        const sprite = await loadImageFileToSprite(file);
        setSelectedSprite(sprite);
        setCurrentFrameIdx(0);
        const layers = buildEffectPreset('single', sprite.width, sprite.height);
        setParams((prev) => ({
          ...prev,
          effects: layers,
          activeEffectId: layers[0].id,
          anchorDirection: 'up',
          anchorPos: 0.9,
          zoom: sprite.width > 40 ? 8 : 12,
        }));
        showToast(`Loaded ${sprite.name} (${sprite.width}×${sprite.height})`);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Failed to load file');
      }
    },
    [showToast]
  );

  const handleReset = useCallback(() => {
    const layers = buildEffectPreset('single', selectedSprite.width, selectedSprite.height);
    setParams({
      ...DEFAULT_FLOW_PARAMS,
      effects: layers,
      activeEffectId: layers[0].id,
      anchorDirection: selectedSprite.defaultDirection,
      anchorPos: selectedSprite.defaultAnchor,
    });
    setCurrentFrameIdx(0);
    showToast('Parameters reset');
  }, [selectedSprite, showToast]);

  const downloadBlobFile = useCallback(
    (blob: Blob, filename: string) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Downloaded ${filename}`);
    },
    [showToast]
  );

  const downloadTextFile = useCallback(
    (content: string, filename: string) => {
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      downloadBlobFile(blob, filename);
    },
    [downloadBlobFile]
  );

  const handleQuickDownloadPlugin = () => {
    const blob = buildAsepriteExtensionBlob(params, selectedSprite);
    downloadBlobFile(blob, 'plantwave.aseprite-extension');
  };

  const handleStepFrame = (delta: number) => {
    setIsPlaying(false);
    setCurrentFrameIdx((prev) => {
      const len = timelineFrames.length;
      if (len === 0) return 0;
      return (prev + delta + len) % len;
    });
  };

  const handleTryPresetFromBreakdown = (
    spriteId: string,
    preset: 'single' | 'twoOut' | 'threeOut' | 'opposing'
  ) => {
    const sprite = SPRITE_PRESETS.find((p) => p.id === spriteId) ?? SPRITE_PRESETS[0];
    const layers = buildEffectPreset(preset, sprite.width, sprite.height);
    setSelectedSprite(sprite);
    setParams((prev) => ({
      ...prev,
      effects: layers,
      activeEffectId: layers[0].id,
      anchorDirection: sprite.defaultDirection,
      anchorPos: sprite.defaultAnchor,
      anchorEnabled: preset !== 'threeOut',
      showDisplacementMap: true,
      showArrows: true,
    }));
    setCurrentFrameIdx(0);
    setView('studio');
  };

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'studio', label: 'Studio' },
    { id: 'script', label: 'Script' },
    { id: 'export', label: 'Export' },
    { id: 'breakdown', label: 'Guide' },
  ];

  const activeFrame = timelineFrames[currentFrameIdx] ?? timelineFrames[0];
  const activeEffectCount = params.effects.filter((fx) => fx.enabled).length;

  return (
    <div className="min-h-screen flex flex-col bg-[#0e1013] text-[#f1f5f9]">
      <header className="sticky top-0 z-30 h-14 px-6 flex items-center justify-between gap-8 bg-[#0e1013]/95 backdrop-blur-sm border-b border-[#262b34]">
        <button
          type="button"
          onClick={() => setView('studio')}
          className="text-lg font-bold tracking-tight text-[#f1f5f9] whitespace-nowrap shrink-0 cursor-pointer"
        >
          PlantWave
        </button>

        <nav aria-label="Primary navigation" className="flex items-center gap-6 overflow-x-auto">
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-[#f1f5f9]' : 'text-[#94a3b8] hover:text-[#f1f5f9]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-[#38b27c]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href="https://github.com/Pariruram/Plant-Wave"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub repository"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#94a3b8] hover:text-[#f1f5f9] bg-[#16191e] border border-[#262b34] hover:border-[#3a4250] transition-colors whitespace-nowrap shrink-0"
          >
            <Github className="w-3.5 h-3.5" />
            GitHub
          </a>
          <button
            type="button"
            onClick={handleQuickDownloadPlugin}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#38b27c] text-[#09120d] hover:bg-[#46c48c] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Aseprite Plugin
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col">
        {view === 'studio' && (
          <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 flex flex-col lg:flex-row gap-5">
            <div className="flex-1 min-w-0 flex flex-col gap-4">
              <CanvasStage
                sprite={selectedSprite}
                frame={activeFrame}
                params={params}
                onChangeParams={handleChangeParams}
                onUpdateEffect={handleUpdateEffect}
                onSelectEffect={handleSelectEffect}
              />
              <TimelineBar
                frames={timelineFrames}
                sprite={selectedSprite}
                currentIndex={currentFrameIdx}
                isPlaying={isPlaying}
                fps={params.fps}
                activeEffectCount={activeEffectCount}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onSelectFrame={(idx) => {
                  setIsPlaying(false);
                  setCurrentFrameIdx(idx);
                }}
                onStep={handleStepFrame}
              />
            </div>

            <ControlsPanel
              presets={SPRITE_PRESETS}
              selectedSprite={selectedSprite}
              params={params}
              uploadError={uploadError}
              onSelectPreset={handleSelectPreset}
              onUploadFile={handleUploadFile}
              onChangeParams={handleChangeParams}
              onSelectEffect={handleSelectEffect}
              onUpdateEffect={handleUpdateEffect}
              onAddEffect={handleAddEffect}
              onDuplicateEffect={handleDuplicateEffect}
              onDeleteEffect={handleDeleteEffect}
              onSwapEffectDirection={handleSwapEffectDirection}
              onApplyEffectPreset={handleApplyEffectPreset}
              onReset={handleReset}
            />
          </div>
        )}

        {view === 'script' && (
          <ScriptView
            params={params}
            sprite={selectedSprite}
            onDownload={downloadTextFile}
            onDownloadBlob={downloadBlobFile}
            onCopySuccess={showToast}
          />
        )}

        {view === 'export' && (
          <ExportView
            sprite={selectedSprite}
            frames={timelineFrames}
            params={params}
            onNotify={showToast}
          />
        )}

        {view === 'breakdown' && (
          <BreakdownView tick={currentFrameIdx} onTryPreset={handleTryPresetFromBreakdown} />
        )}
      </main>

      <footer className="px-6 py-3 border-t border-[#1e232b] text-xs text-[#64748b] flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span>
          <a
            href="https://github.com/Pariruram/Plant-Wave"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#94a3b8] underline underline-offset-2 hover:text-[#38b27c] transition-colors"
          >
            PlantWave on GitHub
          </a>{' '}
          · Thanks to{' '}
          <a
            href="https://www.youtube.com/shorts/o4MWD0Hc80M"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#94a3b8] underline underline-offset-2 hover:text-[#38b27c] transition-colors"
          >
            BalaMakesGames
          </a>{' '}
          for the original idea
        </span>
        <span>Green: shift up · Red: shift down · Arrow S → E sets direction</span>
      </footer>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-[#1c222a] border border-[#38b27c]/60 text-xs font-medium text-[#f1f5f9] shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
