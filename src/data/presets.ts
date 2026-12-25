import type { FlowDirection, SpriteData } from '../types';

function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b, 255];
}

function buildSpriteFromGrid(
  id: string,
  name: string,
  description: string,
  defaultDirection: FlowDirection,
  defaultAnchor: number,
  grid: string[],
  palette: Record<string, string>,
  width = 32,
  height = 32
): SpriteData {
  const data = new Uint8ClampedArray(width * height * 4);
  const offsetY = Math.max(0, Math.floor((height - grid.length) / 2));

  for (let gy = 0; gy < grid.length && gy + offsetY < height; gy++) {
    const row = grid[gy];
    const offsetX = Math.max(0, Math.floor((width - row.length) / 2));
    for (let gx = 0; gx < row.length && gx + offsetX < width; gx++) {
      const ch = row[gx];
      if (ch === '.' || ch === ' ') continue;
      const hex = palette[ch];
      if (!hex) continue;
      const [r, g, b, a] = hexToRgba(hex);
      const idx = ((gy + offsetY) * width + (gx + offsetX)) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }

  return { id, name, description, width, height, data, defaultDirection, defaultAnchor };
}

function addOutline(sprite: SpriteData, outlineHex = '#10141b'): SpriteData {
  const { width, height, data } = sprite;
  const out = new Uint8ClampedArray(data);
  const [or, og, ob, oa] = hexToRgba(outlineHex);

  const isOpaque = (x: number, y: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return false;
    return data[(y * width + x) * 4 + 3] > 0;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (isOpaque(x, y)) continue;
      if (isOpaque(x - 1, y) || isOpaque(x + 1, y) || isOpaque(x, y - 1) || isOpaque(x, y + 1)) {
        const idx = (y * width + x) * 4;
        out[idx] = or;
        out[idx + 1] = og;
        out[idx + 2] = ob;
        out[idx + 3] = oa;
      }
    }
  }

  return { ...sprite, data: out };
}

// 1. Daisy (UpFlow — inspired by the white daisy in the video)
const daisyGrid = [
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '..............WW..WW............',
  '.............WWWWWWWW...........',
  '............WSSWWWWSSW..........',
  '...........WWWWYYYYWWWW.........',
  '...........WWWYYOOYYWWW.........',
  '..........WWWYYOOOOYYWWW........',
  '..........WWWYYOOOOYYWWW........',
  '...........WWWYYOOYYWWW.........',
  '...........WWWWYYYYWWWW.........',
  '............WSSWWWWSSW..........',
  '.............WWWWWWWW...........',
  '..............SSWWSS............',
  '...............GGd..............',
  '...............GGd..............',
  '...........gg..GGd..gg..........',
  '..........GGGG.GGd.GGGG.........',
  '...........ddGGGGGGdd...........',
  '..............GGGGd.............',
  '...............GGd..............',
  '...............GGd..............',
  '...............GGd..............',
  '................................',
  '................................',
  '................................',
  '................................',
];

const daisyPalette: Record<string, string> = {
  W: '#f8fafc',
  S: '#c7d6ec',
  Y: '#fde68a',
  O: '#f5b041',
  G: '#47d18c',
  g: '#7ef0b4',
  d: '#1f8a58',
};

// 2. Hanging Purple Vine (DownFlow — inspired by the hanging purple flowers in the video)
const vineGrid = [
  '................................',
  '................................',
  '................................',
  '...............GGd..............',
  '...............GGd..............',
  '..............GGd...............',
  '............ddGGGGd.............',
  '...........PPPdGGdPPP...........',
  '..........PPPLPdGdPLPP..........',
  '..........PPPLPdGdLPPP..........',
  '...........PVVPGdGVVPP..........',
  '...........VPPPGdGPPVP..........',
  '............VV.GGd.VV...........',
  '..............dGGGg.............',
  '..........PP..GGd..PP...........',
  '.........PPPLPGdGGPLPP..........',
  '.........PPPLPGGdPLPPP..........',
  '..........PPVVGGdGVVPP..........',
  '..........VPPV.Gd.VPVP..........',
  '...........VV..GGd.VV...........',
  '...............GGd..............',
  '..............PPdPP.............',
  '.............PPPLPPP............',
  '.............PPPLPPP............',
  '..............PVVPP.............',
  '..............VPPVP.............',
  '...............VVV..............',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
];

const vinePalette: Record<string, string> = {
  G: '#38d388',
  g: '#74efae',
  d: '#1d8a55',
  P: '#9b30ff',
  L: '#d699ff',
  V: '#5b179c',
};

// 3. Leafy Birch Tree (UpFlow)
const treeGrid = [
  '................................',
  '................................',
  '................................',
  '................................',
  '..............llLL..............',
  '............llLLLLLL............',
  '...........lLLlGGLGLL...........',
  '..........llLGGGGGGLLG..........',
  '.........lLGGGLGGGGGLGG.........',
  '.........LGGGGGGLGGGGdG.........',
  '........lGGGGdGGGGGGddGG........',
  '........LGGGdGGLLGGdddGG........',
  '........lGGGGGGLLGGdGGGG........',
  '.........dGGdGGGGGddGGG.........',
  '.........ddGGdGGGGdGGdd.........',
  '..........dddGGGGGGddd..........',
  '...........dd.TTTT.dd...........',
  '..............TwwT..............',
  '..............TkkT..............',
  '..............TwwT..............',
  '..............TwkT..............',
  '..............TwwT..............',
  '..............kwwT..............',
  '..............TwwT..............',
  '..............TwkT..............',
  '.............TTwwTT.............',
  '............TTTwwTTT............',
  '...........TTkkwwkkTT...........',
  '................................',
  '................................',
  '................................',
  '................................',
];

const treePalette: Record<string, string> = {
  l: '#b7f582',
  L: '#7ae062',
  G: '#3bb559',
  d: '#1f7a3e',
  w: '#f1f5f9',
  T: '#cbd5e1',
  k: '#334155',
};

// 4. Grass Tuft (UpFlow)
const grassGrid = [
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '...............ll...............',
  '..............llG...............',
  '.........ll...GGd...ll..........',
  '........lGG...GGd..GGd..........',
  '........GGd..GGGd..GGd...ll.....',
  '.....ll.GGd..GGGd.GGGd..lGG.....',
  '....lGG..GGd.GGGd.GGd...GGd.....',
  '....GGd..GGd.GGGd.GGd..GGGd.....',
  '....GGd..GGGdGGGdGGGG..GGd......',
  '.....GGd.GGGGGGGGGGGG.GGGd......',
  '.....GGd.GGGGGGGGGGGG.GGd.......',
  '......GGGGGGGGGGGGGGGGGGd.......',
  '......dGGGGGGGGGGGGGGGGdd.......',
  '.......dGGGGGGGGGGGGGGdd........',
  '........ddddGGGGGGGGddd.........',
  '........dddddGGGGGGdddd.........',
  '.........ddddddddddddd..........',
  '................................',
  '................................',
  '................................',
  '................................',
];

const grassPalette: Record<string, string> = {
  l: '#9af596',
  G: '#3bc977',
  d: '#197b49',
};

// 5. Banner / Flag (LeftFlow — anchored at pole on the left)
const flagGrid = [
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '......YY........................',
  '......PP........................',
  '......PPRRRRRRRRRRRRRRRR........',
  '......PPRRRRRRrrRRRRRRRRR.......',
  '......PPRRRRrrYYrrRRRRRrr.......',
  '......PPRRRrYYYYYYrRRRrr........',
  '......PPRRRRrrYYrrRRRrr.........',
  '......PPRRRRRRrrRRRRRrr.........',
  '......PPRRRRRRRRRRRRRRrr........',
  '......PPddddddddddddddddd.......',
  '......PPdddddddddddddddd........',
  '......PP........................',
  '......PP........................',
  '......PP........................',
  '......PP........................',
  '......PP........................',
  '......PP........................',
  '......PP........................',
  '......PP........................',
  '......PP........................',
  '.....PPPP.......................',
  '....PPPPPP......................',
  '................................',
  '................................',
  '................................',
  '................................',
];

const flagPalette: Record<string, string> = {
  Y: '#fde68a',
  P: '#94a3b8',
  R: '#e05263',
  r: '#f4828f',
  d: '#9f2a3c',
};

export const SPRITE_PRESETS: SpriteData[] = [
  addOutline(
    buildSpriteFromGrid(
      'daisy',
      'Daisy',
      'Standing flower anchored at the bottom (UpFlow)',
      'up',
      0.875,
      daisyGrid,
      daisyPalette
    )
  ),
  addOutline(
    buildSpriteFromGrid(
      'vine',
      'Hanging Vine',
      'Overhead vine anchored at the top (DownFlow)',
      'down',
      0.1,
      vineGrid,
      vinePalette
    )
  ),
  addOutline(
    buildSpriteFromGrid(
      'tree',
      'Birch Tree',
      'Tree with locked trunk base (UpFlow)',
      'up',
      0.875,
      treeGrid,
      treePalette
    )
  ),
  addOutline(
    buildSpriteFromGrid(
      'grass',
      'Grass Tuft',
      'Meadow grass clump anchored at ground level (UpFlow)',
      'up',
      0.875,
      grassGrid,
      grassPalette
    )
  ),
  addOutline(
    buildSpriteFromGrid(
      'flag',
      'Banner',
      'Cloth banner anchored to the pole on the left (LeftFlow)',
      'left',
      0.22,
      flagGrid,
      flagPalette
    )
  ),
];

export function loadImageFileToSprite(file: File): Promise<SpriteData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 64;
        let width = img.naturalWidth;
        let height = img.naturalHeight;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.max(8, Math.round(width * scale));
          height = Math.max(8, Math.round(height * scale));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not initialize canvas context'));
          return;
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);

        resolve({
          id: `custom-${Date.now()}`,
          name: file.name.replace(/\.[^.]+$/, '').slice(0, 20) || 'Sprite',
          description: `Uploaded ${width}×${height} px`,
          width,
          height,
          data: new Uint8ClampedArray(imageData.data),
          defaultDirection: 'up',
          defaultAnchor: 0.9,
        });
      };
      img.onerror = () => reject(new Error('Could not decode image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Error reading file'));
    reader.readAsDataURL(file);
  });
}
