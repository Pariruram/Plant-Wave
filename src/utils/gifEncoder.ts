import type { TimelineFrame } from '../types';

function writeString(buf: number[], str: string) {
  for (let i = 0; i < str.length; i++) {
    buf.push(str.charCodeAt(i) & 0xff);
  }
}

function writeShort(buf: number[], val: number) {
  buf.push(val & 0xff);
  buf.push((val >> 8) & 0xff);
}

function lzwEncode(indices: Uint8Array, minCodeSize: number): number[] {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  const maxCode = 4096;

  let dict = new Map<string, number>();
  const resetDict = () => {
    dict = new Map<string, number>();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  const output: number[] = [];
  let bitBuffer = 0;
  let bitCount = 0;

  const writeBits = (code: number, size: number) => {
    bitBuffer |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      output.push(bitBuffer & 0xff);
      bitBuffer >>= 8;
      bitCount -= 8;
    }
  };

  resetDict();
  writeBits(clearCode, codeSize);

  let prefix = String(indices[0]);
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const combined = `${prefix},${k}`;
    if (dict.has(combined)) {
      prefix = combined;
    } else {
      const prefixCode = prefix.includes(',') ? (dict.get(prefix) ?? 0) : Number(prefix);
      writeBits(prefixCode, codeSize);

      if (nextCode < maxCode) {
        dict.set(combined, nextCode++);
        if (nextCode > 1 << codeSize && codeSize < 12) {
          codeSize++;
        }
      } else {
        writeBits(clearCode, codeSize);
        resetDict();
      }
      prefix = String(k);
    }
  }

  const finalCode = prefix.includes(',') ? (dict.get(prefix) ?? 0) : Number(prefix);
  writeBits(finalCode, codeSize);
  writeBits(eoiCode, codeSize);

  if (bitCount > 0) {
    output.push(bitBuffer & 0xff);
  }

  return output;
}

/**
 * Pure TypeScript GIF89a encoder optimized for crisp pixel-art sprites with transparency.
 * Uses up to 255 exact colors + index 255 for transparency (or nearest color quantization
 * if an uploaded image exceeds 255 unique opaque colors).
 */
export function encodeAnimatedGif(
  frames: TimelineFrame[],
  srcWidth: number,
  srcHeight: number,
  fps: number,
  scale = 4,
  bgColorHex: string | null = '#1f242c'
): Blob {
  const width = srcWidth * scale;
  const height = srcHeight * scale;
  const delayCs = Math.max(2, Math.round(100 / Math.max(1, fps)));

  // Build global palette
  const colorToIndex = new Map<number, number>();
  const palette: Array<[number, number, number]> = [];
  const transparentIdx = 255;

  const getBgRgb = (): [number, number, number] | null => {
    if (!bgColorHex) return null;
    const h = bgColorHex.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  };

  const bgRgb = getBgRgb();
  const addColor = (r: number, g: number, b: number): number => {
    // Quantize gently only if palette is nearly full
    const key = (r << 16) | (g << 8) | b;
    const existing = colorToIndex.get(key);
    if (existing !== undefined) return existing;
    if (palette.length < 255) {
      const idx = palette.length;
      palette.push([r, g, b]);
      colorToIndex.set(key, idx);
      return idx;
    }
    // Nearest neighbor fallback
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < palette.length; i++) {
      const [pr, pg, pb] = palette[i];
      const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  if (bgRgb) {
    addColor(bgRgb[0], bgRgb[1], bgRgb[2]);
  }

  for (const frame of frames) {
    const d = frame.imageData.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      addColor(d[i], d[i + 1], d[i + 2]);
    }
  }

  // Pad palette to 256 colors (8-bit table)
  while (palette.length < 256) {
    palette.push([0, 0, 0]);
  }

  const out: number[] = [];

  // Header
  writeString(out, 'GIF89a');

  // Logical Screen Descriptor
  writeShort(out, width);
  writeShort(out, height);
  out.push(0xf7); // GCT flag=1, color res=7, sort=0, size=7 (256 colors)
  out.push(0x00); // background color index
  out.push(0x00); // pixel aspect ratio

  // Global Color Table
  for (let i = 0; i < 256; i++) {
    out.push(palette[i][0], palette[i][1], palette[i][2]);
  }

  // Netscape Looping Application Extension
  out.push(0x21, 0xff, 0x0b);
  writeString(out, 'NETSCAPE2.0');
  out.push(0x03, 0x01);
  writeShort(out, 0); // loop forever
  out.push(0x00);

  for (const frame of frames) {
    // Graphic Control Extension
    out.push(0x21, 0xf9, 0x04);
    const hasTransparency = !bgRgb;
    out.push(hasTransparency ? 0x09 : 0x04); // dispose=2 (restore bg) if transparent
    writeShort(out, delayCs);
    out.push(hasTransparency ? transparentIdx : 0x00);
    out.push(0x00);

    // Image Descriptor
    out.push(0x2c);
    writeShort(out, 0);
    writeShort(out, 0);
    writeShort(out, width);
    writeShort(out, height);
    out.push(0x00);

    // Pixel indices upscaled with nearest neighbor
    const indices = new Uint8Array(width * height);
    const d = frame.imageData.data;
    const bgIndex = bgRgb ? addColor(bgRgb[0], bgRgb[1], bgRgb[2]) : transparentIdx;

    for (let sy = 0; sy < srcHeight; sy++) {
      for (let sx = 0; sx < srcWidth; sx++) {
        const sIdx = (sy * srcWidth + sx) * 4;
        const idx = d[sIdx + 3] < 128 ? bgIndex : addColor(d[sIdx], d[sIdx + 1], d[sIdx + 2]);
        for (let oy = 0; oy < scale; oy++) {
          const rowOff = (sy * scale + oy) * width + sx * scale;
          for (let ox = 0; ox < scale; ox++) {
            indices[rowOff + ox] = idx;
          }
        }
      }
    }

    const minCodeSize = 8;
    out.push(minCodeSize);
    const encoded = lzwEncode(indices, minCodeSize);

    // Sub-blocks (max 255 bytes each)
    let pos = 0;
    while (pos < encoded.length) {
      const chunkLen = Math.min(255, encoded.length - pos);
      out.push(chunkLen);
      for (let j = 0; j < chunkLen; j++) {
        out.push(encoded[pos + j]);
      }
      pos += chunkLen;
    }
    out.push(0x00); // block terminator
  }

  // Trailer
  out.push(0x3b);

  return new Blob([new Uint8Array(out)], { type: 'image/gif' });
}
