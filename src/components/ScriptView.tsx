import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Package } from 'lucide-react';
import type { FlowParams, ScriptLang, SpriteData } from '../types';
import {
  buildAsepriteExtensionBlob,
  generateAsepritePluginLua,
  generateExtensionManifest,
} from '../utils/asepriteExtension';
import {
  generateAsepriteLua,
  generateGodotShader,
  generatePythonScript,
  getScriptFilename,
} from '../utils/scriptGenerators';

interface ScriptViewProps {
  params: FlowParams;
  sprite: SpriteData;
  onDownload: (content: string, filename: string) => void;
  onDownloadBlob: (blob: Blob, filename: string) => void;
  onCopySuccess: (msg: string) => void;
}

type ExtensionFile = 'plantwave.lua' | 'package.json';

const LUA_KEYWORDS = new Set([
  'local', 'function', 'end', 'if', 'then', 'else', 'elseif', 'for', 'do', 'while',
  'return', 'and', 'or', 'not', 'in', 'true', 'false', 'nil', 'ipairs', 'pairs',
]);

const PY_KEYWORDS = new Set([
  'import', 'from', 'def', 'return', 'if', 'else', 'elif', 'for', 'in', 'and', 'or',
  'not', 'True', 'False', 'None', 'continue', 'range', 'len', 'round', 'max', 'min',
]);

const GLSL_KEYWORDS = new Set([
  'shader_type', 'uniform', 'int', 'float', 'bool', 'vec2', 'vec3', 'vec4', 'void',
  'if', 'else', 'return', 'true', 'false', 'hint_range', 'clamp', 'pow', 'sin', 'cos',
  'round', 'max', 'floor', 'fract', 'mod', 'dot', 'length', 'mix', 'texture',
]);

const JSON_KEYWORDS = new Set(['true', 'false', 'null']);

function highlightLine(
  line: string,
  lang: ScriptLang,
  extFile: ExtensionFile
): React.ReactNode {
  const isJson = lang === 'extension' && extFile === 'package.json';
  const commentPrefix = isJson
    ? null
    : lang === 'lua' || lang === 'extension'
    ? '--'
    : lang === 'python'
    ? '#'
    : '//';
  const trimmed = line.trimStart();

  if (commentPrefix && trimmed.startsWith(commentPrefix)) {
    return <span className="text-[#64748b] italic">{line}</span>;
  }

  const kwSet = isJson
    ? JSON_KEYWORDS
    : lang === 'lua' || lang === 'extension'
    ? LUA_KEYWORDS
    : lang === 'python'
    ? PY_KEYWORDS
    : GLSL_KEYWORDS;
  const parts: React.ReactNode[] = [];
  const tokenRe = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRe.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const tok = match[0];
    if (tok.startsWith('"') || tok.startsWith("'")) {
      const rest = line.slice(match.index + tok.length).trimStart();
      const isKey = isJson && rest.startsWith(':');
      parts.push(
        <span key={key++} className={isKey ? 'text-[#7dd3fc]' : 'text-[#86efac]'}>
          {tok}
        </span>
      );
    } else if (/^\d/.test(tok)) {
      parts.push(
        <span key={key++} className="text-[#fcd34d]">
          {tok}
        </span>
      );
    } else if (kwSet.has(tok)) {
      parts.push(
        <span key={key++} className="text-[#7dd3fc] font-medium">
          {tok}
        </span>
      );
    } else {
      parts.push(tok);
    }
    lastIndex = match.index + tok.length;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts;
}

const INSTALL_STEPS: Record<ScriptLang, { title: string; steps: string[]; note?: string }> = {
  extension: {
    title: 'How to install the Aseprite plugin',
    steps: [
      'Download plantwave.aseprite-extension using the green button above.',
      'Double-click the file, or open Aseprite → Edit → Preferences → Extensions → Add Extension.',
      'Open any sprite, select a layer with artwork, and launch Edit → FX → PlantWave Studio...',
      'Drag white S, colored E, or the green anchor line directly inside Aseprite’s live preview canvas.',
      'Click Bake to generate non-destructive WaveFlow (and optional WaveMap) layers with single-step Undo.',
    ],
    note: 'Interactive canvas and tabs require Aseprite v1.3+. Aseprite’s Lua API only supports floating non-modal windows (not native panel docking), so the plugin uses an aspect-fitted preview and compact Wave/More/Out tabs.',
  },
  lua: {
    title: 'How to run the quick script',
    steps: [
      'Open Aseprite and go to File → Scripts → Open Scripts Folder.',
      'Save the downloaded .lua file into that folder.',
      'Return to Aseprite and select File → Scripts → Rescan Scripts Folder.',
      'Select your sprite layer and run the script to bake the configured waves immediately.',
    ],
  },
  python: {
    title: 'How to run batch processing',
    steps: [
      'Install dependency: pip install pillow',
      'Save plant_wave.py into your working directory.',
      'For a single sprite: python plant_wave.py flower.png ./out',
      'For a folder of PNGs: python plant_wave.py ./sprites ./out',
    ],
  },
  gdshader: {
    title: 'How to use in Godot 4',
    steps: [
      'Save plant_wave.gdshader inside your Godot project.',
      'Select a Sprite2D or AnimatedSprite2D and create a new ShaderMaterial.',
      'Assign the shader — all effect layer uniforms appear directly in the Inspector.',
      'Runs on GPU in real time with zero extra sprite sheet memory.',
    ],
  },
};

export function ScriptView({
  params,
  sprite,
  onDownload,
  onDownloadBlob,
  onCopySuccess,
}: ScriptViewProps) {
  const [lang, setLang] = useState<ScriptLang>('extension');
  const [extFile, setExtFile] = useState<ExtensionFile>('plantwave.lua');
  const [copied, setCopied] = useState(false);

  const manifestJson = useMemo(() => generateExtensionManifest(), []);
  const extLua = useMemo(() => generateAsepritePluginLua(params, sprite, false), [params, sprite]);

  const code = useMemo(() => {
    if (lang === 'extension') {
      return extFile === 'package.json' ? manifestJson : extLua;
    }
    if (lang === 'lua') return generateAsepriteLua(params, sprite);
    if (lang === 'python') return generatePythonScript(params, sprite);
    return generateGodotShader(params, sprite);
  }, [lang, extFile, manifestJson, extLua, params, sprite]);

  const filename =
    lang === 'extension' ? extFile : getScriptFilename(lang, sprite.id);
  const lines = useMemo(() => code.split('\n'), [code]);
  const info = INSTALL_STEPS[lang];
  const enabledCount = params.effects.filter((e) => e.enabled).length;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      onCopySuccess(`Copied ${filename}`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onCopySuccess('Could not copy automatically — select the text manually');
    }
  };

  const handleDownloadExtension = () => {
    const blob = buildAsepriteExtensionBlob(params, sprite);
    onDownloadBlob(blob, 'plantwave.aseprite-extension');
  };

  const handleDownloadStandaloneLua = () => {
    const standaloneLua = generateAsepritePluginLua(params, sprite, true);
    onDownload(standaloneLua, 'plantwave_studio.lua');
  };

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-8 flex flex-col gap-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-[#f1f5f9]">
            Aseprite Plugin &amp; Scripts
          </h1>
          <p className="text-sm text-[#94a3b8] max-w-2xl">
            Install the full non-modal studio directly inside Aseprite, seeded with your current setup:{' '}
            <span className="font-mono tabular-nums text-[#f1f5f9]">{enabledCount}</span> of{' '}
            <span className="font-mono tabular-nums text-[#f1f5f9]">{params.effects.length}</span>{' '}
            active layers, <span className="font-mono tabular-nums text-[#f1f5f9]">{params.frames}</span>{' '}
            frames, <span className="font-mono tabular-nums text-[#f1f5f9]">{params.fps} FPS</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#16191e] border border-[#262b34] text-[#f1f5f9] hover:border-[#3d4554] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#38b27c]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>

          {lang === 'extension' ? (
            <>
              <button
                type="button"
                onClick={handleDownloadStandaloneLua}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#16191e] border border-[#262b34] text-[#f1f5f9] hover:border-[#3d4554] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Standalone .lua
              </button>
              <button
                type="button"
                onClick={handleDownloadExtension}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#38b27c] text-[#09120d] hover:bg-[#46c48c] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Package className="w-3.5 h-3.5" />
                Download .aseprite-extension
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onDownload(code, filename)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#38b27c] text-[#09120d] hover:bg-[#46c48c] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download {filename}
            </button>
          )}
        </div>
      </div>

      {/* Format segmented tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-[#16191e] rounded-lg border border-[#262b34] overflow-x-auto max-w-full">
          {(
            [
              { id: 'extension', label: 'Plugin (.aseprite-extension)' },
              { id: 'lua', label: 'Quick Script (.lua)' },
              { id: 'python', label: 'Python Batch (.py)' },
              { id: 'gdshader', label: 'Godot 4 (.gdshader)' },
            ] as Array<{ id: ScriptLang; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setLang(tab.id)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lang === tab.id
                  ? 'bg-[#262c36] text-[#f1f5f9]'
                  : 'text-[#64748b] hover:text-[#cbd5e1]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs text-[#64748b] font-mono tabular-nums">
          <span>{lang === 'extension' ? `plantwave.aseprite-extension / ${extFile}` : filename}</span>
          <span aria-hidden="true">·</span>
          <span>{lines.length} lines</span>
        </div>
      </div>

      {/* Code panel + compact install sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start">
        <div className="bg-[#12151a] border border-[#262b34] rounded-xl overflow-hidden">
          {lang === 'extension' && (
            <div className="flex items-center gap-1 px-3 py-2 bg-[#16191e] border-b border-[#262b34]">
              {(['plantwave.lua', 'package.json'] as ExtensionFile[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setExtFile(f)}
                  className={`px-3 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer ${
                    extFile === f
                      ? 'bg-[#262c36] text-[#f1f5f9]'
                      : 'text-[#64748b] hover:text-[#cbd5e1]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          )}
          <div className="overflow-auto max-h-[620px] p-4 font-mono text-[12.5px] leading-relaxed">
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line, i) => (
                  <tr key={i} className="hover:bg-[#191d24]">
                    <td className="pr-4 select-none text-right text-[#475569] tabular-nums w-10 align-top">
                      {i + 1}
                    </td>
                    <td className="whitespace-pre text-[#e2e8f0]">
                      {highlightLine(line, lang, extFile)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="bg-[#16191e] border border-[#262b34] rounded-xl p-5 flex flex-col gap-4">
            <h2 className="text-sm font-semibold text-[#f1f5f9]">{info.title}</h2>
            <ol className="flex flex-col gap-3">
              {info.steps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-3 text-xs leading-relaxed text-[#94a3b8]">
                  <span className="font-mono tabular-nums text-[#6ee7b7] shrink-0">
                    0{idx + 1}.
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            {info.note && (
              <p className="pt-3 border-t border-[#262b34] text-xs leading-relaxed text-[#64748b]">
                {info.note}
              </p>
            )}
          </div>

          {lang === 'extension' && (
            <div className="bg-[#16191e] border border-[#262b34] rounded-xl p-5 flex flex-col gap-3">
              <h3 className="text-sm font-semibold text-[#f1f5f9]">Included in the plugin</h3>
              <ul className="flex flex-col gap-2 text-xs leading-relaxed text-[#94a3b8]">
                <li>Live animated canvas preview with draggable S / E handles and anchor line</li>
                <li>Multi-layer stack (Add, Duplicate, Swap S↔E, Delete, 1/2/3 Out &amp; Inward presets)</li>
                <li>From Selection button to place arrows straight from Aseprite’s marquee</li>
                <li>Match N px button for strict 1px/frame integer stepping</li>
                <li>Green (UP) / Red (DOWN) map overlay &amp; optional WaveMap layer baking</li>
                <li>Works on RGB, Grayscale, and Indexed sprites (WaveMap layer requires RGB)</li>
                <li>Per-sprite config saving + single-step Undo + Remove Output button</li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
