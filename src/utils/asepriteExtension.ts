import type { FlowParams, SpriteData } from '../types';
import { buildZipBlob } from './zipBuilder';

export function generateExtensionManifest(): string {
  return JSON.stringify(
    {
      name: 'plantwave',
      displayName: 'PlantWave Studio',
      description:
        'Interactive multi-layer 3px traveling wave plugin with draggable Start/End arrows, green/red displacement map, anchor locking, and live playback. Idea inspired by BalaMakesGames.',
      version: '2.2.3',
      author: {
        name: 'PlantWave',
      },
      categories: ['Scripts'],
      contributes: {
        scripts: [
          {
            path: './plantwave.lua',
          },
        ],
      },
    },
    null,
    2
  );
}

export function generateAsepritePluginLua(
  params: FlowParams,
  sprite: SpriteData,
  standalone = false
): string {
  const layersLua = params.effects
    .map((fx) => {
      return `  {
    name = "${fx.name.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}",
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
-- PlantWave Studio — Full Aseprite Extension (v2.2.3)
--
-- Features:
--   * Native menu command: Edit -> FX -> PlantWave Studio...
--   * Non-modal interactive studio window with live animated canvas preview
--   * Draggable Start (S) and End (E) vector arrows + draggable anchor line
--   * Green (UP) and Red (DOWN) wave displacement map overlay
--   * Multi-layer effect stack (Add, Duplicate, Delete, Swap S<->E, Hide/Show)
--   * Quick templates: 1 Wave, 2 Out, 3 Out, Inward
--   * Grab Start/End straight from your active Aseprite marquee selection
--   * Exact integer wave stepping (zero skipped pixels, locked 2nd wave gap)
--   * Non-destructive WaveFlow + WaveMap layer baking with single-step Undo
--   * Per-sprite persistence + Plugin preferences memory
--
-- Original idea credit: BalaMakesGames (https://www.youtube.com/shorts/o4MWD0Hc80M)
-- ${standalone ? 'Standalone script for File -> Scripts -> plantwave.lua' : 'Installed Aseprite extension (.aseprite-extension) — registers Edit -> FX -> PlantWave Studio...'}
-- Seeded defaults from web studio preset: "${sprite.name}" (${sprite.width}x${sprite.height})
-- =============================================================================

local DEFAULT_CONFIG = {
  frames = ${Math.max(2, Math.min(48, params.frames))},
  fps = ${Math.max(1, Math.min(24, params.fps))},
  anchorEnabled = ${params.anchorEnabled ? 'true' : 'false'},
  anchorDir = "${anchorDir}",
  anchorPos = ${anchorPos},
  rootRows = ${params.preserveRootRows},
  showMap = ${params.showDisplacementMap ? 'true' : 'false'},
  showArrows = ${params.showArrows ? 'true' : 'false'},
  showAnchor = ${params.showAnchorLine ? 'true' : 'false'},
  addMapLayer = false,
  effects = {
${layersLua}
  }
}

local LAYER_COLORS = {
  Color{ r = 56,  g = 178, b = 124, a = 255 },
  Color{ r = 96,  g = 165, b = 250, a = 255 },
  Color{ r = 245, g = 158, b = 11,  a = 255 },
  Color{ r = 192, g = 132, b = 252, a = 255 },
  Color{ r = 251, g = 113, b = 133, a = 255 },
}

-- ---------------------------------------------------------------------------
-- Small Utilities
-- ---------------------------------------------------------------------------

local function round(n)
  if n >= 0 then return math.floor(n + 0.5) end
  return math.ceil(n - 0.5)
end

local function clamp(v, lo, hi)
  if v < lo then return lo end
  if v > hi then return hi end
  return v
end

local function deepCopy(val)
  if type(val) ~= "table" then return val end
  local out = {}
  for k, v in pairs(val) do
    out[k] = deepCopy(v)
  end
  return out
end

local function segLengthPx(fx)
  local len = math.sqrt((fx.ex - fx.sx)^2 + (fx.ey - fx.sy)^2)
  if len < 0.5 then return 0 end
  return math.floor(len + 1e-6) + 1
end

local function makeLayerPreset(preset, w, h)
  local cx = round((w - 1) / 2)
  local cy = round((h - 1) / 2)
  local margin = math.max(2, round(math.min(w, h) * 0.1))

  local function base(name, sx, sy, ex, ey, respectAnchor)
    return {
      name = name,
      enabled = true,
      sx = sx, sy = sy, ex = ex, ey = ey,
      bandWidth = 3,
      shiftPx = 1,
      enableDownWave = true,
      secondWaveOffset = 0.5,
      phaseOffset = 0.0,
      cycles = 1,
      corridorWidth = 0,
      respectAnchor = (respectAnchor ~= false),
    }
  end

  if preset == "twoOut" then
    return {
      base("Effect 1", cx, cy, w - 1 - margin, cy, true),
      base("Effect 2", cx, cy, margin, cy, true),
    }
  elseif preset == "threeOut" then
    local r = math.max(6, round(math.min(w, h) * 0.4))
    local angles = { -math.pi / 2, math.pi / 6, 5 * math.pi / 6 }
    local out = {}
    for i, ang in ipairs(angles) do
      local ex = clamp(round(cx + math.cos(ang) * r), 0, w - 1)
      local ey = clamp(round(cy + math.sin(ang) * r), 0, h - 1)
      out[i] = base("Effect " .. i, cx, cy, ex, ey, false)
    end
    return out
  elseif preset == "opposing" then
    return {
      base("Effect 1", margin, cy, cx, cy, true),
      base("Effect 2", w - 1 - margin, cy, cx, cy, true),
    }
  end

  local sStart = math.max(0, math.floor(w * 0.25))
  local sEnd = math.min(w - 1, sStart + math.max(7, round(w * 0.5) - 1))
  return { base("Effect 1", sStart, cy, sEnd, cy, true) }
end

-- Simple Lua literal serializer for saving/loading settings per sprite
local function serialize(val)
  local t = type(val)
  if t == "number" then
    return string.format("%.6g", val)
  elseif t == "boolean" then
    return val and "true" or "false"
  elseif t == "string" then
    return string.format("%q", val)
  elseif t == "table" then
    local isArr = (#val > 0)
    local parts = {}
    if isArr then
      for i = 1, #val do
        parts[#parts + 1] = serialize(val[i])
      end
    else
      for k, v in pairs(val) do
        if type(k) == "string" then
          parts[#parts + 1] = "[" .. string.format("%q", k) .. "]=" .. serialize(v)
        end
      end
    end
    return "{" .. table.concat(parts, ",") .. "}"
  end
  return "nil"
end

local function deserialize(str)
  if type(str) ~= "string" or #str == 0 then return nil end
  local fn = load("return " .. str, "plantwave_cfg", "t", {})
  if not fn then return nil end
  local ok, res = pcall(fn)
  if ok and type(res) == "table" then return res end
  return nil
end

local function saveConfig(sprite, cfg, plugin)
  local okRaw, raw = pcall(serialize, cfg)
  if not okRaw or type(raw) ~= "string" then return end
  if sprite then
    pcall(function()
      if #sprite.frames > 0 then
        local props = sprite.properties("plantwave")
        props.config = raw
      end
    end)
  end
  if plugin then
    pcall(function()
      if plugin.preferences then
        plugin.preferences.lastConfig = raw
      end
    end)
  end
end

local function loadConfig(sprite, plugin)
  local loaded = nil
  if sprite then
    pcall(function()
      local props = sprite.properties("plantwave")
      if props and props.config then
        loaded = deserialize(props.config)
      end
    end)
  end
  if not loaded and plugin and plugin.preferences and plugin.preferences.lastConfig then
    loaded = deserialize(plugin.preferences.lastConfig)
  end
  local cfg = deepCopy(DEFAULT_CONFIG)
  if loaded then
    for k, v in pairs(loaded) do
      if k == "effects" and type(v) == "table" and #v > 0 then
        cfg.effects = v
      elseif cfg[k] ~= nil then
        cfg[k] = v
      end
    end
  end
  cfg.frames = clamp(round(cfg.frames or 16), 2, 48)
  cfg.fps = clamp(round(cfg.fps or 8), 1, 24)
  if #cfg.effects == 0 then
    local w = sprite and sprite.width or 32
    local h = sprite and sprite.height or 32
    cfg.effects = makeLayerPreset("single", w, h)
  end
  return cfg
end

-- ---------------------------------------------------------------------------
-- Core Integer-Stepped Wave Math (identical to PlantWave web studio)
-- ---------------------------------------------------------------------------

local function isAnchorLocked(x, y, w, h, cfg)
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
  -- Normal points UP for a left->right arrow (1,0) => (0,-1)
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
  local startPhase = round((fx.phaseOffset or 0) * segLen)
  local rawPos = math.floor((frameIdx * (fx.cycles or 1) * segLen) / safeTotal) + startPhase
  local pos1 = ((rawPos % segLen) + segLen) % segLen
  local rel1 = ((si - pos1) % segLen + segLen) % segLen
  local inUp = (rel1 < fx.bandWidth)

  local inDown = false
  if fx.enableDownWave then
    local downShift = round((fx.secondWaveOffset or 0.5) * segLen)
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

local function isPixelOpaque(col, colorMode, transparentColor)
  if colorMode == ColorMode.RGB then
    return app.pixelColor.rgbaA(col) > 0
  elseif colorMode == ColorMode.GRAY then
    return app.pixelColor.grayaA(col) > 0
  elseif colorMode == ColorMode.INDEXED then
    return col ~= transparentColor
  end
  return col ~= 0
end

local function renderWaveFrame(baseImg, frameIdx, cfg, colorMode, transparentColor)
  local sw, sh = baseImg.width, baseImg.height
  local outImg = Image(baseImg.spec)
  outImg:clear(transparentColor or 0)
  local mapGrid = {}

  for y = 0, sh - 1 do
    for x = 0, sw - 1 do
      local locked = isAnchorLocked(x, y, sw, sh, cfg)
      local dx, dy, netDir = 0, 0, 0

      for _, fx in ipairs(cfg.effects) do
        if fx.enabled and not (locked and fx.respectAnchor) then
          local lx, ly, ldir = evalLayer(fx, x, y, frameIdx, cfg.frames)
          if ldir ~= 0 then
            dx = dx + lx
            dy = dy + ly
            netDir = netDir + ldir
          end
        end
      end

      if netDir ~= 0 then
        mapGrid[y * sw + x] = (netDir > 0) and 1 or -1
      end

      local sx, sy = x - dx, y - dy
      if sx >= 0 and sx < sw and sy >= 0 and sy < sh then
        local col = baseImg:getPixel(sx, sy)
        if isPixelOpaque(col, colorMode, transparentColor) then
          outImg:drawPixel(x, y, col)
        end
      end
    end
  end

  return outImg, mapGrid
end

local function toRgbPreview(srcImg, sprite)
  if srcImg.colorMode == ColorMode.RGB then
    return srcImg
  end
  local rgbSpec = ImageSpec{
    width = srcImg.width,
    height = srcImg.height,
    colorMode = ColorMode.RGB,
  }
  local rgbImg = Image(rgbSpec)
  rgbImg:clear(0)
  local pal = sprite.palettes[1]
  local tColor = sprite.transparentColor
  for y = 0, srcImg.height - 1 do
    for x = 0, srcImg.width - 1 do
      local px = srcImg:getPixel(x, y)
      if srcImg.colorMode == ColorMode.GRAY then
        local v = app.pixelColor.grayaV(px)
        local a = app.pixelColor.grayaA(px)
        if a > 0 then
          rgbImg:drawPixel(x, y, app.pixelColor.rgba(v, v, v, a))
        end
      elseif srcImg.colorMode == ColorMode.INDEXED then
        if px ~= tColor and px >= 0 and px < #pal then
          local c = pal:getColor(px)
          if c.alpha > 0 then
            rgbImg:drawPixel(x, y, app.pixelColor.rgba(c.red, c.green, c.blue, c.alpha))
          end
        end
      end
    end
  end
  return rgbImg
end

local function flattenLayer(sprite, layer, frame)
  local baseImg = Image(sprite.spec)
  baseImg:clear(sprite.colorMode == ColorMode.INDEXED and sprite.transparentColor or 0)
  if layer and not layer.isGroup then
    local cel = layer:cel(frame)
    if not cel and #sprite.frames > 0 then
      cel = layer:cel(sprite.frames[1])
    end
    if not cel and layer.cels and #layer.cels > 0 then
      cel = layer.cels[1]
    end
    if cel then
      baseImg:drawImage(cel.image, cel.position)
      return baseImg, true
    end
  end
  return baseImg, false
end

local function isUsableSourceLayer(lyr)
  if not lyr or lyr.isGroup then return false end
  if lyr.name == "WaveFlow" or lyr.name == "WaveMap" then return false end
  return true
end

local function layerHasAnyCel(lyr, sprite, preferredFrame)
  if not isUsableSourceLayer(lyr) then return false end
  if preferredFrame and lyr:cel(preferredFrame) then return true end
  if sprite and #sprite.frames > 0 and lyr:cel(sprite.frames[1]) then return true end
  return (lyr.cels and #lyr.cels > 0)
end

local function pickSourceLayer(sprite, currentSrc, preferredFrame)
  -- 1. Active layer if it's a valid source layer with artwork
  local act = app.activeLayer
  if layerHasAnyCel(act, sprite, preferredFrame) then
    return act
  end
  -- 2. Keep previously bound srcLayer if still alive in this sprite with artwork
  local curAlive = currentSrc and pcall(function() return currentSrc.sprite end) and currentSrc.sprite == sprite
  if curAlive and layerHasAnyCel(currentSrc, sprite, preferredFrame) then
    return currentSrc
  end
  -- 3. Prefer visible non-output layer with artwork, then any non-output layer with artwork
  local fallback = nil
  for _, lyr in ipairs(sprite.layers) do
    if layerHasAnyCel(lyr, sprite, preferredFrame) then
      if lyr.isVisible then return lyr end
      if not fallback then fallback = lyr end
    end
  end
  return fallback
end

local function isSpriteAlive(s)
  if not s then return false end
  local ok, fcount = pcall(function() return #s.frames end)
  return ok and type(fcount) == "number" and fcount > 0
end

local function findLayerByName(sprite, name)
  for _, lyr in ipairs(sprite.layers) do
    if lyr.name == name then return lyr end
  end
  return nil
end

-- ---------------------------------------------------------------------------
-- Active Studio Window Management
-- ---------------------------------------------------------------------------

local activeDlg = nil
local activeTimer = nil

local function stopActiveTimer()
  if activeTimer then
    pcall(function() activeTimer:stop() end)
    activeTimer = nil
  end
end

local function openPlantWaveStudio(plugin)
  local sprite = app.activeSprite
  if not sprite then
    app.alert("Please open a sprite in Aseprite before launching PlantWave Studio.")
    return
  end

  local srcLayer = app.activeLayer
  if srcLayer and (srcLayer.name == "WaveFlow" or srcLayer.name == "WaveMap" or srcLayer.isGroup) then
    -- Pick first visible non-output layer automatically
    for _, lyr in ipairs(sprite.layers) do
      if not lyr.isGroup and lyr.name ~= "WaveFlow" and lyr.name ~= "WaveMap" then
        srcLayer = lyr
        break
      end
    end
  end

  if not srcLayer or srcLayer.isGroup or not srcLayer:cel(app.activeFrame) then
    app.alert("Select a layer with a non-empty cel before launching PlantWave Studio.")
    return
  end

  if activeDlg then
    pcall(function() activeDlg:close() end)
    activeDlg = nil
  end
  stopActiveTimer()

  local cfg = loadConfig(sprite, plugin)
  local baseImg = flattenLayer(sprite, srcLayer, app.activeFrame)
  local activeIdx = 1
  local previewFrame = 0
  local isPlaying = true
  local isClosing = false
  local isSyncing = false
  local lastOptsKey = ""
  local lastOptSelected = ""
  local dragTarget = nil -- { kind = "start"|"end"|"anchor", idx = N }
  -- Aspect-ratio-aware compact canvas so wide sprites (e.g. 64x32) have zero giant black bars
  local hudH = 18
  local maxCanvasW = 196
  local maxViewH = 104
  local initSW = math.max(1, baseImg.width)
  local initSH = math.max(1, baseImg.height)
  local initScale = math.max(1, math.floor(math.min((maxCanvasW - 4) / initSW, (maxViewH - 4) / initSH)))
  local canvasW = math.max(168, math.min(maxCanvasW, initSW * initScale + 4))
  local viewH = math.max(56, math.min(maxViewH, initSH * initScale + 4))
  local canvasH = viewH + hudH
  local hasCanvasWidget = true
  local hasTabsWidget = true

  -- Helper to catch any unexpected Lua error cleanly instead of crashing Aseprite
  local function safeCall(fn)
    local ok, err = pcall(fn)
    if not ok then
      pcall(function() print("PlantWave error: " .. tostring(err)) end)
    end
  end

  local function getViewport()
    local sw, sh = math.max(1, baseImg.width), math.max(1, baseImg.height)
    local scale = math.max(1, math.floor(math.min((canvasW - 4) / sw, (viewH - 4) / sh)))
    local dw, dh = sw * scale, sh * scale
    local ox = math.floor((canvasW - dw) / 2)
    local oy = math.floor((viewH - dh) / 2)
    return scale, ox, oy, dw, dh
  end

  local function layerOptions()
    local opts = {}
    for i, fx in ipairs(cfg.effects) do
      local status = fx.enabled and "" or " off"
      opts[i] = string.format("%d: %s (%d,%d->%d,%d)%s",
        i, tostring(fx.name or "FX"), round(fx.sx or 0), round(fx.sy or 0),
        round(fx.ex or 0), round(fx.ey or 0), status)
    end
    return opts
  end

  local dlg

  local function safeModify(id, props)
    if not dlg or isClosing then return end
    props.id = id
    pcall(function() dlg:modify(props) end)
  end

  local function modifyIfChanged(id, propName, val)
    if not dlg or isClosing then return end
    local cur = nil
    pcall(function() cur = dlg.data and dlg.data[id] end)
    if propName == "text" then
      local curNum = tonumber(cur)
      local valNum = tonumber(val)
      if curNum and valNum and math.abs(curNum - valNum) < 0.0005 then return end
      if tostring(cur or "") == tostring(val) then return end
    elseif cur == val then
      return
    end
    local props = {}
    props[propName] = val
    safeModify(id, props)
  end

  local function safeRepaint()
    if not dlg or isClosing then return end
    pcall(function() dlg:repaint() end)
  end

  local function syncWidgets()
    if not dlg or isClosing or isSyncing then return end
    isSyncing = true
    local ok, err = pcall(function()
      if #cfg.effects == 0 then
        cfg.effects = makeLayerPreset("single", baseImg.width, baseImg.height)
      end
      activeIdx = clamp(activeIdx, 1, #cfg.effects)
      local fx = cfg.effects[activeIdx]
      local opts = layerOptions()
      local optsKey = table.concat(opts, "\\n")
      local desiredOpt = opts[activeIdx]

      -- Only update combobox when list or selection actually changes (prevents recursive onchange & layout shift)
      if optsKey ~= lastOptsKey then
        lastOptsKey = optsKey
        lastOptSelected = desiredOpt
        safeModify("layerPick", { options = opts, option = desiredOpt })
      elseif desiredOpt ~= lastOptSelected then
        lastOptSelected = desiredOpt
        safeModify("layerPick", { option = desiredOpt })
      end

      modifyIfChanged("fxEnabled", "selected", (fx.enabled == true))
      modifyIfChanged("fxBand", "value", clamp(round(fx.bandWidth or 3), 1, 8))
      modifyIfChanged("fxShift", "value", clamp(round(fx.shiftPx or 1), 1, 3))
      modifyIfChanged("fxDown", "selected", (fx.enableDownWave == true))
      modifyIfChanged("fxDownOff", "value", clamp(round((fx.secondWaveOffset or 0.5) * 100), 5, 95))
      modifyIfChanged("fxPhase", "value", clamp(round((fx.phaseOffset or 0) * 100), 0, 95))
      modifyIfChanged("fxCycles", "value", clamp(round(fx.cycles or 1), 1, 3))
      modifyIfChanged("fxCorridor", "value", clamp(round(fx.corridorWidth or 0), 0, math.max(24, math.max(baseImg.width, baseImg.height))))
      modifyIfChanged("fxAnchor", "selected", (fx.respectAnchor ~= false))
      modifyIfChanged("frames", "value", clamp(round(cfg.frames or 16), 2, 48))
      modifyIfChanged("fps", "value", clamp(round(cfg.fps or 8), 1, 24))
      modifyIfChanged("anchorEnabled", "selected", (cfg.anchorEnabled == true))
      modifyIfChanged("anchorDir", "option", cfg.anchorDir)
      modifyIfChanged("anchorPos", "text", string.format("%.3f", cfg.anchorPos or 0.875))
      modifyIfChanged("rootRows", "value", clamp(round(cfg.rootRows or 2), 0, 8))
      modifyIfChanged("showMap", "selected", (cfg.showMap == true))
      modifyIfChanged("showArrows", "selected", (cfg.showArrows == true))
      modifyIfChanged("showAnchor", "selected", (cfg.showAnchor == true))
      modifyIfChanged("addMapLayer", "selected", (cfg.addMapLayer == true))
      safeRepaint()
    end)
    isSyncing = false
    if not ok then
      pcall(function() print("PlantWave sync error: " .. tostring(err)) end)
    end
  end

  local function updateTimerState()
    if isClosing then
      stopActiveTimer()
      return
    end
    local interval = 1.0 / math.max(1, cfg.fps)
    if not activeTimer then
      activeTimer = Timer{
        interval = interval,
        ontick = function()
          if not dlg or isClosing then
            stopActiveTimer()
            return
          end
          if not isPlaying then return end
          safeCall(function()
            previewFrame = (previewFrame + 1) % math.max(2, cfg.frames)
            -- Only repaint canvas during ticks (never call dlg:modify from Timer.ontick!)
            safeRepaint()
          end)
        end
      }
    else
      pcall(function() activeTimer.interval = interval end)
    end
    if isPlaying then
      pcall(function() activeTimer:start() end)
    else
      pcall(function() activeTimer:stop() end)
    end
  end

  local function bakeToSprite()
    if not isSpriteAlive(sprite) then
      app.alert("The target sprite is no longer open. Click Reload Sprite.")
      return
    end
    local wasPlaying = isPlaying
    isPlaying = false
    updateTimerState()
    saveConfig(sprite, cfg, plugin)

    local sw, sh = baseImg.width, baseImg.height
    local isRgb = (sprite.colorMode == ColorMode.RGB)
    local tColor = (sprite.colorMode == ColorMode.INDEXED) and sprite.transparentColor or 0
    local durationSec = 1.0 / math.max(1, cfg.fps)
    local greenCol = app.pixelColor.rgba(34, 197, 94, 120)
    local redCol   = app.pixelColor.rgba(239, 68, 68, 120)
    local wantMap = cfg.addMapLayer and isRgb

    if cfg.addMapLayer and not isRgb then
      app.alert("WaveFlow will be baked in your sprite's color mode. Switch to RGB (Sprite -> Color Mode -> RGB) if you also want the green/red WaveMap layer.")
    end

    local ok, err = pcall(function()
      app.transaction("PlantWave Bake", function()
        -- Hide original source layer non-destructively
        if srcLayer and pcall(function() return srcLayer.sprite end) and srcLayer.sprite == sprite then
          srcLayer.isVisible = false
        end

        -- Reuse existing WaveFlow layer if present
        local outLayer = findLayerByName(sprite, "WaveFlow")
        if not outLayer then
          outLayer = sprite:newLayer()
          outLayer.name = "WaveFlow"
        end

        local mapLayer = findLayerByName(sprite, "WaveMap")
        if wantMap then
          if not mapLayer then
            mapLayer = sprite:newLayer()
            mapLayer.name = "WaveMap"
            mapLayer.opacity = 160
          end
        elseif mapLayer and not cfg.addMapLayer then
          sprite:deleteLayer(mapLayer)
          mapLayer = nil
        end

        -- Ensure enough frames
        while #sprite.frames < cfg.frames do
          sprite:newEmptyFrame()
        end

        for fi = 0, cfg.frames - 1 do
          local frameObj = sprite.frames[fi + 1]
          frameObj.duration = durationSec

          local outImg, mapGrid = renderWaveFrame(baseImg, fi, cfg, sprite.colorMode, tColor)
          sprite:newCel(outLayer, frameObj, outImg, Point(0, 0))

          if wantMap and mapLayer then
            local mapImg = Image(sprite.spec)
            mapImg:clear(0)
            for key, dir in pairs(mapGrid) do
              local mx = key % sw
              local my = math.floor(key / sw)
              mapImg:drawPixel(mx, my, (dir > 0) and greenCol or redCol)
            end
            sprite:newCel(mapLayer, frameObj, mapImg, Point(0, 0))
          end
        end

        -- Clear leftover output cels past cfg.frames if loop was shortened
        for fi = cfg.frames + 1, #sprite.frames do
          local extraFrame = sprite.frames[fi]
          if outLayer:cel(extraFrame) then sprite:deleteCel(outLayer, extraFrame) end
          if mapLayer and mapLayer:cel(extraFrame) then sprite:deleteCel(mapLayer, extraFrame) end
        end

        -- Create or update WaveFlow tag
        local existingTag = nil
        for _, t in ipairs(sprite.tags) do
          if t.name == "WaveFlow" then
            existingTag = t
            break
          end
        end
        if existingTag then
          existingTag.fromFrame = sprite.frames[1]
          existingTag.toFrame = sprite.frames[cfg.frames]
        else
          local tag = sprite:newTag(1, cfg.frames)
          tag.name = "WaveFlow"
          tag.aniDir = AniDir.FORWARD
        end
      end)
    end)

    if not ok then
      app.alert("Failed to generate layers: " .. tostring(err))
    end
    pcall(app.refresh)
    isPlaying = wasPlaying
    updateTimerState()
    safeRepaint()
  end

  local function removeGeneratedLayers()
    if not isSpriteAlive(sprite) then return end
    local wasPlaying = isPlaying
    isPlaying = false
    updateTimerState()

    local ok, err = pcall(function()
      app.transaction("PlantWave Remove", function()
        local outLayer = findLayerByName(sprite, "WaveFlow")
        if outLayer then sprite:deleteLayer(outLayer) end
        local mapLayer = findLayerByName(sprite, "WaveMap")
        if mapLayer then sprite:deleteLayer(mapLayer) end
        if srcLayer and pcall(function() return srcLayer.sprite end) and srcLayer.sprite == sprite then
          srcLayer.isVisible = true
        end
      end)
    end)

    if not ok then
      app.alert("Failed to remove output layers: " .. tostring(err))
    end
    pcall(app.refresh)
    isPlaying = wasPlaying
    updateTimerState()
    safeRepaint()
  end

  local function paintPreview(ev)
    safeCall(function()
      local ctx = ev.context
      local w, h = ctx.width, ctx.height
      ctx.antialias = false

      -- Background
      ctx.color = Color{ r = 16, g = 19, b = 24, a = 255 }
      ctx:fillRect(Rectangle(0, 0, w, h))

      local scale, ox, oy, dw, dh = getViewport()
      local sw, sh = baseImg.width, baseImg.height

      -- Checkerboard inside sprite bounds
      local cell = math.max(4, math.floor(scale * 2))
      for cy = 0, dh - 1, cell do
        for cx = 0, dw - 1, cell do
          local even = ((math.floor(cx / cell) + math.floor(cy / cell)) % 2 == 0)
          ctx.color = even
            and Color{ r = 34, g = 39, b = 48, a = 255 }
            or  Color{ r = 26, g = 30, b = 37, a = 255 }
          ctx:fillRect(Rectangle(ox + cx, oy + cy, math.min(cell, dw - cx), math.min(cell, dh - cy)))
        end
      end

      local alive = isSpriteAlive(sprite)
      local tColor = alive and sprite.colorMode == ColorMode.INDEXED and sprite.transparentColor or 0
      local cMode = alive and sprite.colorMode or ColorMode.RGB
      local waveImg, mapGrid = renderWaveFrame(baseImg, previewFrame, cfg, cMode, tColor)
      local previewImg = alive and toRgbPreview(waveImg, sprite) or waveImg

      -- Back displacement map pass (Green = UP, Red = DOWN)
      if cfg.showMap then
        for key, dir in pairs(mapGrid) do
          local mx = key % sw
          local my = math.floor(key / sw)
          ctx.color = (dir > 0)
            and Color{ r = 34, g = 197, b = 94, a = 110 }
            or  Color{ r = 239, g = 68, b = 68, a = 110 }
          ctx:fillRect(Rectangle(ox + mx * scale, oy + my * scale, scale, scale))
        end
      end

      -- Sprite pixels (nearest-neighbor, validated rectangles)
      if sw > 0 and sh > 0 and dw > 0 and dh > 0 then
        ctx:drawImage(previewImg, Rectangle(0, 0, sw, sh), Rectangle(ox, oy, dw, dh))
      end

      -- Subtle front map pass so bands remain crisp over solid colors
      if cfg.showMap then
        for key, dir in pairs(mapGrid) do
          local mx = key % sw
          local my = math.floor(key / sw)
          ctx.color = (dir > 0)
            and Color{ r = 34, g = 197, b = 94, a = 42 }
            or  Color{ r = 239, g = 68, b = 68, a = 42 }
          ctx:fillRect(Rectangle(ox + mx * scale, oy + my * scale, scale, scale))
        end
      end

      -- Anchor guide line
      if cfg.showAnchor and cfg.anchorEnabled then
        if cfg.anchorDir == "left" then
          local ax = ox + round(cfg.anchorPos * (sw - 1)) * scale
          ctx.color = Color{ r = 9, g = 12, b = 16, a = 255 }
          ctx:fillRect(Rectangle(ax - 1, oy, 4, dh))
          ctx.color = Color{ r = 56, g = 178, b = 124, a = 255 }
          ctx:fillRect(Rectangle(ax, oy, 2, dh))
        else
          local ay = oy + round(cfg.anchorPos * (sh - 1)) * scale
          ctx.color = Color{ r = 9, g = 12, b = 16, a = 255 }
          ctx:fillRect(Rectangle(ox, ay - 1, dw, 4))
          ctx.color = Color{ r = 56, g = 178, b = 124, a = 255 }
          ctx:fillRect(Rectangle(ox, ay, dw, 2))
        end
      end

      -- Start -> End vector arrows
      if cfg.showArrows then
        for i, fx in ipairs(cfg.effects) do
          if fx.enabled then
            local isActive = (i == activeIdx)
            local col = LAYER_COLORS[((i - 1) % #LAYER_COLORS) + 1]
            local x1 = ox + (fx.sx + 0.5) * scale
            local y1 = oy + (fx.sy + 0.5) * scale
            local x2 = ox + (fx.ex + 0.5) * scale
            local y2 = oy + (fx.ey + 0.5) * scale

            local dx, dy = x2 - x1, y2 - y1
            local len = math.sqrt(dx * dx + dy * dy)

            -- Outline shaft
            ctx.color = Color{ r = 9, g = 12, b = 16, a = isActive and 255 or 180 }
            ctx.strokeWidth = isActive and 4 or 3
            ctx:beginPath()
            ctx:moveTo(x1, y1)
            ctx:lineTo(x2, y2)
            ctx:stroke()

            -- Colored shaft
            ctx.color = Color{ r = col.red, g = col.green, b = col.blue, a = isActive and 255 or 180 }
            ctx.strokeWidth = isActive and 2 or 1
            ctx:beginPath()
            ctx:moveTo(x1, y1)
            ctx:lineTo(x2, y2)
            ctx:stroke()

            -- Arrowhead pointing Start -> End
            if len > 6 then
              local ux, uy = dx / len, dy / len
              local px, py = -uy, ux
              local tipOff = math.min(len * 0.4, 8)
              local tx, ty = x2 - ux * tipOff, y2 - uy * tipOff
              local hl, hw = 8, 4.5
              ctx:beginPath()
              ctx:moveTo(tx, ty)
              ctx:lineTo(tx - ux * hl + px * hw, ty - uy * hl + py * hw)
              ctx:lineTo(tx - ux * hl - px * hw, ty - uy * hl - py * hw)
              ctx:closePath()
              ctx.color = col
              ctx:fill()
              ctx.color = Color{ r = 9, g = 12, b = 16, a = 255 }
              ctx.strokeWidth = 1
              ctx:stroke()
            end

            -- Start handle (S)
            local hs = isActive and 5 or 3
            ctx.color = Color{ r = 248, g = 250, b = 252, a = 255 }
            ctx:fillRect(Rectangle(round(x1 - hs), round(y1 - hs), hs * 2, hs * 2))
            ctx.color = col
            ctx.strokeWidth = 1
            ctx:strokeRect(Rectangle(round(x1 - hs), round(y1 - hs), hs * 2, hs * 2))

            -- End handle (E)
            ctx.color = col
            ctx:fillRect(Rectangle(round(x2 - hs), round(y2 - hs), hs * 2, hs * 2))
            ctx.color = Color{ r = 9, g = 12, b = 16, a = 255 }
            ctx:strokeRect(Rectangle(round(x2 - hs), round(y2 - hs), hs * 2, hs * 2))
          end
        end
      end

      -- Frame border
      ctx.color = Color{ r = 43, g = 49, b = 60, a = 255 }
      ctx.strokeWidth = 1
      ctx:strokeRect(Rectangle(ox, oy, dw, dh))

      -- Live HUD strip painted on canvas (avoids unsafe dlg:modify on buttons/labels inside Timer)
      ctx.color = Color{ r = 22, g = 25, b = 30, a = 255 }
      ctx:fillRect(Rectangle(0, viewH, w, h - viewH))
      ctx.color = Color{ r = 38, g = 43, b = 52, a = 255 }
      ctx:fillRect(Rectangle(0, viewH, w, 1))
      if type(ctx.fillText) == "function" then
        local fx = cfg.effects[activeIdx]
        local seg = fx and segLengthPx(fx) or 0
        local state = isPlaying and "PLAY" or "STOP"
        local hud = string.format("%s F%d/%d %dfps %dpx",
          state, previewFrame + 1, cfg.frames, cfg.fps, seg)
        ctx.color = Color{ r = 226, g = 232, b = 240, a = 255 }
        ctx:fillText(hud, 5, viewH + 3)
      end
    end)
  end

  local function handleMouseDown(ev)
    safeCall(function()
      if ev.y >= viewH then return end
      local scale, ox, oy = getViewport()
      local sw, sh = baseImg.width, baseImg.height
      local hitR = 11

      if cfg.showArrows then
        local order = { activeIdx }
        for i = 1, #cfg.effects do
          if i ~= activeIdx then order[#order + 1] = i end
        end
        for _, i in ipairs(order) do
          local fx = cfg.effects[i]
          if fx and fx.enabled then
            local hx1 = ox + (fx.sx + 0.5) * scale
            local hy1 = oy + (fx.sy + 0.5) * scale
            local hx2 = ox + (fx.ex + 0.5) * scale
            local hy2 = oy + (fx.ey + 0.5) * scale
            if math.sqrt((ev.x - hx1)^2 + (ev.y - hy1)^2) <= hitR then
              activeIdx = i
              dragTarget = { kind = "start", idx = i }
              syncWidgets()
              return
            end
            if math.sqrt((ev.x - hx2)^2 + (ev.y - hy2)^2) <= hitR then
              activeIdx = i
              dragTarget = { kind = "end", idx = i }
              syncWidgets()
              return
            end
          end
        end
      end

      if cfg.showAnchor and cfg.anchorEnabled then
        if cfg.anchorDir == "left" then
          local ax = ox + round(cfg.anchorPos * (sw - 1)) * scale
          if math.abs(ev.x - ax) <= 8 then
            dragTarget = { kind = "anchor" }
            return
          end
        else
          local ay = oy + round(cfg.anchorPos * (sh - 1)) * scale
          if math.abs(ev.y - ay) <= 8 then
            dragTarget = { kind = "anchor" }
            return
          end
        end
      end
    end)
  end

  local function handleMouseMove(ev)
    if not dragTarget then return end
    safeCall(function()
      local scale, ox, oy, dw, dh = getViewport()
      local sw, sh = baseImg.width, baseImg.height

      if dragTarget.kind == "anchor" then
        local norm = (cfg.anchorDir == "left")
          and ((ev.x - ox) / math.max(1, dw))
          or  ((ev.y - oy) / math.max(1, dh))
        cfg.anchorPos = clamp(tonumber(string.format("%.3f", norm)) or 0.5, 0.05, 0.95)
        safeRepaint()
        return
      end

      local px = clamp(round((ev.x - ox) / scale - 0.5), 0, sw - 1)
      local py = clamp(round((ev.y - oy) / scale - 0.5), 0, sh - 1)
      local fx = cfg.effects[dragTarget.idx]
      if fx then
        if dragTarget.kind == "start" then
          fx.sx, fx.sy = px, py
        else
          fx.ex, fx.ey = px, py
        end
      end
      safeRepaint()
    end)
  end

  local function handleMouseUp()
    if not dragTarget then return end
    safeCall(function()
      dragTarget = nil
      saveConfig(sprite, cfg, plugin)
      syncWidgets()
    end)
  end



  dlg = Dialog{
    title = "PlantWave",
    onclose = function()
      isClosing = true
      stopActiveTimer()
      saveConfig(sprite, cfg, plugin)
      activeDlg = nil
    end
  }

  -- Compact preview canvas (aspect-fitted to sprite so wide sprites stay short)
  hasCanvasWidget = (type(dlg.canvas) == "function")
  if hasCanvasWidget then
    dlg:canvas{
      id = "preview",
      width = canvasW,
      height = canvasH,
      onpaint = paintPreview,
      onmousedown = handleMouseDown,
      onmousemove = handleMouseMove,
      onmouseup = handleMouseUp,
    }
  else
    dlg:label{ text = "Aseprite 1.3+ needed for live canvas." }
  end

  -- Compact playback + overlay rows
  dlg:newrow()
  dlg:button{
    id = "prevBtn", text = "<",
    onclick = function()
      safeCall(function()
        isPlaying = false
        updateTimerState()
        previewFrame = (previewFrame - 1 + cfg.frames) % cfg.frames
        safeRepaint()
      end)
    end
  }
  dlg:button{
    id = "playBtn", text = "Play/II",
    onclick = function()
      safeCall(function()
        isPlaying = not isPlaying
        updateTimerState()
        safeRepaint()
      end)
    end
  }
  dlg:button{
    id = "nextBtn", text = ">",
    onclick = function()
      safeCall(function()
        isPlaying = false
        updateTimerState()
        previewFrame = (previewFrame + 1) % cfg.frames
        safeRepaint()
      end)
    end
  }
  dlg:button{
    id = "refreshBtn", text = "Sync",
    onclick = function()
      safeCall(function()
        local s = app.activeSprite
        if not isSpriteAlive(s) then return end
        local nextLayer = pickSourceLayer(s, (s == sprite) and srcLayer or nil, app.activeFrame)
        if not nextLayer then
          app.alert("No source layer with artwork found. Select your sprite layer and try Sync again.")
          return
        end
        local nextImg, hasCel = flattenLayer(s, nextLayer, app.activeFrame)
        if not hasCel then
          app.alert("Selected layer has no cel artwork to sync.")
          return
        end
        sprite = s
        srcLayer = nextLayer
        baseImg = nextImg
        local coordsChanged = false
        for _, fx in ipairs(cfg.effects) do
          local nsx = clamp(fx.sx, 0, baseImg.width - 1)
          local nsy = clamp(fx.sy, 0, baseImg.height - 1)
          local nex = clamp(fx.ex, 0, baseImg.width - 1)
          local ney = clamp(fx.ey, 0, baseImg.height - 1)
          if nsx ~= fx.sx or nsy ~= fx.sy or nex ~= fx.ex or ney ~= fx.ey then
            coordsChanged = true
            fx.sx, fx.sy, fx.ex, fx.ey = nsx, nsy, nex, ney
          end
        end
        if coordsChanged then
          syncWidgets()
        else
          safeRepaint()
        end
      end)
    end
  }

  dlg:newrow()
  dlg:check{
    id = "showMap", text = "Map", selected = cfg.showMap,
    onclick = function()
      if isSyncing then return end
      cfg.showMap = (dlg.data.showMap == true)
      safeRepaint()
    end
  }
  dlg:check{
    id = "showArrows", text = "Vec", selected = cfg.showArrows,
    onclick = function()
      if isSyncing then return end
      cfg.showArrows = (dlg.data.showArrows == true)
      safeRepaint()
    end
  }
  dlg:check{
    id = "showAnchor", text = "Anc", selected = cfg.showAnchor,
    onclick = function()
      if isSyncing then return end
      cfg.showAnchor = (dlg.data.showAnchor == true)
      safeRepaint()
    end
  }

  hasTabsWidget = (type(dlg.tab) == "function" and type(dlg.endtabs) == "function")
  local function openTab(id, title)
    if hasTabsWidget then
      dlg:tab{ id = id, text = title }
    else
      dlg:separator{ text = title }
    end
  end

  local initialOpts = layerOptions()
  lastOptsKey = table.concat(initialOpts, "\\n")
  lastOptSelected = initialOpts[activeIdx] or ""
  local curFx = cfg.effects[activeIdx]

  -- TAB 1: WAVE (only core controls so panel stays super short)
  openTab("tabWave", "Wave")
  dlg:newrow()
  for _, p in ipairs({
    { id = "single",   label = "1" },
    { id = "twoOut",   label = "2 Out" },
    { id = "threeOut", label = "3 Out" },
    { id = "opposing", label = "In" },
  }) do
    dlg:button{
      text = p.label,
      onclick = function()
        safeCall(function()
          cfg.effects = makeLayerPreset(p.id, baseImg.width, baseImg.height)
          activeIdx = 1
          previewFrame = 0
          saveConfig(sprite, cfg, plugin)
          syncWidgets()
        end)
      end
    }
  end

  dlg:newrow()
  dlg:combobox{
    id = "layerPick",
    options = initialOpts,
    option = lastOptSelected,
    onchange = function()
      if isSyncing then return end
      safeCall(function()
        local picked = dlg.data.layerPick
        local idx = tonumber(string.match(tostring(picked or ""), "^(%d+):"))
        if idx and cfg.effects[idx] and idx ~= activeIdx then
          activeIdx = idx
          lastOptSelected = tostring(picked)
          syncWidgets()
        end
      end)
    end
  }

  dlg:newrow()
  dlg:button{
    text = "+",
    onclick = function()
      safeCall(function()
        local n = #cfg.effects + 1
        local cx = round((baseImg.width - 1) / 2)
        local cy = round((baseImg.height - 1) / 2)
        local m = math.max(2, round(math.min(baseImg.width, baseImg.height) * 0.1))
        cfg.effects[n] = {
          name = "FX " .. n,
          enabled = true,
          sx = cx, sy = cy,
          ex = (n % 2 == 0) and m or (baseImg.width - 1 - m),
          ey = cy,
          bandWidth = 3, shiftPx = 1, enableDownWave = true,
          secondWaveOffset = 0.5, phaseOffset = 0.0, cycles = 1,
          corridorWidth = 0, respectAnchor = true,
        }
        activeIdx = n
        saveConfig(sprite, cfg, plugin)
        syncWidgets()
      end)
    end
  }
  dlg:button{
    text = "Dup",
    onclick = function()
      safeCall(function()
        local src = cfg.effects[activeIdx]
        if not src then return end
        local clone = deepCopy(src)
        clone.name = tostring(src.name or "FX") .. "+"
        clone.phaseOffset = ((src.phaseOffset or 0) + 0.25) % 1.0
        cfg.effects[#cfg.effects + 1] = clone
        activeIdx = #cfg.effects
        saveConfig(sprite, cfg, plugin)
        syncWidgets()
      end)
    end
  }
  dlg:button{
    text = "Swap",
    onclick = function()
      safeCall(function()
        local fx = cfg.effects[activeIdx]
        if not fx then return end
        fx.sx, fx.ex = fx.ex, fx.sx
        fx.sy, fx.ey = fx.ey, fx.sy
        saveConfig(sprite, cfg, plugin)
        syncWidgets()
      end)
    end
  }
  dlg:button{
    text = "Del",
    onclick = function()
      safeCall(function()
        if #cfg.effects <= 1 then return end
        table.remove(cfg.effects, activeIdx)
        if activeIdx > #cfg.effects then activeIdx = #cfg.effects end
        saveConfig(sprite, cfg, plugin)
        syncWidgets()
      end)
    end
  }
  dlg:button{
    text = "Sel",
    onclick = function()
      safeCall(function()
        if not isSpriteAlive(sprite) then return end
        local sel = sprite.selection
        if sel.isEmpty then
          app.alert("Draw a rectangular selection on the sprite first.")
          return
        end
        local b = sel.bounds
        local fx = cfg.effects[activeIdx]
        fx.sx = clamp(b.x, 0, baseImg.width - 1)
        fx.sy = clamp(b.y + math.floor(b.height / 2), 0, baseImg.height - 1)
        fx.ex = clamp(b.x + math.max(1, b.width - 1), 0, baseImg.width - 1)
        fx.ey = fx.sy
        saveConfig(sprite, cfg, plugin)
        syncWidgets()
      end)
    end
  }

  dlg:newrow()
  dlg:check{
    id = "fxEnabled", text = "On", selected = curFx.enabled,
    onclick = function()
      if isSyncing then return end
      cfg.effects[activeIdx].enabled = (dlg.data.fxEnabled == true)
      syncWidgets()
    end
  }
  dlg:check{
    id = "fxDown", text = "2nd", selected = curFx.enableDownWave,
    onclick = function()
      if isSyncing then return end
      cfg.effects[activeIdx].enableDownWave = (dlg.data.fxDown == true)
      safeRepaint()
    end
  }
  dlg:check{
    id = "fxAnchor", text = "Anc", selected = curFx.respectAnchor,
    onclick = function()
      if isSyncing then return end
      cfg.effects[activeIdx].respectAnchor = (dlg.data.fxAnchor == true)
      safeRepaint()
    end
  }

  dlg:newrow()
  dlg:slider{
    id = "fxBand", label = "Band:", min = 1, max = 8, value = curFx.bandWidth,
    onchange = function()
      if isSyncing then return end
      cfg.effects[activeIdx].bandWidth = dlg.data.fxBand
      safeRepaint()
    end
  }
  dlg:newrow()
  dlg:slider{
    id = "fxShift", label = "Shift:", min = 1, max = 3, value = curFx.shiftPx,
    onchange = function()
      if isSyncing then return end
      cfg.effects[activeIdx].shiftPx = dlg.data.fxShift
      safeRepaint()
    end
  }
  dlg:newrow()
  dlg:slider{
    id = "fxDownOff", label = "Gap%:", min = 5, max = 95, value = round((curFx.secondWaveOffset or 0.5) * 100),
    onchange = function()
      if isSyncing then return end
      cfg.effects[activeIdx].secondWaveOffset = dlg.data.fxDownOff / 100.0
      safeRepaint()
    end
  }

  -- TAB 2: MORE (phase / cycles / corridor / frames / fps)
  openTab("tabMore", "More")
  dlg:newrow()
  dlg:slider{
    id = "fxPhase", label = "Phase:", min = 0, max = 95, value = round((curFx.phaseOffset or 0) * 100),
    onchange = function()
      if isSyncing then return end
      cfg.effects[activeIdx].phaseOffset = dlg.data.fxPhase / 100.0
      safeRepaint()
    end
  }
  dlg:newrow()
  dlg:slider{
    id = "fxCycles", label = "Cycles:", min = 1, max = 3, value = curFx.cycles or 1,
    onchange = function()
      if isSyncing then return end
      cfg.effects[activeIdx].cycles = dlg.data.fxCycles
      safeRepaint()
    end
  }
  dlg:newrow()
  dlg:slider{
    id = "fxCorridor", label = "Width:", min = 0, max = math.max(24, math.max(baseImg.width, baseImg.height)), value = curFx.corridorWidth or 0,
    onchange = function()
      if isSyncing then return end
      cfg.effects[activeIdx].corridorWidth = dlg.data.fxCorridor
      safeRepaint()
    end
  }
  dlg:newrow()
  dlg:slider{
    id = "frames", label = "Frames:", min = 2, max = 48, value = cfg.frames,
    onchange = function()
      if isSyncing then return end
      cfg.frames = clamp(round(dlg.data.frames or cfg.frames), 2, 48)
      if previewFrame >= cfg.frames then previewFrame = 0 end
      safeRepaint()
    end
  }
  dlg:newrow()
  dlg:button{
    id = "matchBtn",
    text = "Match Seg (1px/f)",
    onclick = function()
      safeCall(function()
        local fx = cfg.effects[activeIdx]
        if not fx then return end
        local seg = segLengthPx(fx)
        if seg >= 2 then
          cfg.frames = clamp(seg, 2, 48)
          previewFrame = 0
          syncWidgets()
        end
      end)
    end
  }
  dlg:newrow()
  dlg:slider{
    id = "fps", label = "FPS:", min = 1, max = 24, value = cfg.fps,
    onchange = function()
      if isSyncing then return end
      cfg.fps = clamp(round(dlg.data.fps or cfg.fps), 1, 24)
      updateTimerState()
      safeRepaint()
    end
  }

  -- TAB 3: OUT (anchor + output)
  openTab("tabOut", "Out")
  dlg:newrow()
  dlg:check{
    id = "anchorEnabled", text = "Anchor", selected = cfg.anchorEnabled,
    onclick = function()
      if isSyncing then return end
      cfg.anchorEnabled = (dlg.data.anchorEnabled == true)
      safeRepaint()
    end
  }
  dlg:check{
    id = "addMapLayer", text = "WaveMap G/R", selected = cfg.addMapLayer,
    onclick = function()
      if isSyncing then return end
      cfg.addMapLayer = (dlg.data.addMapLayer == true)
    end
  }
  dlg:newrow()
  dlg:combobox{
    id = "anchorDir", label = "Side:", option = cfg.anchorDir, options = { "up", "down", "left" },
    onchange = function()
      if isSyncing then return end
      safeCall(function()
        cfg.anchorDir = dlg.data.anchorDir
        cfg.anchorPos = (cfg.anchorDir == "up") and 0.875 or ((cfg.anchorDir == "down") and 0.1 or 0.22)
        syncWidgets()
      end)
    end
  }
  dlg:newrow()
  dlg:number{
    id = "anchorPos", label = "Pos:", text = string.format("%.3f", cfg.anchorPos), decimals = 3,
    onchange = function()
      if isSyncing then return end
      cfg.anchorPos = clamp(tonumber(dlg.data.anchorPos) or 0.875, 0.05, 0.95)
      safeRepaint()
    end
  }
  dlg:newrow()
  dlg:slider{
    id = "rootRows", label = "Base:", min = 0, max = 8, value = cfg.rootRows,
    onchange = function()
      if isSyncing then return end
      cfg.rootRows = dlg.data.rootRows
      safeRepaint()
    end
  }
  dlg:newrow()
  dlg:button{
    text = "Remove Out",
    onclick = function()
      removeGeneratedLayers()
    end
  }
  dlg:button{
    text = "Reset",
    onclick = function()
      safeCall(function()
        cfg = deepCopy(DEFAULT_CONFIG)
        cfg.effects = makeLayerPreset("single", baseImg.width, baseImg.height)
        activeIdx = 1
        previewFrame = 0
        saveConfig(sprite, cfg, plugin)
        updateTimerState()
        syncWidgets()
      end)
    end
  }
  dlg:newrow()
  dlg:label{ text = "Idea: BalaMakesGames (YT)" }
  if hasTabsWidget then
    dlg:endtabs{ id = "pwTabs", selected = "tabWave" }
  end

  -- Always-visible compact footer: primary Bake action
  dlg:newrow()
  dlg:button{
    text = "Bake",
    onclick = function()
      bakeToSprite()
    end
  }

  activeDlg = dlg
  local okShow, errShow = pcall(function()
    dlg:show{ wait = false }
  end)
  if not okShow then
    activeDlg = nil
    app.alert("Failed to open PlantWave: " .. tostring(errShow))
    return
  end


  updateTimerState()
end

${
  standalone
    ? `-- Direct execution (File -> Scripts -> plantwave.lua)
openPlantWaveStudio(nil)`
    : `-- ---------------------------------------------------------------------------
-- Extension Entry Points (Edit -> FX -> PlantWave Studio...)
-- ---------------------------------------------------------------------------

function init(plugin)
  plugin:newCommand{
    id = "PlantWaveStudio",
    title = "PlantWave Studio...",
    group = "edit_fx",
    onclick = function()
      openPlantWaveStudio(plugin)
    end,
    onenabled = function()
      return app.activeSprite ~= nil
    end,
  }
end

function exit(plugin)
  stopActiveTimer()
  if activeDlg then
    pcall(function() activeDlg:close() end)
    activeDlg = nil
  end
end`
}
`;
}

export function buildAsepriteExtensionBlob(params: FlowParams, sprite: SpriteData): Blob {
  return buildZipBlob([
    { name: 'package.json', content: generateExtensionManifest() },
    { name: 'plantwave.lua', content: generateAsepritePluginLua(params, sprite, false) },
  ]);
}

