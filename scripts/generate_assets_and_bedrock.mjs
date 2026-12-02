import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = "D:/Modminecraft-bedrock-Java";
const DIST_BEDROCK = path.join(ROOT, "dist", "bedrock");
const BEDROCK_DIR = path.join(ROOT, "bedrock-addon");
const RP_DIR = path.join(BEDROCK_DIR, "resource_pack");
const BP_DIR = path.join(BEDROCK_DIR, "behavior_pack");
const JAVA_COMMON_RES = path.join(ROOT, "java-mod", "common", "src", "main", "resources");
const JAVA_263_RES = path.join(ROOT, "java-mod-26.3", "src", "main", "resources");
const JAVA_120_RES = path.join(ROOT, "java-mod-1.20.1", "common", "src", "main", "resources");

const JAR_263 = "C:/Users/dekde/.gradle/caches/fabric-loom/minecraftMaven/net/minecraft/minecraft-merged-deobf/26.3/minecraft-merged-deobf-26.3.jar";
const JAR_120 = "C:/Users/dekde/.gradle/caches/fabric-loom/minecraftMaven/net/minecraft/minecraft-merged/1.20.1-loom.mappings.1_20_1.layered+hash.2198-v2/minecraft-merged-1.20.1-loom.mappings.1_20_1.layered+hash.2198-v2.jar";

// Deterministic UUIDs so RP <-> BP dependencies match cleanly across rebuilds
const RP_HEADER_UUID = "9b2a8f40-4d8e-4c11-9a10-202600000001";
const RP_MODULE_UUID = "9b2a8f40-4d8e-4c11-9a10-202600000002";
const BP_HEADER_UUID = "9b2a8f40-4d8e-4c11-9a10-202600000003";
const BP_DATA_UUID   = "9b2a8f40-4d8e-4c11-9a10-202600000004";
const BP_SCRIPT_UUID = "9b2a8f40-4d8e-4c11-9a10-202600000005";

// ============================================================================
// 1. CRC32, ZIP Reader/Writer, & PNG RGBA Encoder/Decoder
// ============================================================================
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([lenBuf, combined, crcBuf]);
}

function encodePngRGBA(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * stride, y * stride + stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0))
  ]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
}

function decodePngRGBA(buf) {
  let pos = 8;
  let w = 0, h = 0, bd = 0, ct = 0;
  let plte = null, trns = null;
  const idats = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      bd = data[8];
      ct = data[9];
    } else if (type === "PLTE") {
      plte = data;
    } else if (type === "tRNS") {
      trns = data;
    } else if (type === "IDAT") {
      idats.push(data);
    } else if (type === "IEND") {
      break;
    }
    pos += 12 + len;
  }

  const raw = zlib.inflateSync(Buffer.concat(idats));
  const spp = ct === 0 ? 1 : ct === 2 ? 3 : ct === 3 ? 1 : ct === 4 ? 2 : 4;
  const bpp = Math.max(1, Math.ceil((bd * spp) / 8));
  const scanLen = Math.ceil((w * bd * spp) / 8);
  const unfilt = Buffer.alloc(scanLen * h);

  for (let y = 0; y < h; y++) {
    const filter = raw[y * (scanLen + 1)];
    const rowIn = y * (scanLen + 1) + 1;
    const rowOut = y * scanLen;
    const prevOut = (y - 1) * scanLen;
    for (let i = 0; i < scanLen; i++) {
      const x = raw[rowIn + i];
      const a = i >= bpp ? unfilt[rowOut + i - bpp] : 0;
      const b = y > 0 ? unfilt[prevOut + i] : 0;
      const c = (y > 0 && i >= bpp) ? unfilt[prevOut + i - bpp] : 0;
      let val = x;
      if (filter === 1) val = (x + a) & 0xff;
      else if (filter === 2) val = (x + b) & 0xff;
      else if (filter === 3) val = (x + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (x + paethPredictor(a, b, c)) & 0xff;
      unfilt[rowOut + i] = val;
    }
  }

  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    const rowStart = y * scanLen;
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 255;
      if (ct === 3) {
        let idx = 0;
        if (bd === 8) idx = unfilt[rowStart + x];
        else if (bd === 4) idx = (unfilt[rowStart + (x >> 1)] >> ((1 - (x & 1)) * 4)) & 0xf;
        else if (bd === 2) idx = (unfilt[rowStart + (x >> 2)] >> ((3 - (x & 3)) * 2)) & 0x3;
        else if (bd === 1) idx = (unfilt[rowStart + (x >> 3)] >> (7 - (x & 7))) & 0x1;
        r = plte[idx * 3];
        g = plte[idx * 3 + 1];
        b = plte[idx * 3 + 2];
        a = (trns && idx < trns.length) ? trns[idx] : 255;
      } else if (ct === 6 && bd === 8) {
        const o = rowStart + x * 4;
        r = unfilt[o]; g = unfilt[o + 1]; b = unfilt[o + 2]; a = unfilt[o + 3];
      } else if (ct === 2 && bd === 8) {
        const o = rowStart + x * 3;
        r = unfilt[o]; g = unfilt[o + 1]; b = unfilt[o + 2];
      } else if (ct === 0 && bd === 8) {
        r = g = b = unfilt[rowStart + x];
      } else if (ct === 4 && bd === 8) {
        const o = rowStart + x * 2;
        r = g = b = unfilt[o]; a = unfilt[o + 1];
      }
      const di = (y * w + x) * 4;
      rgba[di] = r; rgba[di + 1] = g; rgba[di + 2] = b; rgba[di + 3] = a;
    }
  }
  return { w, h, data: rgba };
}

function readZipEntriesFromFile(zipPath, prefixFilter = "") {
  const b = fs.readFileSync(zipPath);
  let e = b.length - 22;
  while (e >= Math.max(0, b.length - 65558) && b.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error(`Invalid ZIP: ${zipPath}`);
  const cnt = b.readUInt16LE(e + 10);
  let ptr = b.readUInt32LE(e + 16);
  const out = new Map();
  for (let i = 0; i < cnt; i++) {
    const method = b.readUInt16LE(ptr + 10);
    const compSize = b.readUInt32LE(ptr + 20);
    const nameLen = b.readUInt16LE(ptr + 28);
    const extraLen = b.readUInt16LE(ptr + 30);
    const commentLen = b.readUInt16LE(ptr + 32);
    const loc = b.readUInt32LE(ptr + 42);
    const name = b.toString("utf8", ptr + 46, ptr + 46 + nameLen);
    if (!prefixFilter || name.startsWith(prefixFilter)) {
      const ln = b.readUInt16LE(loc + 26);
      const le = b.readUInt16LE(loc + 28);
      const cs = loc + 30 + ln + le;
      const comp = b.subarray(cs, cs + compSize);
      const data = method === 0 ? Buffer.from(comp) : zlib.inflateRawSync(comp);
      out.set(name, data);
    }
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

function createCanvas(w, h) {
  return { w, h, data: Buffer.alloc(w * h * 4, 0) };
}

function hexToRgba(hex, alphaOverride = null) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const a = alphaOverride !== null ? alphaOverride : (clean.length >= 8 ? parseInt(clean.slice(6, 8), 16) : 255);
  return [r, g, b, a];
}

function mixRgba(c1, c2, t, alphaOverride = null) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(c1[0] + (c2[0] - c1[0]) * k),
    Math.round(c1[1] + (c2[1] - c1[1]) * k),
    Math.round(c1[2] + (c2[2] - c1[2]) * k),
    alphaOverride !== null ? alphaOverride : Math.round(c1[3] + (c2[3] - c1[3]) * k)
  ];
}

function setPixel(c, x, y, rgba) {
  if (x < 0 || y < 0 || x >= c.w || y >= c.h) return;
  const i = (y * c.w + x) * 4;
  const srcA = rgba[3] / 255;
  if (srcA <= 0) return;
  if (srcA >= 0.999 || c.data[i + 3] === 0) {
    c.data[i] = rgba[0];
    c.data[i + 1] = rgba[1];
    c.data[i + 2] = rgba[2];
    c.data[i + 3] = rgba[3];
    return;
  }
  const dstA = c.data[i + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  c.data[i] = Math.round((rgba[0] * srcA + c.data[i] * dstA * (1 - srcA)) / outA);
  c.data[i + 1] = Math.round((rgba[1] * srcA + c.data[i + 1] * dstA * (1 - srcA)) / outA);
  c.data[i + 2] = Math.round((rgba[2] * srcA + c.data[i + 2] * dstA * (1 - srcA)) / outA);
  c.data[i + 3] = Math.round(outA * 255);
}

function fillRect(c, x, y, w, h, rgba) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      setPixel(c, xx, yy, rgba);
    }
  }
}

function strokeRect(c, x, y, w, h, thickness, rgba) {
  fillRect(c, x, y, w, thickness, rgba);
  fillRect(c, x, y + h - thickness, w, thickness, rgba);
  fillRect(c, x, y, thickness, h, rgba);
  fillRect(c, x + w - thickness, y, thickness, h, rgba);
}

function fillCircle(c, cx, cy, r, rgba) {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) setPixel(c, x, y, rgba);
    }
  }
}

function strokeCircle(c, cx, cy, r, thickness, rgba) {
  const rOuter2 = r * r;
  const rInner = Math.max(0, r - thickness);
  const rInner2 = rInner * rInner;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 <= rOuter2 && d2 >= rInner2) setPixel(c, x, y, rgba);
    }
  }
}

function blitRegion(dst, src, dx, dy, sx = 0, sy = 0, sw = src.w, sh = src.h) {
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const si = ((sy + y) * src.w + (sx + x)) * 4;
      const a = src.data[si + 3];
      if (a > 0) {
        const di = ((dy + y) * dst.w + (dx + x)) * 4;
        dst.data[di] = src.data[si];
        dst.data[di + 1] = src.data[si + 1];
        dst.data[di + 2] = src.data[si + 2];
        dst.data[di + 3] = a;
      }
    }
  }
}

function writeZipFromFiles(entries, outZipPath) {
  fs.mkdirSync(path.dirname(outZipPath), { recursive: true });
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  const dosTime = (12 << 11) | (0 << 5) | 0;
  const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 2;

  for (const entry of entries) {
    const posixName = entry.name.replace(/\\/g, "/").replace(/^\/+/, "");
    const nameBuf = Buffer.from(posixName, "utf8");
    const rawData = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, "utf8");
    const crc = crc32(rawData);
    const compressed = zlib.deflateRawSync(rawData, { level: 9 });
    const useStore = compressed.length >= rawData.length;
    const payload = useStore ? rawData : compressed;
    const method = useStore ? 0 : 8;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.writeFileSync(outZipPath, Buffer.concat([...localParts, centralDirBuf, eocd]));
}

function collectFilesFromDir(baseDir, prefix = "") {
  const entries = [];
  for (const item of fs.readdirSync(baseDir, { withFileTypes: true })) {
    const full = path.join(baseDir, item.name);
    const rel = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.isDirectory()) {
      entries.push(...collectFilesFromDir(full, rel));
    } else {
      entries.push({ name: rel, data: fs.readFileSync(full) });
    }
  }
  return entries;
}

function writeUtf8NoBom(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, typeof content === "string" ? content : JSON.stringify(content, null, 2), { encoding: "utf8" });
}

function writePng(filePath, canvas) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, encodePngRGBA(canvas.w, canvas.h, canvas.data));
}

// ============================================================================
// 2. Shared 6 Theme Definitions
// ============================================================================
const THEMES = {
  CYBER_NEON: {
    id: "CYBER_NEON",
    packSlug: "CyberNeon",
    label: "Neon Strike",
    panelBg: "#0E1528",
    panelInner: "#141F38",
    borderPrimary: "#00F0FF",
    borderSecondary: "#FFB800",
    slotBg: "#0A1020",
    slotBorder: "#2D5E8C",
    slotHover: "#00F0FF66",
    activeSlot: "#FFB800",
    buttonBg: "#152342",
    buttonHover: "#1D3663",
    buttonPressed: "#0B1326",
    textPrimary: [0.92, 0.97, 1.0],
    textAccent: [0.0, 0.94, 1.0],
    textTitle: [1.0, 0.72, 0.0],
    accentRgb: [0.0, 0.94, 1.0],
    bgRgb: [0.055, 0.082, 0.157],
    corners: "esports"
  },
  DARK_GLASS: {
    id: "DARK_GLASS",
    packSlug: "DarkGlass",
    label: "Obsidian Glass Minimal",
    panelBg: "#12151C",
    panelInner: "#1A1F2B",
    borderPrimary: "#D8E2F0",
    borderSecondary: "#7A8CA8",
    slotBg: "#0B0E14",
    slotBorder: "#4A566B",
    slotHover: "#B5D8FF55",
    activeSlot: "#E6F0FF",
    buttonBg: "#1B202B",
    buttonHover: "#283042",
    buttonPressed: "#0F1218",
    textPrimary: [0.93, 0.95, 0.98],
    textAccent: [0.72, 0.85, 1.0],
    textTitle: [0.95, 0.97, 1.0],
    accentRgb: [0.85, 0.89, 0.94],
    bgRgb: [0.07, 0.08, 0.11],
    corners: "minimal"
  },
  CRIMSON_FIRE: {
    id: "CRIMSON_FIRE",
    packSlug: "CrimsonFire",
    label: "Crimson Blaze",
    panelBg: "#1C0C10",
    panelInner: "#291117",
    borderPrimary: "#FF3B30",
    borderSecondary: "#FF9500",
    slotBg: "#12070A",
    slotBorder: "#8A242D",
    slotHover: "#FF6A3366",
    activeSlot: "#FF9500",
    buttonBg: "#2E1218",
    buttonHover: "#4D1B24",
    buttonPressed: "#17080B",
    textPrimary: [1.0, 0.94, 0.92],
    textAccent: [1.0, 0.58, 0.0],
    textTitle: [1.0, 0.35, 0.25],
    accentRgb: [1.0, 0.23, 0.19],
    bgRgb: [0.11, 0.047, 0.063],
    corners: "esports"
  },
  ROYAL_GOLD: {
    id: "ROYAL_GOLD",
    packSlug: "RoyalGold",
    label: "Royal Fantasy RPG",
    panelBg: "#1E1610",
    panelInner: "#2B1F16",
    borderPrimary: "#F5C542",
    borderSecondary: "#A87825",
    slotBg: "#120C08",
    slotBorder: "#8C6426",
    slotHover: "#F5C54255",
    activeSlot: "#FFE066",
    buttonBg: "#2E2116",
    buttonHover: "#453220",
    buttonPressed: "#17100A",
    textPrimary: [0.98, 0.94, 0.85],
    textAccent: [0.96, 0.77, 0.26],
    textTitle: [1.0, 0.86, 0.42],
    accentRgb: [0.96, 0.77, 0.26],
    bgRgb: [0.118, 0.086, 0.063],
    corners: "gems"
  },
  SAKURA_PASTEL: {
    id: "SAKURA_PASTEL",
    packSlug: "SakuraPastel",
    label: "Sakura Blossom",
    panelBg: "#2A1826",
    panelInner: "#382133",
    borderPrimary: "#FF85B3",
    borderSecondary: "#FFF0F6",
    slotBg: "#1C0F1A",
    slotBorder: "#9E527B",
    slotHover: "#FF9EC466",
    activeSlot: "#FFB8D5",
    buttonBg: "#3D2237",
    buttonHover: "#57304F",
    buttonPressed: "#21111E",
    textPrimary: [1.0, 0.95, 0.97],
    textAccent: [1.0, 0.52, 0.70],
    textTitle: [1.0, 0.78, 0.88],
    accentRgb: [1.0, 0.52, 0.70],
    bgRgb: [0.165, 0.094, 0.149],
    corners: "sakura"
  },
  VANILLA_CLASSIC: {
    id: "VANILLA_CLASSIC",
    packSlug: "VanillaClassic",
    label: "Vanilla Classic",
    panelBg: "#C6C6C6",
    panelInner: "#C6C6C6",
    borderPrimary: "#FFFFFF",
    borderSecondary: "#555555",
    slotBg: "#8B8B8B",
    slotBorder: "#373737",
    slotHover: "#FFFFFF66",
    activeSlot: "#FFFFFF",
    buttonBg: "#7E7E7E",
    buttonHover: "#959EE3",
    buttonPressed: "#555555",
    textPrimary: [0.25, 0.25, 0.25],
    textAccent: [1.0, 1.0, 0.65],
    textTitle: [0.25, 0.25, 0.25],
    accentRgb: [1.0, 1.0, 1.0],
    bgRgb: [0.77, 0.77, 0.77],
    corners: "vanilla"
  }
};

// ============================================================================
// 3. Procedural & Pixel-Exact Texture Generators
// ============================================================================
function generateModIcon(size = 256) {
  const c = createCanvas(size, size);
  const bg = hexToRgba("#0B1120");
  const inner = hexToRgba("#141F38");
  const cyan = hexToRgba("#00F0FF");
  const gold = hexToRgba("#FFB800");
  const white = hexToRgba("#F2F7FF");
  const darkRing = hexToRgba("#080D18");

  fillRect(c, 0, 0, size, size, bg);
  fillRect(c, 12, 12, size - 24, size - 24, inner);
  strokeRect(c, 12, 12, size - 24, size - 24, 6, cyan);

  const b = 38;
  const t = 8;
  fillRect(c, 8, 8, b, t, gold);
  fillRect(c, 8, 8, t, b, gold);
  fillRect(c, size - 8 - b, 8, b, t, gold);
  fillRect(c, size - 8 - t, 8, t, b, gold);
  fillRect(c, 8, size - 8 - t, b, t, gold);
  fillRect(c, 8, size - 8 - b, t, b, gold);
  fillRect(c, size - 8 - b, size - 8 - t, b, t, gold);
  fillRect(c, size - 8 - t, size - 8 - b, t, b, gold);

  const cx = size / 2;
  const cy = size / 2 - 14;
  fillCircle(c, cx, cy, 56, darkRing);
  strokeCircle(c, cx, cy, 56, 7, cyan);
  strokeCircle(c, cx, cy, 38, 4, gold);
  fillCircle(c, cx, cy, 10, gold);

  fillRect(c, cx - 3, cy - 72, 6, 22, white);
  fillRect(c, cx - 3, cy + 50, 6, 22, white);
  fillRect(c, cx - 72, cy - 3, 22, 6, white);
  fillRect(c, cx + 50, cy - 3, 22, 6, white);

  const barW = 168;
  const barX = (size - barW) / 2;
  const barY = size - 54;
  fillRect(c, barX, barY, barW, 24, darkRing);
  strokeRect(c, barX, barY, barW, 24, 3, cyan);
  for (let i = 0; i < 6; i++) {
    const sx = barX + 6 + i * 26;
    strokeRect(c, sx, barY + 4, 22, 16, 2, i === 2 ? gold : hexToRgba("#2D4F7A"));
  }
  return c;
}

function drawPanelNineSlice(theme, w = 16, h = 16, opaque = true, thin = false) {
  const c = createCanvas(w, h);
  const bgAlpha = opaque ? 245 : 210;
  const bg = hexToRgba(theme.panelBg, bgAlpha);
  const inner = hexToRgba(theme.panelInner, bgAlpha);
  const b1 = hexToRgba(theme.borderPrimary);
  const b2 = hexToRgba(theme.borderSecondary);

  if (theme.id === "VANILLA_CLASSIC") {
    fillRect(c, 0, 0, w, h, hexToRgba("#C6C6C6", opaque ? 255 : 230));
    fillRect(c, 0, 0, w - 1, 2, hexToRgba("#FFFFFF"));
    fillRect(c, 0, 0, 2, h - 1, hexToRgba("#FFFFFF"));
    fillRect(c, 2, h - 2, w - 2, 2, hexToRgba("#555555"));
    fillRect(c, w - 2, 2, 2, h - 2, hexToRgba("#555555"));
    strokeRect(c, 0, 0, w, h, 1, hexToRgba("#000000"));
    return c;
  }

  fillRect(c, 1, 1, w - 2, h - 2, bg);
  if (w > 8 && h > 8) {
    fillRect(c, 3, 3, w - 6, h - 6, inner);
  }
  strokeRect(c, 0, 0, w, h, 1, hexToRgba("#04070D", 235));
  strokeRect(c, 1, 1, w - 2, h - 2, 1, b1);
  if (!thin && w >= 12 && h >= 12) {
    strokeRect(c, 2, 2, w - 4, h - 4, 1, hexToRgba(theme.borderSecondary, 150));
    const cs = w >= 24 ? 3 : 2;
    fillRect(c, 1, 1, cs, cs, b2);
    fillRect(c, w - 1 - cs, 1, cs, cs, b2);
    fillRect(c, 1, h - 1 - cs, cs, cs, b2);
    fillRect(c, w - 1 - cs, h - 1 - cs, cs, cs, b2);
  }
  return c;
}

function drawSlotTexture(theme, variant = "normal") {
  const c = createCanvas(18, 18);
  let bgHex = theme.slotBg;
  let borderHex = theme.slotBorder;
  if (variant === "invert") bgHex = theme.panelInner;
  else if (variant === "dark") bgHex = theme.panelBg;
  else if (variant === "red") borderHex = "#FF3B30";
  else if (variant === "light_btn") {
    bgHex = theme.buttonBg;
    borderHex = theme.borderPrimary;
  } else if (variant === "dark_btn") {
    bgHex = theme.panelBg;
    borderHex = theme.slotBorder;
  } else if (variant === "selected") {
    bgHex = theme.buttonHover;
    borderHex = theme.borderSecondary;
  }

  const bg = hexToRgba(bgHex, 240);
  const border = hexToRgba(borderHex);
  const accent = hexToRgba(theme.borderPrimary, 175);
  fillRect(c, 0, 0, 18, 18, bg);
  strokeRect(c, 0, 0, 18, 18, 1, border);
  fillRect(c, 1, 1, 16, 1, hexToRgba("#000000", 125));
  fillRect(c, 1, 1, 1, 16, hexToRgba("#000000", 125));
  fillRect(c, 1, 16, 16, 1, hexToRgba(theme.borderPrimary, 75));
  fillRect(c, 16, 1, 1, 16, hexToRgba(theme.borderPrimary, 75));
  if (theme.id !== "VANILLA_CLASSIC") {
    setPixel(c, 1, 1, accent);
    setPixel(c, 16, 1, accent);
    setPixel(c, 1, 16, accent);
    setPixel(c, 16, 16, accent);
  }
  return c;
}

function drawHighlightSlot(theme) {
  const c = createCanvas(18, 18);
  fillRect(c, 1, 1, 16, 16, hexToRgba(theme.slotHover));
  strokeRect(c, 0, 0, 18, 18, 1, hexToRgba(theme.borderPrimary));
  strokeRect(c, 1, 1, 16, 16, 1, hexToRgba(theme.borderSecondary, 180));
  return c;
}

function drawHotbarSlot(theme) {
  const c = createCanvas(20, 22);
  fillRect(c, 0, 0, 20, 22, hexToRgba(theme.panelBg, 228));
  fillRect(c, 0, 0, 20, 1, hexToRgba("#04070D", 230));
  fillRect(c, 0, 21, 20, 1, hexToRgba("#04070D", 230));
  fillRect(c, 0, 1, 20, 1, hexToRgba(theme.borderPrimary, 235));
  fillRect(c, 0, 20, 20, 1, hexToRgba(theme.borderSecondary, 215));
  strokeRect(c, 1, 2, 18, 18, 1, hexToRgba(theme.slotBorder, 195));
  fillRect(c, 2, 3, 16, 16, hexToRgba(theme.slotBg, 185));
  return c;
}

function drawHotbarCap(theme, left) {
  const c = createCanvas(1, 22);
  fillRect(c, 0, 0, 1, 22, hexToRgba("#04070D", 240));
  fillRect(c, 0, 1, 1, 20, hexToRgba(theme.borderPrimary, 255));
  if (!left) {
    setPixel(c, 0, 20, hexToRgba(theme.borderSecondary, 240));
  }
  return c;
}

function drawSelectedHotbarSlot(theme, height = 24) {
  const c = createCanvas(24, height);
  const col = hexToRgba(theme.activeSlot);
  const glow = hexToRgba(theme.borderPrimary, 190);
  fillRect(c, 2, 2, 20, height - 4, hexToRgba(theme.borderPrimary, 45));
  strokeRect(c, 0, 0, 24, height, 1, glow);
  strokeRect(c, 1, 1, 22, height - 2, 2, col);
  fillRect(c, 0, 0, 4, 4, col);
  fillRect(c, 20, 0, 4, 4, col);
  fillRect(c, 0, height - 4, 4, 4, col);
  fillRect(c, 20, height - 4, 4, 4, col);
  return c;
}

function drawHotbarOffhand(theme) {
  const c = createCanvas(29, 24);
  const slot = drawPanelNineSlice(theme, 22, 22, true, true);
  blitRegion(c, slot, 0, 1);
  return c;
}

function drawButtonTexture(theme, state = "normal", w = 32, h = 20) {
  const c = createCanvas(w, h);
  const bgHex = state === "hover" ? theme.buttonHover : (state === "pressed" ? theme.buttonPressed : theme.buttonBg);
  const borderHex = state === "hover" ? theme.borderSecondary : theme.borderPrimary;
  fillRect(c, 0, 0, w, h, hexToRgba(bgHex, 242));
  strokeRect(c, 0, 0, w, h, 1, hexToRgba("#04070D", 235));
  strokeRect(c, 1, 1, w - 2, h - 2, 1, hexToRgba(borderHex, state === "disabled" ? 105 : 245));
  if (state === "hover" && theme.id !== "VANILLA_CLASSIC") {
    fillRect(c, 2, 2, w - 4, 1, hexToRgba("#FFFFFF", 70));
  }
  return c;
}

function drawTabTexture(theme, front, hover, w = 16, h = 16) {
  const c = createCanvas(w, h);
  const bg = hexToRgba(front ? (hover ? theme.buttonHover : theme.panelBg) : (hover ? theme.buttonBg : theme.slotBg), 242);
  const border = hexToRgba(front ? theme.borderPrimary : (hover ? theme.borderSecondary : theme.slotBorder), 240);
  fillRect(c, 0, 0, w, h, bg);
  strokeRect(c, 0, 0, w, h, 1, hexToRgba("#04070D", 235));
  strokeRect(c, 1, 1, w - 2, h - 2, 1, border);
  if (front) {
    fillRect(c, 2, 2, w - 4, 1, hexToRgba(theme.borderSecondary, 210));
  }
  return c;
}

function drawTiledBackdrop(theme, size = 32) {
  const c = createCanvas(size, size);
  const bg = hexToRgba(theme.panelBg, 255);
  const alt = hexToRgba(theme.panelInner, 255);
  const dot = hexToRgba(theme.borderPrimary, 36);
  fillRect(c, 0, 0, size, size, bg);
  fillRect(c, 0, 0, size, 1, dot);
  fillRect(c, 0, size / 2, size, 1, alt);
  return c;
}

// ============================================================================
// 4. Write Bedrock Resource Pack + Subpacks + Behavior Pack
// ============================================================================
function writeThemeTexturesToDir(texDir, theme) {
  const ns4_16 = { nineslice_size: 4, base_size: [16, 16] };
  const ns6_32 = { nineslice_size: 6, base_size: [32, 32] };
  const ns3_18 = { nineslice_size: 3, base_size: [18, 18] };
  const ns4_btn = { nineslice_size: 4, base_size: [32, 20] };

  const opaquePanel16 = drawPanelNineSlice(theme, 16, 16, true, false);
  const opaquePanel32 = drawPanelNineSlice(theme, 32, 32, true, false);
  const hollowPanel16 = drawPanelNineSlice(theme, 16, 16, false, false);
  const thinPanel16 = drawPanelNineSlice(theme, 16, 16, false, true);

  for (const name of [
    "dialog_background_opaque",
    "dialog_background_opaque_overlap_bottom",
    "recipe_back_panel",
    "toolbar_background",
    "StoreTopBar"
  ]) {
    writePng(path.join(texDir, `${name}.png`), opaquePanel16);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns4_16);
  }

  for (const name of [
    "recipe_book_pane_bg",
    "tooltip_default_background",
    "tooltip_notification_default_background",
    "hud_tip_text_background",
    "effect_background",
    "text_label_box"
  ]) {
    writePng(path.join(texDir, `${name}.png`), opaquePanel32);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns6_32);
  }

  for (const name of [
    "dialog_background_hollow_1",
    "dialog_background_hollow_2",
    "dialog_background_hollow_3",
    "dialog_background_hollow_4",
    "dialog_background_hollow_5",
    "dialog_background_hollow_6",
    "dialog_background_hollow_7",
    "dialog_background_hollow_8"
  ]) {
    writePng(path.join(texDir, `${name}.png`), hollowPanel16);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns4_16);
  }

  writePng(path.join(texDir, "dialog_background_hollow_4_thin.png"), thinPanel16);
  writeUtf8NoBom(path.join(texDir, "dialog_background_hollow_4_thin.json"), ns4_16);

  // Pocket inventory & container tiled background (non-nineslice)
  writePng(path.join(texDir, "bg32.png"), drawTiledBackdrop(theme, 32));

  // Indents / edit boxes / player preview / enchanting panels
  const slotNormal = drawSlotTexture(theme, "normal");
  const slotInvert = drawSlotTexture(theme, "invert");
  const slotDark = drawSlotTexture(theme, "dark");
  const slotRed = drawSlotTexture(theme, "red");
  const slotLightBtn = drawSlotTexture(theme, "light_btn");
  const slotDarkBtn = drawSlotTexture(theme, "dark_btn");
  const slotSel = drawSlotTexture(theme, "selected");
  const slotHover = drawHighlightSlot(theme);

  for (const name of [
    "item_cell",
    "cell_image",
    "cell_image_normal",
    "recipe_book_item_bg",
    "slot_enabled",
    "player_preview_border",
    "default_indent",
    "edit_box_indent"
  ]) {
    writePng(path.join(texDir, `${name}.png`), slotNormal);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns3_18);
  }
  for (const name of ["cell_image_invert", "recipe_book_light_button"]) {
    writePng(path.join(texDir, `${name}.png`), slotLightBtn);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns3_18);
  }
  for (const name of ["cell_image_darkgrey", "cell_image_lock", "slot_disabled", "recipe_book_dark_button", "enchanting_dark_background"]) {
    writePng(path.join(texDir, `${name}.png`), slotDarkBtn);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns3_18);
  }
  writePng(path.join(texDir, "cell_image_red.png"), slotRed);
  writeUtf8NoBom(path.join(texDir, "cell_image_red.json"), ns3_18);

  for (const name of [
    "highlight_slot",
    "focus_border_selected",
    "pocket_ui_highlight_slot",
    "pocket_ui_highlight_selected_slot",
    "recipe_book_touch_cell_selected",
    "recipe_book_dark_button_pressed",
    "slot_enabled_hover",
    "edit_box_indent_hover",
    "enchanting_active_background"
  ]) {
    writePng(path.join(texDir, `${name}.png`), name.includes("highlight") ? slotHover : slotSel);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns3_18);
  }

  // Classic Tab chrome (Inventory / Crafting / Recipe Book tabs)
  const tabFront = drawTabTexture(theme, true, false, 16, 16);
  const tabFrontHover = drawTabTexture(theme, true, true, 16, 16);
  const tabBack = drawTabTexture(theme, false, false, 16, 16);
  const tabBackHover = drawTabTexture(theme, false, true, 16, 16);
  const tabNames = [
    "TabTopFront", "TabTopFrontLeftMost", "TabTopFrontRightMost",
    "TabLeftFront", "TabLeftFrontTopMost", "TabLeftFrontBottomMost",
    "TabRightFront", "TabRightFrontTopMost", "TabRightFrontBottomMost"
  ];
  for (const tn of tabNames) {
    const backName = tn.replace("Front", "Back");
    writePng(path.join(texDir, `${tn}.png`), tabFront);
    writeUtf8NoBom(path.join(texDir, `${tn}.json`), ns4_16);
    writePng(path.join(texDir, `${tn}Hover.png`), tabFrontHover);
    writeUtf8NoBom(path.join(texDir, `${tn}Hover.json`), ns4_16);
    writePng(path.join(texDir, `${backName}.png`), tabBack);
    writeUtf8NoBom(path.join(texDir, `${backName}.json`), ns4_16);
    writePng(path.join(texDir, `${backName}Hover.png`), tabBackHover);
    writeUtf8NoBom(path.join(texDir, `${backName}Hover.json`), ns4_16);
  }

  // Hotbar (exact vanilla Bedrock dims: 20x22 slots, 1x22 caps, 24x24 selection)
  const hbSlot = drawHotbarSlot(theme);
  for (let i = 0; i <= 8; i++) {
    writePng(path.join(texDir, `hotbar_${i}.png`), hbSlot);
  }
  writePng(path.join(texDir, "hotbar_start_cap.png"), drawHotbarCap(theme, true));
  writePng(path.join(texDir, "hotbar_end_cap.png"), drawHotbarCap(theme, false));
  writePng(path.join(texDir, "selected_hotbar_slot.png"), drawSelectedHotbarSlot(theme, 24));

  // Buttons across Settings, Inventory, Pause, Recipe Book
  const btnNorm = drawButtonTexture(theme, "normal");
  const btnHover = drawButtonTexture(theme, "hover");
  const btnPress = drawButtonTexture(theme, "pressed");
  const btnDis = drawButtonTexture(theme, "disabled");
  for (const name of [
    "button_borderless_light",
    "button_borderless_dark",
    "recipe_book_button_borderless_light",
    "NormalButtonStroke",
    "NormalButtonNoStroke"
  ]) {
    writePng(path.join(texDir, `${name}.png`), btnNorm);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns4_btn);
  }
  for (const name of [
    "button_borderless_lighthover",
    "button_borderless_darkhover",
    "recipe_book_button_borderless_lighthover"
  ]) {
    writePng(path.join(texDir, `${name}.png`), btnHover);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns4_btn);
  }
  for (const name of [
    "button_borderless_lightpressed",
    "button_borderless_darkpressed",
    "recipe_book_button_borderless_lightpressed",
    "recipe_book_button_borderless_lightpressednohover"
  ]) {
    writePng(path.join(texDir, `${name}.png`), btnPress);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns4_btn);
  }
  writePng(path.join(texDir, "disabledButtonNoBorder.png"), btnDis);
  writeUtf8NoBom(path.join(texDir, "disabledButtonNoBorder.json"), ns4_btn);
}

function buildGlobalVariables(theme, hotbarOffset, paperdollOffset) {
  if (theme.id === "VANILLA_CLASSIC") {
    return {
      "$omnihud_hotbar_offset": hotbarOffset,
      "$omnihud_paperdoll_offset": paperdollOffset
    };
  }
  const brightText = [0.96, 0.98, 1.0];
  const subtleBright = [0.88, 0.91, 0.96];
  return {
    "$title_text_color": brightText,
    "$pocket_title_text_color": brightText,
    "$body_text_color": [0.95, 0.97, 1.0],
    "$main_header_text_color": [1.0, 1.0, 1.0],
    "$sub_header_text_color": [0.95, 0.97, 1.0],
    "$generic_button_text_color": brightText,
    "$light_button_default_text_color": brightText,
    "$light_button_hover_text_color": theme.textAccent,
    "$light_button_pressed_text_color": theme.textAccent,
    "$light_button_locked_text_color": [0.68, 0.72, 0.78],
    "$dark_button_default_text_color": brightText,
    "$dark_button_hover_text_color": theme.textAccent,
    "$dark_button_pressed_text_color": theme.textAccent,
    "$dark_button_locked_text_color": [0.68, 0.72, 0.78],
    "$light_toggle_default_text_color": brightText,
    "$light_toggle_hover_text_color": theme.textAccent,
    "$light_toggle_checked_default_text_color": theme.textAccent,
    "$light_toggle_checked_hover_text_color": [1.0, 1.0, 1.0],
    "$dark_toggle_default_text_color": brightText,
    "$dark_toggle_hover_text_color": theme.textAccent,
    "$dark_toggle_checked_default_text_color": theme.textAccent,
    "$dark_toggle_checked_hover_text_color": [1.0, 1.0, 1.0],
    "$tab_checked_text_color": theme.textAccent,
    "$tab_checked_hover_text_color": [1.0, 1.0, 1.0],
    "$tab_unchecked_text_color": subtleBright,
    "$tab_unchecked_hover_text_color": [1.0, 1.0, 1.0],
    "$omnihud_hotbar_offset": hotbarOffset,
    "$omnihud_paperdoll_offset": paperdollOffset
  };
}

function generateBedrockPacks() {
  fs.rmSync(BEDROCK_DIR, { recursive: true, force: true });
  fs.mkdirSync(RP_DIR, { recursive: true });
  fs.mkdirSync(BP_DIR, { recursive: true });

  const iconCanvas = generateModIcon(256);
  writePng(path.join(RP_DIR, "pack_icon.png"), iconCanvas);
  writePng(path.join(BP_DIR, "pack_icon.png"), iconCanvas);

  // IMPORTANT: When multiple subpacks share the same memory_tier (0),
  // Bedrock automatically selects the LAST subpack in this list by default.
  // So we place Vanilla first (index 0) and Neon Strike Mobile Pro LAST so it activates immediately!
  const subpacks = [
    { folder_name: "vanilla_mobile",    name: "Vanilla Classic + Mobile HUD",      theme: THEMES.VANILLA_CLASSIC, hotbarOffset: [0, -18], paperdollOffset: [16, 18] },
    { folder_name: "sakura_pastel",     name: "Sakura Blossom + Balanced HUD",     theme: THEMES.SAKURA_PASTEL,   hotbarOffset: [0, -8],  paperdollOffset: [15, 15] },
    { folder_name: "royal_gold",        name: "Royal Fantasy + Balanced HUD",      theme: THEMES.ROYAL_GOLD,      hotbarOffset: [0, -8],  paperdollOffset: [15, 15] },
    { folder_name: "crimson_fire",      name: "Crimson Blaze + Mobile Pro HUD",    theme: THEMES.CRIMSON_FIRE,    hotbarOffset: [0, -18], paperdollOffset: [16, 18] },
    { folder_name: "dark_glass",        name: "Obsidian Glass + Balanced HUD",     theme: THEMES.DARK_GLASS,      hotbarOffset: [0, -8],  paperdollOffset: [15, 15] },
    { folder_name: "cyber_neon_pc",     name: "Neon Strike + PC Clean HUD",        theme: THEMES.CYBER_NEON,      hotbarOffset: [0, -4],  paperdollOffset: [15, 15] },
    { folder_name: "cyber_neon_claw",   name: "Neon Strike + 3-4 Finger Claw HUD", theme: THEMES.CYBER_NEON,      hotbarOffset: [0, -28], paperdollOffset: [18, 22] },
    { folder_name: "cyber_neon_mobile", name: "Neon Strike + Mobile Pro HUD",      theme: THEMES.CYBER_NEON,      hotbarOffset: [0, -18], paperdollOffset: [16, 18] }
  ];

  const rpManifest = {
    format_version: 2,
    header: {
      name: "OmniHUD Studio (1.20-26.x)",
      description: "6 Full-Game UI Themes, Custom HUD Layout & Music Support (1.20.0 - 26.x). Tap Gear icon to switch Theme & Layout.",
      uuid: RP_HEADER_UUID,
      version: [2, 2, 0],
      min_engine_version: [1, 20, 0]
    },
    modules: [
      {
        type: "resources",
        uuid: RP_MODULE_UUID,
        version: [2, 2, 0]
      }
    ],
    subpacks: subpacks.map((sp) => ({
      folder_name: sp.folder_name,
      name: sp.name,
      memory_tier: 0
    }))
  };
  writeUtf8NoBom(path.join(RP_DIR, "manifest.json"), rpManifest);

  // Root fallback textures & global variables (Neon Strike Mobile Pro)
  writeThemeTexturesToDir(path.join(RP_DIR, "textures", "ui"), THEMES.CYBER_NEON);
  writeUtf8NoBom(
    path.join(RP_DIR, "ui", "_global_variables.json"),
    buildGlobalVariables(THEMES.CYBER_NEON, [0, -18], [16, 18])
  );

  // Subpacks
  for (const sp of subpacks) {
    const spDir = path.join(RP_DIR, "subpacks", sp.folder_name);
    writeThemeTexturesToDir(path.join(spDir, "textures", "ui"), sp.theme);
    writeUtf8NoBom(
      path.join(spDir, "ui", "_global_variables.json"),
      buildGlobalVariables(sp.theme, sp.hotbarOffset, sp.paperdollOffset)
    );
  }

  writeUtf8NoBom(path.join(RP_DIR, "ui", "_ui_defs.json"), {
    ui_defs: ["ui/hud_screen.json"]
  });

  // Clean ui/hud_screen.json: only shifts Hotbar & Paperdoll cleanly without overlays or pause edits
  writeUtf8NoBom(path.join(RP_DIR, "ui", "hud_screen.json"), {
    namespace: "hud",
    centered_gui_elements_at_bottom_middle: {
      offset: "$omnihud_hotbar_offset"
    },
    hud_player_renderer: {
      offset: "$omnihud_paperdoll_offset"
    }
  });

  writePng(path.join(RP_DIR, "textures", "items", "omnihud_tuner.png"), generateModIcon(32));
  writeUtf8NoBom(path.join(RP_DIR, "textures", "item_texture.json"), {
    resource_pack_name: "omnihud",
    texture_name: "atlas.items",
    texture_data: {
      omnihud_tuner: {
        textures: "textures/items/omnihud_tuner"
      }
    }
  });
  writeUtf8NoBom(path.join(RP_DIR, "texts", "en_US.lang"), "item.omnihud:tuner=OmniHUD Studio Tuner\n");
  writeUtf8NoBom(path.join(RP_DIR, "texts", "th_TH.lang"), "item.omnihud:tuner=ตั้งค่า OmniHUD Studio\n");

  writeUtf8NoBom(path.join(RP_DIR, "sounds", "sound_definitions.json"), {
    format_version: "1.14.0",
    sound_definitions: {
      "omnihud.music.track1": { category: "music", sounds: [{ name: "sounds/omnihud/track1", stream: true, volume: 1.0 }] },
      "omnihud.music.track2": { category: "music", sounds: [{ name: "sounds/omnihud/track2", stream: true, volume: 1.0 }] },
      "omnihud.music.track3": { category: "music", sounds: [{ name: "sounds/omnihud/track3", stream: true, volume: 1.0 }] },
      "omnihud.music.track4": { category: "music", sounds: [{ name: "sounds/omnihud/track4", stream: true, volume: 1.0 }] },
      "omnihud.music.track5": { category: "music", sounds: [{ name: "sounds/omnihud/track5", stream: true, volume: 1.0 }] }
    }
  });

  // ==========================================================================
  // Behavior Pack (Zero-Lag Cached Script API 2.0.0 + Custom Item)
  // ==========================================================================
  const bpManifest = {
    format_version: 2,
    header: {
      name: "OmniHUD Studio - Behavior Controller",
      description: "Custom HUD Layout, Theme & Music Controller via @minecraft/server-ui.",
      uuid: BP_HEADER_UUID,
      version: [2, 2, 0],
      min_engine_version: [1, 21, 90]
    },
    modules: [
      {
        type: "data",
        uuid: BP_DATA_UUID,
        version: [1, 0, 0]
      },
      {
        type: "script",
        language: "javascript",
        uuid: BP_SCRIPT_UUID,
        version: [1, 0, 0],
        entry: "scripts/main.js"
      }
    ],
    dependencies: [
      { module_name: "@minecraft/server", version: "2.0.0" },
      { module_name: "@minecraft/server-ui", version: "2.0.0" },
      { uuid: RP_HEADER_UUID, version: [2, 2, 0] }
    ]
  };
  writeUtf8NoBom(path.join(BP_DIR, "manifest.json"), bpManifest);

  writeUtf8NoBom(path.join(BP_DIR, "items", "omnihud_tuner.json"), {
    format_version: "1.21.10",
    "minecraft:item": {
      description: {
        identifier: "omnihud:tuner",
        menu_category: { category: "equipment" }
      },
      components: {
        "minecraft:icon": "omnihud_tuner",
        "minecraft:max_stack_size": 1,
        "minecraft:display_name": {
          value: "§b[OmniHUD] ตั้งค่า HUD & ธีม"
        }
      }
    }
  });

  writeUtf8NoBom(path.join(BP_DIR, "recipes", "omnihud_tuner.json"), {
    format_version: "1.20.10",
    "minecraft:recipe_shapeless": {
      description: { identifier: "omnihud:tuner_recipe" },
      tags: ["crafting_table", "inventory"],
      ingredients: [
        { item: "minecraft:stick" },
        { item: "minecraft:dirt" }
      ],
      result: { item: "omnihud:tuner", count: 1 }
    }
  });

  const bpMainJs = `import { world, system, ItemStack } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";

const CONFIG_PROP = "omnihud:config";
const RECEIVED_PROP = "omnihud:received_tuner";
const PLAYLIST_PROP = "omnihud:playlist";

const THEMES = [
  { id: "CYBER_NEON",     label: "§bNeon Strike" },
  { id: "DARK_GLASS",     label: "§fObsidian Glass" },
  { id: "CRIMSON_FIRE",   label: "§cCrimson Blaze" },
  { id: "ROYAL_GOLD",     label: "§6Royal Gold" },
  { id: "SAKURA_PASTEL",  label: "§dSakura Blossom" },
  { id: "VANILLA_CLASSIC",label: "§7Vanilla Classic" }
];

const PRESETS = [
  { id: "MOBILE_2",    label: "มือถือ 2 นิ้ว",      hotbarY: -18, scale: 100 },
  { id: "MOBILE_CLAW", label: "มือถือ 3 นิ้ว (Claw)", hotbarY: -26, scale: 95 },
  { id: "MOBILE_PRO",  label: "มือถือ 4 นิ้ว (Pro)",  hotbarY: -32, scale: 90 },
  { id: "PC_CLEAN",    label: "คอมพิวเตอร์ (PC)",    hotbarY: -4,  scale: 100 }
];

const CROSSHAIRS = ["ปกติ", "Red Dot", "Cyber Circle", "Tactical Cross"];
const configCache = new Map();

function defaultConfig() {
  return {
    themeIndex: 0,
    presetIndex: 0,
    hotbarOffsetY: -18,
    hudScale: 100,
    crosshairIndex: 0,
    showLiveBar: false,
    showCoords: false,
    showSpeed: false,
    nowPlaying: ""
  };
}

function loadConfig(player) {
  const cached = configCache.get(player.id);
  if (cached) return cached;
  let cfg = defaultConfig();
  try {
    const raw = player.getDynamicProperty(CONFIG_PROP);
    if (typeof raw === "string") {
      cfg = { ...cfg, ...JSON.parse(raw) };
    }
  } catch {}
  configCache.set(player.id, cfg);
  return cfg;
}

function saveConfig(player, cfg) {
  configCache.set(player.id, cfg);
  player.setDynamicProperty(CONFIG_PROP, JSON.stringify(cfg));
}

function loadPlaylist(player) {
  try {
    const raw = player.getDynamicProperty(PLAYLIST_PROP);
    if (typeof raw === "string") {
      const list = JSON.parse(raw);
      if (Array.isArray(list)) return list;
    }
  } catch {}
  return [
    { name: "Cartoon - On & On (NCS)", url: "https://www.youtube.com/watch?v=K4DyBUG242c" },
    { name: "Alan Walker - Fade (NCS)", url: "https://www.youtube.com/watch?v=bM7SZ5SBzyY" }
  ];
}

function savePlaylist(player, list) {
  player.setDynamicProperty(PLAYLIST_PROP, JSON.stringify(list.slice(0, 8)));
}

async function openMainMenu(player) {
  const cfg = loadConfig(player);
  const theme = THEMES[cfg.themeIndex] || THEMES[0];
  const preset = PRESETS[cfg.presetIndex] || PRESETS[0];

  const form = new ActionFormData()
    .title("§b§l[OmniHUD Studio]")
    .body(\`§fTheme: \${theme.label} §7| §fHUD: §e\${preset.label}\`)
    .button("§b» 1. ธีม UI ทั้งเกม (Themes)")
    .button("§e» 2. ปรับตำแหน่ง HUD (Layout)")
    .button("§d» 3. เพลง YouTube (Music)")
    .button("§a» 4. ย้ายปุ่มบนมือถือ (Touch)");

  const res = await form.show(player);
  if (res.canceled) return;

  if (res.selection === 0) await openThemeGuide(player);
  else if (res.selection === 1) await openHudCustomizer(player);
  else if (res.selection === 2) await openMusicMenu(player);
  else if (res.selection === 3) await openTouchGuide(player);
}

async function openMusicMenu(player) {
  const cfg = loadConfig(player);
  const list = loadPlaylist(player);
  const nowStr = cfg.nowPlaying ? \`§a\${cfg.nowPlaying}\` : "§7ไม่มีเพลง";

  const form = new ActionFormData()
    .title("§d[OmniHUD Music] YouTube & Track")
    .body(\`§fกำลังเล่น: \${nowStr}\`)
    .button("+ เพิ่มลิงก์ YouTube (Add URL)")
    .button("> เล่น Track 1 (Play)")
    .button("> เล่น Track 2 (Play)")
    .button("■ หยุดเพลง (Stop)");

  for (const item of list.slice(0, 5)) {
    form.button(\`[♪] \${item.name}\`);
  }

  const res = await form.show(player);
  if (res.canceled) return;

  if (res.selection === 0) {
    const addForm = new ModalFormData()
      .title("+ เพิ่มลิงก์ YouTube")
      .textField("ชื่อเพลง (Song Title)", "ชื่อเพลง", "")
      .textField("ลิงก์ YouTube (URL)", "https://www.youtube.com/watch?v=...", "");
    const addRes = await addForm.show(player);
    if (!addRes.canceled) {
      const [nameVal, urlVal] = addRes.formValues;
      const url = String(urlVal || "").trim();
      const name = String(nameVal || "").trim() || url || "YouTube Track";
      if (url) {
        list.unshift({ name, url });
        savePlaylist(player, list);
        cfg.nowPlaying = name;
        saveConfig(player, cfg);
      }
    }
    return;
  }

  if (res.selection === 1 || res.selection === 2) {
    const trackNo = res.selection;
    try {
      player.runCommand("stopsound @s");
      player.playSound(\`omnihud.music.track\${trackNo}\`, { volume: 1.0, pitch: 1.0 });
      cfg.nowPlaying = \`Track #\${trackNo}\`;
      saveConfig(player, cfg);
    } catch {}
    return;
  }

  if (res.selection === 3) {
    try { player.runCommand("stopsound @s"); } catch {}
    cfg.nowPlaying = "";
    saveConfig(player, cfg);
    return;
  }

  const picked = list[res.selection - 4];
  if (picked) {
    cfg.nowPlaying = picked.name;
    saveConfig(player, cfg);
  }
}

async function openHudCustomizer(player) {
  const cfg = loadConfig(player);
  const form = new ModalFormData()
    .title("§e[OmniHUD Layout] ปรับแต่ง HUD")
    .dropdown("รูปแบบ Layout Preset", PRESETS.map((p) => p.label), cfg.presetIndex)
    .slider("ความสูง Hotbar (Y-Offset)", -40, 20, 2, cfg.hotbarOffsetY)
    .slider("ขนาด HUD Scale (%)", 60, 140, 5, cfg.hudScale)
    .dropdown("เป้าเล็ง Crosshair", CROSSHAIRS, cfg.crosshairIndex)
    .toggle("แสดงแถบข้อมูลบนจอ (Info Bar)", cfg.showLiveBar)
    .toggle("แสดงพิกัด X Y Z", cfg.showCoords)
    .toggle("แสดงความเร็ว (Speed)", cfg.showSpeed);

  const res = await form.show(player);
  if (res.canceled) return;

  const [presetIdx, offsetY, scale, crosshairIdx, showLive, showCoords, showSpeed] = res.formValues;
  const presetChanged = presetIdx !== cfg.presetIndex;
  cfg.presetIndex = presetIdx;
  cfg.hotbarOffsetY = presetChanged ? PRESETS[presetIdx].hotbarY : offsetY;
  cfg.hudScale = presetChanged ? PRESETS[presetIdx].scale : scale;
  cfg.crosshairIndex = crosshairIdx;
  cfg.showLiveBar = Boolean(showLive);
  cfg.showCoords = Boolean(showCoords);
  cfg.showSpeed = Boolean(showSpeed);

  saveConfig(player, cfg);
}

async function openThemeGuide(player) {
  const form = new ActionFormData()
    .title("§b[OmniHUD Themes] 6 ธีมทั้งเกม")
    .body("วิธีสลับธีม: ไปที่ Settings -> Global Resources -> กด OmniHUD Studio -> กดไอคอนตั้งค่า (รูปเฟือง) แล้วเลื่อนแถบเลือก 1 ใน 6 ธีมได้ทันที");
  form.button("ปิด (Close)");
  await form.show(player);
}

async function openTouchGuide(player) {
  const form = new ActionFormData()
    .title("§a[Touch Controls] ย้ายปุ่มบนมือถือ")
    .body("ไปที่ Settings -> Touch -> Customize Controls เพื่อลากย้ายตำแหน่งและปรับขนาดปุ่มบนหน้าจอได้อิสระ");
  form.button("ปิด (Close)");
  await form.show(player);
}

world.afterEvents.playerSpawn.subscribe((ev) => {
  const { player, initialSpawn } = ev;
  if (!initialSpawn) return;
  loadConfig(player);
  if (!player.getDynamicProperty(RECEIVED_PROP)) {
    const inv = player.getComponent("minecraft:inventory")?.container;
    if (inv) {
      inv.addItem(new ItemStack("omnihud:tuner", 1));
      player.setDynamicProperty(RECEIVED_PROP, true);
    }
  }
});

world.afterEvents.playerLeave.subscribe((ev) => {
  configCache.delete(ev.playerId);
});

world.afterEvents.itemUse.subscribe((ev) => {
  const { source: player, itemStack } = ev;
  if (!player || !itemStack) return;
  const id = itemStack.typeId;
  if (id === "omnihud:tuner" || (player.isSneaking && (id === "minecraft:compass" || id === "minecraft:clock"))) {
    system.run(() => openMainMenu(player));
  }
});

system.afterEvents.scriptEventReceive.subscribe((ev) => {
  if (ev.id === "omnihud:menu" && ev.sourceEntity?.typeId === "minecraft:player") {
    const player = ev.sourceEntity;
    system.run(() => openMainMenu(player));
  }
});

// Zero-overhead background tick: only touches HUD if at least one player enabled showLiveBar
system.runInterval(() => {
  if (configCache.size === 0) return;
  for (const player of world.getAllPlayers()) {
    const cfg = loadConfig(player);
    if (!cfg.showLiveBar) continue;
    const theme = THEMES[cfg.themeIndex] || THEMES[0];
    const parts = [theme.label];
    if (cfg.showCoords) {
      const loc = player.location;
      parts.push(\`§7XYZ: §f\${Math.floor(loc.x)} \${Math.floor(loc.y)} \${Math.floor(loc.z)}\`);
    }
    if (cfg.showSpeed) {
      const vel = player.getVelocity();
      const bps = Math.hypot(vel.x, vel.z) * 20;
      parts.push(\`§7SPD: §b\${bps.toFixed(1)}\`);
    }
    if (cfg.nowPlaying) {
      parts.push(\`§d[♪] \${cfg.nowPlaying}\`);
    }
    player.onScreenDisplay.setActionBar(parts.join(" §8| "));
  }
}, 20);
`;
  writeUtf8NoBom(path.join(BP_DIR, "scripts", "main.js"), bpMainJs);

  const rpEntries = collectFilesFromDir(RP_DIR);
  writeZipFromFiles(rpEntries, path.join(DIST_BEDROCK, "OmniHUD-Bedrock-GlobalPack.mcpack"));

  const addonEntries = [
    ...collectFilesFromDir(RP_DIR, "OmniHUD_RP"),
    ...collectFilesFromDir(BP_DIR, "OmniHUD_BP")
  ];
  writeZipFromFiles(addonEntries, path.join(DIST_BEDROCK, "OmniHUD-Bedrock-AllInOne.mcaddon"));
  console.log("Generated Bedrock GlobalPack.mcpack & AllInOne.mcaddon (v2.2.0)");
}

// ============================================================================
// 5. Pixel-Exact Vanilla Recolorer for Java Edition Containers, Recipe Book & Hotbar
// ============================================================================
function recolorVanillaGuiPng(vanillaImg, theme) {
  const out = createCanvas(vanillaImg.w, vanillaImg.h);
  const cPanel = hexToRgba(theme.panelBg);
  const cInner = hexToRgba(theme.panelInner);
  const cSlot = hexToRgba(theme.slotBg);
  const cSlotShadow = mixRgba(cSlot, [4, 7, 13, 255], 0.55);
  const cSlotBorder = hexToRgba(theme.slotBorder);
  const cPrimary = hexToRgba(theme.borderPrimary);
  const cSecondary = hexToRgba(theme.borderSecondary);
  const cHighlight = mixRgba(cInner, cPrimary, 0.72);
  const cOutline = [4, 7, 13, 255];
  const src = vanillaImg.data;
  const dst = out.data;

  for (let i = 0; i < src.length; i += 4) {
    const r = src[i], g = src[i + 1], b = src[i + 2], a = src[i + 3];
    if (a === 0) continue;

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    if (maxC - minC <= 10) {
      let mapped;
      if (r <= 12) {
        mapped = cOutline;
      } else if (r >= 40 && r <= 72) {
        mapped = cSlotShadow;
      } else if (r > 72 && r <= 112) {
        mapped = cSlotBorder;
      } else if (r > 112 && r <= 165) {
        mapped = cSlot;
      } else if (r > 165 && r <= 220) {
        mapped = cPanel;
      } else if (r > 220) {
        mapped = cHighlight;
      } else {
        mapped = mixRgba(cSlotShadow, cPrimary, r / 255);
      }
      dst[i] = mapped[0];
      dst[i + 1] = mapped[1];
      dst[i + 2] = mapped[2];
      dst[i + 3] = a;
    } else {
      // Preserve colored sprites (lapis slot, emerald, enchanting glyphs, flame/potion colors)
      // Gently warm/cool non-gray UI parchment only if needed, or preserve exact artwork
      dst[i] = r;
      dst[i + 1] = g;
      dst[i + 2] = b;
      dst[i + 3] = a;
    }
    void cSecondary;
  }
  return out;
}

function generateJavaPacksAndModAssets() {
  const targets = [JAVA_COMMON_RES, JAVA_263_RES, JAVA_120_RES];
  const iconCanvas = generateModIcon(256);

  // Extract vanilla GUI sheets from cached Minecraft jars
  const vanilla26Entries = readZipEntriesFromFile(JAR_263, "assets/minecraft/textures/gui/");
  const vanilla120Entries = readZipEntriesFromFile(JAR_120, "assets/minecraft/textures/gui/");

  const containerKeys = [];
  for (const k of vanilla26Entries.keys()) {
    if (k.startsWith("assets/minecraft/textures/gui/container/") && k.endsWith(".png")) {
      containerKeys.push(k.slice("assets/minecraft/textures/gui/".length));
    }
  }
  // Include 1.20.1 villager2.png / legacy_smithing.png if not in 26.3
  for (const extra of ["container/villager2.png", "container/legacy_smithing.png", "container/creative_inventory/tabs.png", "container/bundle.png"]) {
    if (vanilla120Entries.has(`assets/minecraft/textures/gui/${extra}`) && !containerKeys.includes(extra)) {
      containerKeys.push(extra);
    }
  }

  const decodedTemplates = new Map();
  for (const rel of [...containerKeys, "recipe_book.png"]) {
    const fullKey = `assets/minecraft/textures/gui/${rel}`;
    const raw = vanilla26Entries.get(fullKey) || vanilla120Entries.get(fullKey);
    if (raw) decodedTemplates.set(rel, decodePngRGBA(raw));
  }
  const vanillaWidgets120 = decodePngRGBA(vanilla120Entries.get("assets/minecraft/textures/gui/widgets.png"));

  for (const resDir of targets) {
    // Clean old theme textures before regenerating
    const themesRoot = path.join(resDir, "assets", "omnihud", "textures", "themes");
    fs.rmSync(themesRoot, { recursive: true, force: true });
    writePng(path.join(resDir, "omnihud.png"), iconCanvas);

    for (const theme of Object.values(THEMES)) {
      if (theme.id === "VANILLA_CLASSIC") continue;
      const slug = theme.id.toLowerCase();
      const base = path.join(themesRoot, slug);

      // Hotbar, selector & offhand sprites
      const hb = createCanvas(182, 22);
      const hbSlot = drawHotbarSlot(theme);
      for (let s = 0; s < 9; s++) {
        blitRegion(hb, hbSlot, 1 + s * 20, 0);
      }
      fillRect(hb, 0, 0, 1, 22, hexToRgba(theme.borderPrimary));
      fillRect(hb, 181, 0, 1, 22, hexToRgba(theme.borderPrimary));
      writePng(path.join(base, "hotbar.png"), hb);
      writePng(path.join(base, "hotbar_selection.png"), drawSelectedHotbarSlot(theme, 23));
      writePng(path.join(base, "hotbar_offhand_left.png"), drawHotbarOffhand(theme));
      writePng(path.join(base, "hotbar_offhand_right.png"), drawHotbarOffhand(theme));

      writePng(path.join(base, "button_normal.png"), drawButtonTexture(theme, "normal", 200, 20));
      writePng(path.join(base, "button_hover.png"), drawButtonTexture(theme, "hover", 200, 20));
      writePng(path.join(base, "panel.png"), drawPanelNineSlice(theme, 32, 32, true, false));
      writePng(path.join(base, "slot.png"), drawSlotTexture(theme, "normal"));

      // Pixel-exact recolored vanilla container sheets & recipe_book.png
      for (const [rel, tmpl] of decodedTemplates.entries()) {
        writePng(path.join(base, rel), recolorVanillaGuiPng(tmpl, theme));
      }

      // 1.20.1 widgets.png: preserve full sheet and replace hotbar/selection/offhand areas crisply
      if (resDir === JAVA_120_RES && vanillaWidgets120) {
        const widgets = recolorVanillaGuiPng(vanillaWidgets120, theme);
        // Clear and paint crisp themed hotbar at (0,0 182x22), selection at (0,22 24x24), offhand at (24,22) & (53,22)
        fillRect(widgets, 0, 0, 182, 22, [0, 0, 0, 0]);
        blitRegion(widgets, hb, 0, 0);
        const sel24 = drawSelectedHotbarSlot(theme, 24);
        fillRect(widgets, 0, 22, 24, 24, [0, 0, 0, 0]);
        blitRegion(widgets, sel24, 0, 22);
        const off = drawHotbarOffhand(theme);
        fillRect(widgets, 24, 22, 58, 24, [0, 0, 0, 0]);
        blitRegion(widgets, off, 24, 22);
        blitRegion(widgets, off, 53, 22);
        writePng(path.join(base, "widgets.png"), widgets);
      }
    }

    writeUtf8NoBom(path.join(resDir, "assets", "omnihud", "lang", "en_us.json"), {
      "omnihud.title": "OmniHUD Studio",
      "omnihud.key.open": "Open OmniHUD Settings",
      "omnihud.category": "OmniHUD Studio"
    });
    writeUtf8NoBom(path.join(resDir, "assets", "omnihud", "lang", "th_th.json"), {
      "omnihud.title": "ตั้งค่า OmniHUD Studio",
      "omnihud.key.open": "เปิดหน้าตั้งค่า OmniHUD",
      "omnihud.category": "OmniHUD Studio"
    });
  }
  console.log(`Generated ${decodedTemplates.size} pixel-exact container textures x 5 themes across all 3 Java resource trees.`);
}

generateBedrockPacks();
generateJavaPacksAndModAssets();
