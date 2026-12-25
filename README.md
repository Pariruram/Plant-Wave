# PlantWave

Interactive pixel-art wave animation studio and **Aseprite plugin** (`plantwave.aseprite-extension`) for creating crisp, discrete traveling wave effects on plants, hair, cloaks, banners, and other sprites.

Original wave technique inspired by [BalaMakesGames](https://www.youtube.com/@BalaMakesGames) — [watch the original Short](https://www.youtube.com/shorts/o4MWD0Hc80M).

## Features

- **Discrete Traveling Wave Engine**: A configurable band of pixels (default `3 px`) travels along a draggable **Start (`S`) → End (`E`)** arrow and shifts pixels perpendicular to the wave direction (**Green = UP**, **Red = DOWN**).
- **Exact Integer Stepping**: Waves advance cleanly pixel-by-pixel with a configurable trailing second wave offset and zero skipped pixels.
- **Multi-Layer Effect Stack**: Stack independent wave layers with templates (`1`, `2 Out`, `3 Out`, `In`), add, duplicate, delete, toggle visibility, and swap `S ⇄ E` direction.
- **Anchor Locking**: Lock pixels along the `up`, `down`, or `left` edge with a draggable baseline guide and configurable frozen root rows (`0–8 px`).
- **Live Timeline & Export**: Preview at `1–24 FPS` and `2–48` frames per loop, export PNG sprite sheets, Aseprite-compatible JSON metadata, and transparent animated GIFs.
- **Code & Plugin Generators**:
  - **Aseprite Extension (`plantwave.aseprite-extension`, v2.2.3)** — full interactive studio inside Aseprite (`Edit → FX → PlantWave Studio...`).
  - **Standalone Aseprite Lua script** (`File → Scripts`).
  - **Python batch processor** (`plant_wave.py` using Pillow).
  - **Godot 4 shader** (`plant_wave.gdshader` with Inspector uniforms).

## Aseprite Plugin (v2.2.3)

Install the pre-packaged extension directly inside Aseprite (**v1.3+** recommended):

1. Click **Download Aseprite Plugin** in the web studio header (or download from the **Script** tab).
2. Double-click `plantwave.aseprite-extension`, or go to **Edit → Preferences → Extensions → Add Extension**.
3. Restart Aseprite, open a sprite, select a layer with artwork, and launch **Edit → FX → PlantWave Studio...**

### Plugin Highlights

- Non-modal floating window with an aspect-ratio-fitted live preview canvas and compact **Wave / More / Out** tabs (note: Aseprite’s Lua API does not support native docking into built-in panels).
- Drag **Start (`S`)**, **End (`E`)**, or the green anchor line directly on the preview canvas.
- Pull arrow coordinates straight from an active marquee selection.
- **Sync** reloads the active sprite and layer without closing the dialog.
- **Bake** generates non-destructive `WaveFlow` (and optional RGB `WaveMap`) layers wrapped in a single undo step.
- Supports RGB, Grayscale, and Indexed sprites for preview; per-sprite settings persist between sessions.

## Getting Started (Web Studio)

```bash
git clone https://github.com/Pariruram/Plant-Wave.git
cd Plant-Wave
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local Vite development server on port `3000` |
| `npm run build` | Build the production bundle |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |

## Tech Stack

- React 19, TypeScript, Vite, Tailwind CSS v4
- Pure TypeScript GIF encoder and uncompressed ZIP builder (`.aseprite-extension`) with zero backend dependencies required for animation or export

## Credits

Thanks to **[BalaMakesGames](https://www.youtube.com/@BalaMakesGames)** for the original wave animation idea ([YouTube Short](https://www.youtube.com/shorts/o4MWD0Hc80M)).
