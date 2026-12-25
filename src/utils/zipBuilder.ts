export interface ZipEntry {
  name: string;
  content: string | Uint8Array;
}

// Standard IEEE 802.3 CRC-32 lookup table
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeU16(arr: number[], value: number) {
  arr.push(value & 0xff, (value >>> 8) & 0xff);
}

function writeU32(arr: number[], value: number) {
  arr.push(
    value & 0xff,
    (value >>> 8) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 24) & 0xff
  );
}

function pushBytes(arr: number[], bytes: Uint8Array) {
  for (let i = 0; i < bytes.length; i++) {
    arr.push(bytes[i]);
  }
}

/**
 * Builds a valid ZIP archive using STORE (uncompressed, method 0).
 * Used to package `.aseprite-extension` files directly in the browser with zero dependencies.
 */
export function buildZipBlob(entries: ZipEntry[]): Blob {
  const encoder = new TextEncoder();
  const body: number[] = [];
  const centralDir: number[] = [];

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes =
      typeof entry.content === 'string' ? encoder.encode(entry.content) : entry.content;
    const crc = crc32(dataBytes);
    const localHeaderOffset = body.length;

    // Local file header
    writeU32(body, 0x04034b50); // signature
    writeU16(body, 20); // version needed to extract (2.0)
    writeU16(body, 0x0800); // UTF-8 filename flag
    writeU16(body, 0); // compression method: STORE
    writeU16(body, 0); // mod time
    writeU16(body, 0x5421); // mod date
    writeU32(body, crc);
    writeU32(body, dataBytes.length); // compressed size
    writeU32(body, dataBytes.length); // uncompressed size
    writeU16(body, nameBytes.length);
    writeU16(body, 0); // extra field length
    pushBytes(body, nameBytes);
    pushBytes(body, dataBytes);

    // Central directory header
    writeU32(centralDir, 0x02014b50); // signature
    writeU16(centralDir, 20); // version made by
    writeU16(centralDir, 20); // version needed to extract
    writeU16(centralDir, 0x0800); // UTF-8 filename flag
    writeU16(centralDir, 0); // compression method: STORE
    writeU16(centralDir, 0); // mod time
    writeU16(centralDir, 0x5421); // mod date
    writeU32(centralDir, crc);
    writeU32(centralDir, dataBytes.length);
    writeU32(centralDir, dataBytes.length);
    writeU16(centralDir, nameBytes.length);
    writeU16(centralDir, 0); // extra field length
    writeU16(centralDir, 0); // file comment length
    writeU16(centralDir, 0); // disk number start
    writeU16(centralDir, 0); // internal file attributes
    writeU32(centralDir, 0); // external file attributes
    writeU32(centralDir, localHeaderOffset);
    pushBytes(centralDir, nameBytes);
  }

  const centralDirOffset = body.length;
  const eocd: number[] = [];
  writeU32(eocd, 0x06054b50); // End of central directory signature
  writeU16(eocd, 0); // disk number
  writeU16(eocd, 0); // disk with central dir
  writeU16(eocd, entries.length);
  writeU16(eocd, entries.length);
  writeU32(eocd, centralDir.length);
  writeU32(eocd, centralDirOffset);
  writeU16(eocd, 0); // comment length

  const total = new Uint8Array(body.length + centralDir.length + eocd.length);
  total.set(body, 0);
  total.set(centralDir, body.length);
  total.set(eocd, body.length + centralDir.length);

  return new Blob([total], { type: 'application/zip' });
}
