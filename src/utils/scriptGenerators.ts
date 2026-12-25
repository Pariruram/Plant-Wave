import type { FlowParams, SpriteData } from '../types';

export function generateAsepriteLua(params: FlowParams, sprite: SpriteData): string {
  const layersLua = params.effects
    .map((fx) => {
      return `  {
    name = "${fx.name.replace(/"/g, '\\"')}",
    enabled = ${fx.enabled ? 'true' : 'false'},
    sx = ${Math.round(fx.start.x)}, sy = ${Math.round(fx.start.y)},
    ex = ${Math.round(fx.end.x)}, ey = ${Math.round(fx.end.y)},
    bandWidth = ${fx.bandWidth},
    shiftPx = ${fx.shiftPx},
    enableDownWave = ${fx.enableDownWave ? 'true' : 'false'},
    secondWaveOffset = ${Number(fx.secondWaveOffset.toFixed(2))},
    phaseOffset = ${Number(fx.phaseOffset.toFixed(2))},
    cycles = ${fx.cycles},
    corridorWidth = ${fx.corridorWidth},
    respectAnchor = ${fx.respectAnchor ? 'true' : 'false'},
  }`;
    })
    .join(',\n');

  const anchorDir = params.anchorDirection;
  const anchorPos = Number(params.anchorPos.toFixed(3));

  return `-- =============================================================================
-- PlantWave Multi-Layer Wave Generator for Aseprite (v2.0)
-- Effect: a band of N pixels (default 3px) shifts UP along Start (sx, sy) ->
-- End (ex, ey). A second wave trails by secondWaveOffset and shifts N pixels
-- DOWN. Supports stacking any number of independent effect layers.
--
-- Install: File -> Scripts -> Open Scripts Folder -> copy .lua -> Rescan
-- =============================================================================

local sprite = app.activeSprite
if not sprite then
  app.alert("Please open a sprite in Aseprite before running PlantWave.")
  return
end

local srcLayer = app.activeLayer
if not srcLayer or srcLayer.isGroup or not srcLayer:cel(app.activeFrame) then
  app.alert("Select a layer with a non-empty cel.")
  return
end

-- Effect layers generated for "${sprite.name}" (${sprite.width}x${sprite.height})
local EFFECT_LAYERS = {
${layersLua}
}

local dlg = Dialog("PlantWave — Wave Effects (3px)")
dlg:slider{ id="frames", label="Frames per loop:", min=2, max=48, value=${params.frames} }
dlg:slider{ id="fps", label="FPS:", min=1, max=24, value=${params.fps} }
dlg:check{ id="anchorEnabled", label="Lock anchor line:", selected=${params.anchorEnabled ? 'true' : 'false'} }
dlg:combobox{ id="anchorDir", label="Anchor side:", option="${anchorDir}", options={"up", "down", "left"} }
dlg:number{ id="anchorPos", label="Anchor position (0..1):", text="${anchorPos}", decimals=3 }
dlg:slider{ id="rootRows", label="Locked base (px):", min=0, max=8, value=${params.preserveRootRows} }
dlg:check{ id="addMap", label="Add WaveMap layer (green/red):", selected=${params.showDisplacementMap ? 'true' : 'false'} }
dlg:separator{}
dlg:button{ id="ok", text="Generate (" .. #EFFECT_LAYERS .. " layers)" }
dlg:button{ id="cancel", text="Cancel" }
dlg:show()

local cfg = dlg.data
if not cfg.ok then return end

local function round(n)
  if n >= 0 then return math.floor(n + 0.5) end
  return math.ceil(n - 0.5)
end

local function isAnchorLocked(x, y, w, h)
  if not cfg.anchorEnabled then return false end
  if cfg.anchorDir == "left" then
    local ax = round(cfg.anchorPos * (w - 1))
    return x <= ax + cfg.rootRows
  end
  local ay = round(cfg.anchorPos * (h - 1))
  if cfg.anchorDir == "up" then
    return y >= ay - cfg.rootRows
  end
  return y <= ay + cfg.rootRows
end

local function evalLayer(fx, x, y, frameIdx, totalFrames)
  if not fx.enabled then return 0, 0, 0 end
  local vx = fx.ex - fx.sx
  local vy = fx.ey - fx.sy
  local len = math.sqrt(vx * vx + vy * vy)
  if len < 0.5 then return 0, 0, 0 end

  local ux, uy = vx / len, vy / len
  -- Unit normal: for left->right (1,0), UP is (0,-1)
  local nx, ny = uy, -ux

  local rx, ry = x - fx.sx, y - fx.sy
  local segLen = math.floor(len + 1e-6) + 1
  local s = rx * ux + ry * uy
  local si = math.floor(s + 1e-6)
  if si < 0 or si >= segLen then return 0, 0, 0 end

  if fx.corridorWidth > 0 then
    local perp = math.abs(rx * nx + ry * ny)
    if perp > fx.corridorWidth * 0.5 + 1e-6 then return 0, 0, 0 end
  end

  local safeTotal = math.max(1, totalFrames)
  local startPhase = round(fx.phaseOffset * segLen)
  local rawPos = math.floor((frameIdx * fx.cycles * segLen) / safeTotal) + startPhase
  local pos1 = ((rawPos % segLen) + segLen) % segLen
  local rel1 = ((si - pos1) % segLen + segLen) % segLen
  local inUp = (rel1 < fx.bandWidth)

  local inDown = false
  if fx.enableDownWave then
    local downShift = round(fx.secondWaveOffset * segLen)
    local pos2 = (pos1 + downShift) % segLen
    local rel2 = ((si - pos2) % segLen + segLen) % segLen
    inDown = (rel2 < fx.bandWidth)
  end

  local dir = 0
  if inUp and not inDown then dir = 1
  elseif inDown and not inUp then dir = -1 end
  if dir == 0 then return 0, 0, 0 end

  return round(nx * fx.shiftPx * dir), round(ny * fx.shiftPx * dir), dir
end

local srcCel = srcLayer:cel(app.activeFrame)
local sw, sh = sprite.width, sprite.height

-- Flatten source cel into full sprite canvas (preserves cel.position offset)
local baseImg = Image(sprite.spec)
baseImg:clear(0)
baseImg:drawImage(srcCel.image, srcCel.position)

local durationSec = 1.0 / math.max(1, cfg.fps)
local greenMap = app.pixelColor.rgba(34, 197, 94, 120)
local redMap   = app.pixelColor.rgba(239, 68, 68, 120)

app.transaction(function()
  srcLayer.isVisible = false

  local outLayer = sprite:newLayer()
  outLayer.name = "WaveFlow"

  local mapLayer = nil
  if cfg.addMap then
    mapLayer = sprite:newLayer()
    mapLayer.name = "WaveMap"
    mapLayer.opacity = 160
  end

  while #sprite.frames < cfg.frames do
    sprite:newEmptyFrame()
  end

  for fi = 0, cfg.frames - 1 do
    local frameObj = sprite.frames[fi + 1]
    frameObj.duration = durationSec

    local outImg = Image(sprite.spec)
    outImg:clear(0)

    local mapImg = nil
    if mapLayer then
      mapImg = Image(sprite.spec)
      mapImg:clear(0)
    end

    for y = 0, sh - 1 do
      for x = 0, sw - 1 do
        local locked = isAnchorLocked(x, y, sw, sh)
        local dx, dy, netDir = 0, 0, 0

        for _, fx in ipairs(EFFECT_LAYERS) do
          if fx.enabled and not (locked and fx.respectAnchor) then
            local lx, ly, ldir = evalLayer(fx, x, y, fi, cfg.frames)
            if ldir ~= 0 then
              dx = dx + lx
              dy = dy + ly
              netDir = netDir + ldir
            end
          end
        end

        if mapImg and netDir ~= 0 then
          mapImg:drawPixel(x, y, (netDir > 0) and greenMap or redMap)
        end

        local sx, sy = x - dx, y - dy
        if sx >= 0 and sx < sw and sy >= 0 and sy < sh then
          local col = baseImg:getPixel(sx, sy)
          if app.pixelColor.rgbaA(col) > 0 then
            outImg:drawPixel(x, y, col)
          end
        end
      end
    end

    sprite:newCel(outLayer, frameObj, outImg, Point(0, 0))
    if mapLayer and mapImg then
      sprite:newCel(mapLayer, frameObj, mapImg, Point(0, 0))
    end
  end

  local tag = sprite:newTag(1, cfg.frames)
  tag.name = "WaveFlow"
  tag.aniDir = AniDir.FORWARD
end)

app.activeFrame = sprite.frames[1]
app.refresh()
app.alert("Done! Generated " .. cfg.frames .. " frames (" .. #EFFECT_LAYERS .. " effect layers).")
`;
}

export function generatePythonScript(params: FlowParams, sprite: SpriteData): string {
  const layersPy = params.effects
    .map(
      (fx) => `    {
        "name": "${fx.name.replace(/"/g, '\\"')}",
        "enabled": ${fx.enabled ? 'True' : 'False'},
        "start": (${Math.round(fx.start.x)}, ${Math.round(fx.start.y)}),
        "end": (${Math.round(fx.end.x)}, ${Math.round(fx.end.y)}),
        "band_width": ${fx.bandWidth},
        "shift_px": ${fx.shiftPx},
        "enable_down_wave": ${fx.enableDownWave ? 'True' : 'False'},
        "second_wave_offset": ${Number(fx.secondWaveOffset.toFixed(2))},
        "phase_offset": ${Number(fx.phaseOffset.toFixed(2))},
        "cycles": ${fx.cycles},
        "corridor_width": ${fx.corridorWidth},
        "respect_anchor": ${fx.respectAnchor ? 'True' : 'False'},
    }`
    )
    .join(',\n');

  return `#!/usr/bin/env python3
"""
PlantWave Multi-Layer Wave Generator (Python + Pillow)
Preset: ${sprite.name} (${sprite.width}x${sprite.height})

A band of band_width pixels (default 3 px) shifts UP along Start -> End.
A second wave trails by second_wave_offset and shifts band_width px DOWN.
Multiple effect layers are composited together automatically.

Install: pip install pillow
Usage:   python plant_wave.py input.png ./out
         python plant_wave.py ./sprites_folder ./out
"""

import math
import sys
from pathlib import Path
from PIL import Image

FRAMES = ${params.frames}
FPS = ${params.fps}
ANCHOR = {
    "enabled": ${params.anchorEnabled ? 'True' : 'False'},
    "direction": "${params.anchorDirection}",  # "up" | "down" | "left"
    "pos": ${Number(params.anchorPos.toFixed(3))},
    "root_rows": ${params.preserveRootRows},
}
EXPORT_GIF = True
GIF_SCALE = 4

EFFECT_LAYERS = [
${layersPy}
]


def is_anchor_locked(x: int, y: int, w: int, h: int) -> bool:
    if not ANCHOR["enabled"]:
        return False
    d = ANCHOR["direction"]
    if d == "left":
        return x <= round(ANCHOR["pos"] * (w - 1)) + ANCHOR["root_rows"]
    ay = round(ANCHOR["pos"] * (h - 1))
    if d == "up":
        return y >= ay - ANCHOR["root_rows"]
    return y <= ay + ANCHOR["root_rows"]


def eval_layer(fx: dict, x: int, y: int, frame_idx: int):
    if not fx["enabled"]:
        return 0, 0, 0
    sx, sy = fx["start"]
    ex, ey = fx["end"]
    vx, vy = ex - sx, ey - sy
    length = math.hypot(vx, vy)
    if length < 0.5:
        return 0, 0, 0

    ux, uy = vx / length, vy / length
    nx, ny = uy, -ux  # UP normal for left->right arrow
    rx, ry = x - sx, y - sy
    seg_len = int(math.floor(length + 1e-6)) + 1
    s = rx * ux + ry * uy
    si = int(math.floor(s + 1e-6))
    if si < 0 or si >= seg_len:
        return 0, 0, 0

    if fx["corridor_width"] > 0 and abs(rx * nx + ry * ny) > fx["corridor_width"] * 0.5 + 1e-6:
        return 0, 0, 0

    safe_total = max(1, FRAMES)
    start_phase = round(fx["phase_offset"] * seg_len)
    pos1 = (math.floor((frame_idx * fx["cycles"] * seg_len) / safe_total) + start_phase) % seg_len
    rel1 = (si - pos1) % seg_len
    in_up = rel1 < fx["band_width"]

    in_down = False
    if fx["enable_down_wave"]:
        down_shift = round(fx["second_wave_offset"] * seg_len)
        pos2 = (pos1 + down_shift) % seg_len
        rel2 = (si - pos2) % seg_len
        in_down = rel2 < fx["band_width"]

    direction = 1 if (in_up and not in_down) else (-1 if (in_down and not in_up) else 0)
    if direction == 0:
        return 0, 0, 0
    return round(nx * fx["shift_px"] * direction), round(ny * fx["shift_px"] * direction), direction


def process_sprite(src_path: Path, out_dir: Path):
    img = Image.open(src_path).convert("RGBA")
    w, h = img.size
    src_px = img.load()
    frames = []

    for fi in range(FRAMES):
        frame = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        dst_px = frame.load()
        for y in range(h):
            for x in range(w):
                locked = is_anchor_locked(x, y, w, h)
                dx, dy = 0, 0
                for fx in EFFECT_LAYERS:
                    if fx["enabled"] and not (locked and fx["respect_anchor"]):
                        lx, ly, ldir = eval_layer(fx, x, y, fi)
                        if ldir != 0:
                            dx += lx
                            dy += ly
                sx, sy = x - dx, y - dy
                if 0 <= sx < w and 0 <= sy < h:
                    px = src_px[sx, sy]
                    if px[3] > 0:
                        dst_px[x, y] = px
        frames.append(frame)

    out_dir.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGBA", (w * len(frames), h), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sheet.paste(f, (i * w, 0))

    sheet_path = out_dir / f"{src_path.stem}_sheet.png"
    sheet.save(sheet_path)
    print(f"[OK] Sprite sheet: {sheet_path} ({len(frames)} frames)")

    if EXPORT_GIF:
        gif_frames = [f.resize((w * GIF_SCALE, h * GIF_SCALE), Image.Resampling.NEAREST) for f in frames]
        gif_path = out_dir / f"{src_path.stem}.gif"
        gif_frames[0].save(
            gif_path,
            save_all=True,
            append_images=gif_frames[1:],
            duration=round(1000 / max(1, FPS)),
            loop=0,
            disposal=2,
        )
        print(f"[OK] GIF: {gif_path}")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python plant_wave.py <file_or_folder> <output_dir>")
        sys.exit(1)
    target, out = Path(sys.argv[1]), Path(sys.argv[2])
    if target.is_dir():
        for png in sorted(target.glob("*.png")):
            process_sprite(png, out)
    else:
        process_sprite(target, out)
`;
}

export function generateGodotShader(params: FlowParams, sprite: SpriteData): string {
  const active = params.effects.filter((e) => e.enabled).slice(0, 4);
  const count = active.length;
  const speed = Number((params.fps / Math.max(1, params.frames)).toFixed(3));
  const w = sprite.width;
  const h = sprite.height;

  const uniforms = active
    .map((fx, i) => {
      const idx = i + 1;
      return `// Effect ${idx}: ${fx.name}
uniform vec2 fx${idx}_start = vec2(${Math.round(fx.start.x)}.0, ${Math.round(fx.start.y)}.0);
uniform vec2 fx${idx}_end = vec2(${Math.round(fx.end.x)}.0, ${Math.round(fx.end.y)}.0);
uniform float fx${idx}_band = ${fx.bandWidth}.0;
uniform float fx${idx}_shift = ${fx.shiftPx}.0;
uniform bool fx${idx}_down_wave = ${fx.enableDownWave ? 'true' : 'false'};
uniform float fx${idx}_down_offset = ${Number(fx.secondWaveOffset.toFixed(2))};
uniform float fx${idx}_phase = ${Number(fx.phaseOffset.toFixed(2))};
uniform float fx${idx}_cycles = ${fx.cycles}.0;
uniform float fx${idx}_corridor = ${fx.corridorWidth}.0;
uniform bool fx${idx}_anchor = ${fx.respectAnchor ? 'true' : 'false'};`;
    })
    .join('\n\n');

  const calls = active
    .map((_, i) => {
      const idx = i + 1;
      return `\t{\n\t\tif (!(locked && fx${idx}_anchor)) {\n\t\t\tvec3 r = eval_wave(px, fx${idx}_start, fx${idx}_end, fx${idx}_band, fx${idx}_shift, fx${idx}_down_wave, fx${idx}_down_offset, fx${idx}_phase, fx${idx}_cycles, fx${idx}_corridor);\n\t\t\tdelta += r.xy;\n\t\t\tnet_dir += r.z;\n\t\t}\n\t}`;
    })
    .join('\n');

  const dirCode = params.anchorDirection === 'up' ? 0 : params.anchorDirection === 'down' ? 1 : 2;

  return `shader_type canvas_item;
// PlantWave Multi-Layer 3px Wave Shader (Godot 4.x)
// Active effect layers: ${count} (max 4 per pass).

uniform vec2 sprite_size = vec2(${w}.0, ${h}.0);
uniform float speed = ${speed};
uniform bool anchor_enabled = ${params.anchorEnabled ? 'true' : 'false'};
uniform int anchor_dir : hint_range(0, 2) = ${dirCode}; // 0=up, 1=down, 2=left
uniform float anchor_pos : hint_range(0.0, 1.0) = ${Number(params.anchorPos.toFixed(3))};
uniform float root_rows = ${params.preserveRootRows}.0;
uniform bool show_map = false;

${uniforms}

bool is_locked(vec2 px) {
\tif (!anchor_enabled) return false;
\tif (anchor_dir == 2) return px.x <= round(anchor_pos * (sprite_size.x - 1.0)) + root_rows;
\tfloat ay = round(anchor_pos * (sprite_size.y - 1.0));
\tif (anchor_dir == 0) return px.y >= ay - root_rows;
\treturn px.y <= ay + root_rows;
}

vec3 eval_wave(vec2 px, vec2 start_p, vec2 end_p, float band, float shift_px, bool down_on, float down_off, float phase_off, float cycles, float corridor) {
\tvec2 v = end_p - start_p;
\tfloat len = length(v);
\tif (len < 0.5) return vec3(0.0);
\tvec2 u = v / len;
\tvec2 n = vec2(u.y, -u.x);
\tvec2 r = px - start_p;
\tfloat seg_len = floor(len + 0.0001) + 1.0;
\tfloat s = dot(r, u);
\tfloat si = floor(s + 0.0001);
\tif (si < 0.0 || si >= seg_len) return vec3(0.0);
\tif (corridor > 0.0 && abs(dot(r, n)) > corridor * 0.5 + 0.0001) return vec3(0.0);

\tfloat pos1 = mod(floor(fract(TIME * speed * cycles) * seg_len) + round(phase_off * seg_len), seg_len);
\tfloat rel1 = mod(si - pos1 + seg_len, seg_len);
\tbool in_up = rel1 < band;

\tbool in_down = false;
\tif (down_on) {
\t\tfloat down_shift = round(down_off * seg_len);
\t\tfloat pos2 = mod(pos1 + down_shift, seg_len);
\t\tfloat rel2 = mod(si - pos2 + seg_len, seg_len);
\t\tin_down = rel2 < band;
\t}

\tfloat d = 0.0;
\tif (in_up && !in_down) d = 1.0;
\telse if (in_down && !in_up) d = -1.0;
\tif (d == 0.0) return vec3(0.0);
\treturn vec3(round(n * shift_px * d), d);
}

void fragment() {
\tvec2 px = floor(UV * sprite_size);
\tbool locked = is_locked(px);
\tvec2 delta = vec2(0.0);
\tfloat net_dir = 0.0;

${calls}

\tvec2 src_uv = (px - delta + vec2(0.5)) / sprite_size;
\tvec4 col = (src_uv.x >= 0.0 && src_uv.x <= 1.0 && src_uv.y >= 0.0 && src_uv.y <= 1.0)
\t\t? texture(TEXTURE, src_uv)
\t\t: vec4(0.0);

\tif (show_map && net_dir != 0.0) {
\t\tvec3 map_col = (net_dir > 0.0) ? vec3(0.13, 0.77, 0.37) : vec3(0.94, 0.27, 0.27);
\t\tcol = mix(vec4(map_col, 0.45), col, col.a * 0.75);
\t}

\tCOLOR = col;
}
`;
}

export function getScriptFilename(lang: 'lua' | 'python' | 'gdshader', presetId: string): string {
  if (lang === 'lua') return `plantwave_${presetId}.lua`;
  if (lang === 'python') return `plant_wave.py`;
  return `plant_wave.gdshader`;
}
