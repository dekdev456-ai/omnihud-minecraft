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

// Fresh v5.0.0 deterministic UUIDs (Horizon 100+ FPS + Blender 3D Snowball Weapon)
export const RP_HEADER_UUID = "f69a5e30-ac74-4b20-d530-202605000001";
const RP_MODULE_UUID = "f69a5e30-ac74-4b20-d530-202605000002";
export const BP_HEADER_UUID = "f69a5e30-ac74-4b20-d530-202605000003";
const BP_DATA_UUID   = "f69a5e30-ac74-4b20-d530-202605000004";
const BP_SCRIPT_UUID = "f69a5e30-ac74-4b20-d530-202605000005";

// Standalone Snowball Weapon UUIDs
const SB_RP_HEADER_UUID = "a19b6f40-bd85-4c30-e640-202605000011";
const SB_RP_MODULE_UUID = "a19b6f40-bd85-4c30-e640-202605000012";
const SB_BP_HEADER_UUID = "a19b6f40-bd85-4c30-e640-202605000013";
const SB_BP_DATA_UUID   = "a19b6f40-bd85-4c30-e640-202605000014";
const SB_BP_SCRIPT_UUID = "a19b6f40-bd85-4c30-e640-202605000015";
const BLENDER_SNOWBALL_DIR = path.join(ROOT, "assets-3d", "snowball");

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
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * stride, y * stride + stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([signature, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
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
    if (type === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bd = data[8]; ct = data[9]; }
    else if (type === "PLTE") plte = data;
    else if (type === "tRNS") trns = data;
    else if (type === "IDAT") idats.push(data);
    else if (type === "IEND") break;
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
        r = plte[idx * 3]; g = plte[idx * 3 + 1]; b = plte[idx * 3 + 2];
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

export function readZipEntriesFromFile(zipPath, prefixFilter = "") {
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

function setPixel(c, x, y, rgba) {
  if (x < 0 || y < 0 || x >= c.w || y >= c.h) return;
  const i = (y * c.w + x) * 4;
  c.data[i] = rgba[0];
  c.data[i + 1] = rgba[1];
  c.data[i + 2] = rgba[2];
  c.data[i + 3] = rgba[3];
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
      const dx = x - cx, dy = y - cy;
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
      const dx = x - cx, dy = y - cy;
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

export function writeZipFromFiles(entries, outZipPath) {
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

export function collectFilesFromDir(baseDir, prefix = "") {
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
// 2. Designer-Grade 6 Palettes (Mandala's GUI / Default Dark Mode / Catppuccin)
// ============================================================================
const THEMES = {
  CYBER_NEON: {
    id: "CYBER_NEON",
    label: "Midnight Slate",
    outline: "#0B0D12",
    panelBg: "#1E222A",
    bevelLight: "#333A48",
    bevelDark: "#12151B",
    slotBg: "#14171D",
    slotShadow: "#0C0E13",
    slotHighlight: "#2D3442",
    slotHover: "#38BDF844",
    accent: "#38BDF8",
    buttonBg: "#252A34",
    buttonHover: "#2F3746",
    buttonPressed: "#171A21",
    textAccent: [0.22, 0.74, 0.97]
  },
  DARK_GLASS: {
    id: "DARK_GLASS",
    label: "Obsidian Dark",
    outline: "#0A0A0A",
    panelBg: "#242424",
    bevelLight: "#3A3A3A",
    bevelDark: "#141414",
    slotBg: "#181818",
    slotShadow: "#0F0F0F",
    slotHighlight: "#323232",
    slotHover: "#FFFFFF38",
    accent: "#E2E8F0",
    buttonBg: "#2C2C2C",
    buttonHover: "#383838",
    buttonPressed: "#1B1B1B",
    textAccent: [0.89, 0.91, 0.94]
  },
  CRIMSON_FIRE: {
    id: "CRIMSON_FIRE",
    label: "Crimson Velvet",
    outline: "#10090B",
    panelBg: "#26191D",
    bevelLight: "#402A31",
    bevelDark: "#160E11",
    slotBg: "#1A1014",
    slotShadow: "#0F090B",
    slotHighlight: "#38242A",
    slotHover: "#FB718544",
    accent: "#FB7185",
    buttonBg: "#301F24",
    buttonHover: "#3E282F",
    buttonPressed: "#1D1216",
    textAccent: [0.98, 0.44, 0.52]
  },
  ROYAL_GOLD: {
    id: "ROYAL_GOLD",
    label: "Nordic Gold",
    outline: "#100E0B",
    panelBg: "#241F1A",
    bevelLight: "#3D342B",
    bevelDark: "#14110E",
    slotBg: "#191511",
    slotShadow: "#0E0C09",
    slotHighlight: "#362D24",
    slotHover: "#FBBF2444",
    accent: "#FBBF24",
    buttonBg: "#2E2720",
    buttonHover: "#3B3229",
    buttonPressed: "#1B1713",
    textAccent: [0.98, 0.75, 0.14]
  },
  SAKURA_PASTEL: {
    id: "SAKURA_PASTEL",
    label: "Sakura Night",
    outline: "#110B13",
    panelBg: "#251D29",
    bevelLight: "#3D3044",
    bevelDark: "#151018",
    slotBg: "#1A141D",
    slotShadow: "#0F0B11",
    slotHighlight: "#362A3C",
    slotHover: "#F472B644",
    accent: "#F472B6",
    buttonBg: "#2F2434",
    buttonHover: "#3C2E43",
    buttonPressed: "#1C151F",
    textAccent: [0.96, 0.45, 0.71]
  },
  VANILLA_CLASSIC: {
    id: "VANILLA_CLASSIC",
    label: "Vanilla Classic",
    outline: "#000000",
    panelBg: "#C6C6C6",
    bevelLight: "#FFFFFF",
    bevelDark: "#555555",
    slotBg: "#8B8B8B",
    slotShadow: "#373737",
    slotHighlight: "#FFFFFF",
    slotHover: "#FFFFFF55",
    accent: "#FFFFFF",
    buttonBg: "#7E7E7E",
    buttonHover: "#949EE3",
    buttonPressed: "#555555",
    textAccent: [1.0, 1.0, 0.65]
  }
};

// ============================================================================
// 3. Authentic Minecraft 3D Bevel Pixel-Art Texture Generators
// ============================================================================
function generateModIcon(size = 256) {
  const c = createCanvas(size, size);
  const bg = hexToRgba("#161922");
  const panel = hexToRgba("#222733");
  const bevel = hexToRgba("#353D4F");
  const sky = hexToRgba("#38BDF8");
  const slate = hexToRgba("#94A3B8");

  fillRect(c, 0, 0, size, size, bg);
  fillRect(c, 16, 16, size - 32, size - 32, panel);
  strokeRect(c, 16, 16, size - 32, size - 32, 4, bevel);

  const cx = size / 2;
  const cy = size / 2 - 14;
  strokeCircle(c, cx, cy, 48, 8, sky);
  fillCircle(c, cx, cy, 12, slate);

  // Clean slider bars below reticle
  for (let i = 0; i < 3; i++) {
    const sy = size - 68 + i * 16;
    fillRect(c, 52, sy, size - 104, 6, hexToRgba("#11141B"));
    const knobX = i === 1 ? 156 : (i === 0 ? 110 : 88);
    fillRect(c, knobX, sy - 3, 18, 12, sky);
  }
  return c;
}

// Transparent 16x16 item sprite (never a black square in Hotbar!)
function generateTunerItemIcon16() {
  const c = createCanvas(16, 16);
  const dark = hexToRgba("#0D0F14");
  const body = hexToRgba("#252B36");
  const light = hexToRgba("#475569");
  const cyan = hexToRgba("#38BDF8");
  const white = hexToRgba("#E2E8F0");

  // Compact tablet/tuner silhouette (x: 3..12, y: 2..13)
  fillRect(c, 4, 2, 8, 12, dark);
  fillRect(c, 3, 3, 10, 10, dark);
  fillRect(c, 4, 3, 8, 10, body);
  fillRect(c, 4, 3, 8, 1, light);
  // Screen sliders inside
  fillRect(c, 5, 5, 6, 6, hexToRgba("#11141A"));
  fillRect(c, 6, 6, 4, 1, cyan);
  fillRect(c, 9, 6, 1, 1, white);
  fillRect(c, 6, 8, 4, 1, cyan);
  fillRect(c, 7, 8, 1, 1, white);
  fillRect(c, 6, 10, 4, 1, light);
  return c;
}

// 16x16 authentic Minecraft container panel (nineslice_size: 4) with rounded-pixel corners
function drawBeveledPanel16(theme, opaque = true) {
  const w = 16, h = 16;
  const c = createCanvas(w, h);
  const alpha = opaque ? 255 : 220;
  const out = hexToRgba(theme.outline, alpha);
  const bg = hexToRgba(theme.panelBg, alpha);
  const hi = hexToRgba(theme.bevelLight, alpha);
  const sh = hexToRgba(theme.bevelDark, alpha);

  fillRect(c, 1, 1, w - 2, h - 2, bg);

  // Outer 1px frame
  fillRect(c, 2, 0, w - 4, 1, out);
  fillRect(c, 2, h - 1, w - 4, 1, out);
  fillRect(c, 0, 2, 1, h - 4, out);
  fillRect(c, w - 1, 2, 1, h - 4, out);
  // 4 rounded-pixel step corners (transparent extreme 1px pixels, dark inner step)
  for (const [cx, cy] of [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]]) {
    setPixel(c, cx, cy, out);
  }
  for (const [cx, cy] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1], [1, 0], [0, 1], [w - 2, 0], [w - 1, 1], [0, h - 2], [1, h - 1], [w - 1, h - 2], [w - 2, h - 1]]) {
    setPixel(c, cx, cy, [0, 0, 0, 0]);
  }
  // Re-place exact rounded corner outline step pixels
  setPixel(c, 1, 1, out); setPixel(c, w - 2, 1, out); setPixel(c, 1, h - 2, out); setPixel(c, w - 2, h - 2, out);
  setPixel(c, 1, 2, out); setPixel(c, 2, 1, out);
  setPixel(c, w - 2, 2, out); setPixel(c, w - 3, 1, out);
  setPixel(c, 1, h - 3, out); setPixel(c, 2, h - 2, out);
  setPixel(c, w - 2, h - 3, out); setPixel(c, w - 3, h - 2, out);

  // Authentic 2px 3D inner bevel (top-left light, bottom-right shadow)
  fillRect(c, 2, 1, w - 5, 2, hi);
  fillRect(c, 1, 2, 2, h - 5, hi);
  fillRect(c, 3, h - 3, w - 5, 2, sh);
  fillRect(c, w - 3, 3, 2, h - 5, sh);

  // Diagonal transition pixels at top-right & bottom-left bevel joints
  fillRect(c, w - 3, 1, 1, 2, bg);
  fillRect(c, 1, h - 3, 2, 1, bg);
  return c;
}

// 5x5 authentic recessed Minecraft slot (matching Mojang & Offroaders123/Dark-Mode)
function drawRecessedSlot5(theme, variant = "normal") {
  const c = createCanvas(5, 5);
  let centerHex = theme.slotBg;
  let shHex = theme.slotShadow;
  let hiHex = theme.slotHighlight;

  if (variant === "invert") centerHex = theme.panelBg;
  else if (variant === "dark") centerHex = theme.bevelDark;
  else if (variant === "light_btn") { centerHex = theme.buttonBg; shHex = theme.bevelLight; hiHex = theme.bevelDark; }
  else if (variant === "dark_btn") { centerHex = theme.bevelDark; shHex = theme.slotShadow; hiHex = theme.bevelLight; }
  else if (variant === "red") { shHex = "#7F1D1D"; hiHex = "#991B1B"; centerHex = "#2A1215"; }
  else if (variant === "selected") { centerHex = theme.buttonHover; shHex = theme.accent; hiHex = theme.accent; }

  fillRect(c, 0, 0, 5, 5, hexToRgba(centerHex, 240));
  // 1px top & left shadow
  fillRect(c, 0, 0, 4, 1, hexToRgba(shHex, 255));
  fillRect(c, 0, 0, 1, 4, hexToRgba(shHex, 255));
  // 1px bottom & right highlight
  fillRect(c, 1, 4, 4, 1, hexToRgba(hiHex, 255));
  fillRect(c, 4, 1, 1, 4, hexToRgba(hiHex, 255));
  setPixel(c, 4, 0, hexToRgba(centerHex, 240));
  setPixel(c, 0, 4, hexToRgba(centerHex, 240));
  return c;
}

function drawHighlightSlot5(theme) {
  const c = createCanvas(5, 5);
  fillRect(c, 0, 0, 5, 5, hexToRgba(theme.slotHover));
  strokeRect(c, 0, 0, 5, 5, 1, hexToRgba(theme.accent, 210));
  return c;
}

// 8x8 clean beveled button (subtle flat matte, subtle accent on hover)
function drawCleanButton8(theme, state = "normal", w = 8, h = 8) {
  const c = createCanvas(w, h);
  const bg = hexToRgba(state === "hover" ? theme.buttonHover : (state === "pressed" ? theme.buttonPressed : theme.buttonBg), 245);
  const out = hexToRgba(theme.outline, 245);
  const rim = hexToRgba(state === "hover" ? theme.accent : (state === "disabled" ? theme.bevelDark : theme.bevelLight), state === "hover" ? 235 : 220);

  fillRect(c, 0, 0, w, h, bg);
  strokeRect(c, 0, 0, w, h, 1, out);
  if (w > 4 && h > 4) {
    fillRect(c, 1, 1, w - 2, 1, rim);
    fillRect(c, 1, 1, 1, h - 2, rim);
    fillRect(c, 1, h - 2, w - 2, 1, hexToRgba(theme.bevelDark, 220));
    fillRect(c, w - 2, 1, 1, h - 2, hexToRgba(theme.bevelDark, 220));
    if (state === "hover") {
      strokeRect(c, 1, 1, w - 2, h - 2, 1, rim);
    }
  }
  return c;
}

// Seamless classic tab chrome (12x11 Top, 11x12 Side) matching Offroaders123/Dark-Mode
function drawSeamlessTab(theme, dir, front, hover) {
  const w = dir === "top" ? 12 : 11;
  const h = dir === "top" ? 11 : 12;
  const c = createCanvas(w, h);
  const out = hexToRgba(theme.outline, 255);
  const bg = hexToRgba(front ? theme.panelBg : (hover ? theme.buttonHover : theme.bevelDark), 255);
  const hi = hexToRgba(front ? theme.bevelLight : theme.slotHighlight, 255);
  const sh = hexToRgba(theme.bevelDark, 255);

  fillRect(c, 0, 0, w, h, bg);
  if (dir === "top") {
    fillRect(c, 1, 0, w - 2, 1, out);
    fillRect(c, 0, 1, 1, h - 1, out);
    fillRect(c, w - 1, 1, 1, h - 1, out);
    fillRect(c, 1, 1, w - 2, 1, hi);
    fillRect(c, 1, 1, 1, h - 1, hi);
    fillRect(c, w - 2, 2, 1, h - 2, sh);
    if (!front) fillRect(c, 0, h - 1, w, 1, out);
  } else if (dir === "left") {
    fillRect(c, 0, 1, 1, h - 2, out);
    fillRect(c, 1, 0, w - 1, 1, out);
    fillRect(c, 1, h - 1, w - 1, 1, out);
    fillRect(c, 1, 1, w - 1, 1, hi);
    fillRect(c, 1, 1, 1, h - 2, hi);
    if (!front) fillRect(c, w - 1, 0, 1, h, out);
  } else {
    fillRect(c, w - 1, 1, 1, h - 2, out);
    fillRect(c, 0, 0, w - 1, 1, out);
    fillRect(c, 0, h - 1, w - 1, 1, out);
    fillRect(c, 0, 1, w - 1, 1, hi);
    fillRect(c, w - 2, 1, 1, h - 2, sh);
    if (!front) fillRect(c, 0, 0, 1, h, out);
  }
  return c;
}

function drawHotbarSlot(theme) {
  const c = createCanvas(20, 22);
  const alphaBg = 200;
  fillRect(c, 0, 0, 20, 22, hexToRgba(theme.panelBg, alphaBg));
  fillRect(c, 0, 0, 20, 1, hexToRgba(theme.outline, 235));
  fillRect(c, 0, 21, 20, 1, hexToRgba(theme.outline, 235));
  fillRect(c, 0, 1, 20, 1, hexToRgba(theme.bevelLight, 210));
  fillRect(c, 0, 20, 20, 1, hexToRgba(theme.bevelDark, 220));
  fillRect(c, 1, 2, 18, 18, hexToRgba(theme.slotBg, 195));
  fillRect(c, 1, 2, 18, 1, hexToRgba(theme.slotShadow, 210));
  fillRect(c, 1, 2, 1, 18, hexToRgba(theme.slotShadow, 210));
  return c;
}

function drawHotbarCap(theme) {
  const c = createCanvas(1, 22);
  fillRect(c, 0, 0, 1, 22, hexToRgba(theme.outline, 240));
  return c;
}

function drawSelectedHotbarSlot(theme, height = 24) {
  const c = createCanvas(24, height);
  const outer = hexToRgba(theme.outline, 245);
  const bright = hexToRgba(theme.accent, 255);
  const mid = hexToRgba(theme.bevelLight, 230);

  strokeRect(c, 0, 0, 24, height, 1, outer);
  strokeRect(c, 1, 1, 22, height - 2, 1, bright);
  strokeRect(c, 2, 2, 20, height - 4, 1, mid);
  return c;
}

function drawHotbarOffhand(theme) {
  const c = createCanvas(29, 24);
  const box = createCanvas(22, 22);
  const slot = drawHotbarSlot(theme);
  blitRegion(box, slot, 1, 0);
  fillRect(box, 0, 0, 1, 22, hexToRgba(theme.outline, 240));
  fillRect(box, 21, 0, 1, 22, hexToRgba(theme.outline, 240));
  blitRegion(c, box, 0, 1);
  return c;
}

function drawTiledBackdrop(theme, size = 32) {
  const c = createCanvas(size, size);
  fillRect(c, 0, 0, size, size, hexToRgba(theme.panelBg, 255));
  return c;
}

// ============================================================================
// 4. Write Bedrock Resource Pack + Subpacks + Behavior Pack
// ============================================================================
function writeThemeTexturesToDir(texDir, theme) {
  const ns4_16 = { nineslice_size: 4, base_size: [16, 16] };
  const ns1_5  = { nineslice_size: 1, base_size: [5, 5] };
  const ns2_8  = { nineslice_size: 2, base_size: [8, 8] };
  const ns4_top = { nineslice_size: 4, base_size: [12, 11] };
  const ns4_side = { nineslice_size: 4, base_size: [11, 12] };

  const opaquePanel16 = drawBeveledPanel16(theme, true);
  const hollowPanel16 = drawBeveledPanel16(theme, false);

  for (const name of [
    "dialog_background_opaque",
    "dialog_background_opaque_overlap_bottom",
    "recipe_back_panel"
  ]) {
    writePng(path.join(texDir, `${name}.png`), opaquePanel16);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns4_16);
  }

  for (const name of [
    "dialog_background_hollow_1",
    "dialog_background_hollow_2",
    "dialog_background_hollow_3",
    "dialog_background_hollow_4",
    "dialog_background_hollow_4_thin",
    "dialog_background_hollow_5",
    "dialog_background_hollow_6",
    "dialog_background_hollow_7",
    "dialog_background_hollow_8",
    "tooltip_default_background",
    "effect_background",
    "recipe_book_pane_bg"
  ]) {
    writePng(path.join(texDir, `${name}.png`), hollowPanel16);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns4_16);
  }

  // Pocket UI background tile (no grid dots)
  writePng(path.join(texDir, "bg32.png"), drawTiledBackdrop(theme, 32));

  // 5x5 Recessed Slots & Indents (exact native dimensions)
  const slotNorm = drawRecessedSlot5(theme, "normal");
  const slotInv  = drawRecessedSlot5(theme, "invert");
  const slotDark = drawRecessedSlot5(theme, "dark");
  const slotLBtn = drawRecessedSlot5(theme, "light_btn");
  const slotDBtn = drawRecessedSlot5(theme, "dark_btn");
  const slotRed  = drawRecessedSlot5(theme, "red");
  const slotSel  = drawRecessedSlot5(theme, "selected");
  const slotHi   = drawHighlightSlot5(theme);

  for (const name of [
    "item_cell", "cell_image", "cell_image_normal", "recipe_book_item_bg",
    "slot_enabled", "player_preview_border", "default_indent", "edit_box_indent"
  ]) {
    writePng(path.join(texDir, `${name}.png`), slotNorm);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns1_5);
  }
  for (const name of ["cell_image_invert", "recipe_book_light_button"]) {
    writePng(path.join(texDir, `${name}.png`), slotLBtn);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns1_5);
  }
  for (const name of ["cell_image_darkgrey", "cell_image_lock", "slot_disabled", "recipe_book_dark_button", "enchanting_dark_background"]) {
    writePng(path.join(texDir, `${name}.png`), slotDBtn);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns1_5);
  }
  writePng(path.join(texDir, "cell_image_red.png"), slotRed);
  writeUtf8NoBom(path.join(texDir, "cell_image_red.json"), ns1_5);
  writePng(path.join(texDir, "bg_slot_dark.png"), slotDark);
  writeUtf8NoBom(path.join(texDir, "bg_slot_dark.json"), ns1_5);
  writePng(path.join(texDir, "slot_invert.png"), slotInv);
  writeUtf8NoBom(path.join(texDir, "slot_invert.json"), ns1_5);

  for (const name of [
    "highlight_slot", "focus_border_selected", "pocket_ui_highlight_slot",
    "pocket_ui_highlight_selected_slot", "recipe_book_touch_cell_selected",
    "recipe_book_dark_button_pressed", "slot_enabled_hover", "edit_box_indent_hover", "enchanting_active_background"
  ]) {
    writePng(path.join(texDir, `${name}.png`), name.includes("highlight") ? slotHi : slotSel);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), ns1_5);
  }

  // Seamless Tabs matching Offroaders123/Dark-Mode
  for (const pos of ["", "LeftMost", "RightMost"]) {
    const tf = `TabTopFront${pos}`;
    const tb = `TabTopBack${pos}`;
    writePng(path.join(texDir, `${tf}.png`), drawSeamlessTab(theme, "top", true, false));
    writeUtf8NoBom(path.join(texDir, `${tf}.json`), ns4_top);
    writePng(path.join(texDir, `${tf}Hover.png`), drawSeamlessTab(theme, "top", true, true));
    writeUtf8NoBom(path.join(texDir, `${tf}Hover.json`), ns4_top);
    writePng(path.join(texDir, `${tb}.png`), drawSeamlessTab(theme, "top", false, false));
    writeUtf8NoBom(path.join(texDir, `${tb}.json`), ns4_top);
    writePng(path.join(texDir, `${tb}Hover.png`), drawSeamlessTab(theme, "top", false, true));
    writeUtf8NoBom(path.join(texDir, `${tb}Hover.json`), ns4_top);
  }
  for (const side of ["Left", "Right"]) {
    const dir = side.toLowerCase();
    for (const pos of ["", "TopMost", "BottomMost"]) {
      const tf = `Tab${side}Front${pos}`;
      const tb = `Tab${side}Back${pos}`;
      writePng(path.join(texDir, `${tf}.png`), drawSeamlessTab(theme, dir, true, false));
      writeUtf8NoBom(path.join(texDir, `${tf}.json`), ns4_side);
      writePng(path.join(texDir, `${tf}Hover.png`), drawSeamlessTab(theme, dir, true, true));
      writeUtf8NoBom(path.join(texDir, `${tf}Hover.json`), ns4_side);
      writePng(path.join(texDir, `${tb}.png`), drawSeamlessTab(theme, dir, false, false));
      writeUtf8NoBom(path.join(texDir, `${tb}.json`), ns4_side);
      writePng(path.join(texDir, `${tb}Hover.png`), drawSeamlessTab(theme, dir, false, true));
      writeUtf8NoBom(path.join(texDir, `${tb}Hover.json`), ns4_side);
    }
  }

  // Hotbar (in-game HUD only; main menu buttons remain crisp fast Vanilla!)
  const hbSlot = drawHotbarSlot(theme);
  for (let i = 0; i <= 8; i++) {
    writePng(path.join(texDir, `hotbar_${i}.png`), hbSlot);
  }
  writePng(path.join(texDir, "hotbar_start_cap.png"), drawHotbarCap(theme));
  writePng(path.join(texDir, "hotbar_end_cap.png"), drawHotbarCap(theme));
  writePng(path.join(texDir, "selected_hotbar_slot.png"), drawSelectedHotbarSlot(theme, 24));
}

function buildGlobalVariables(theme, hotbarOffset, paperdollOffset) {
  if (theme.id === "VANILLA_CLASSIC") {
    return {
      "$omnihud_hotbar_offset": hotbarOffset,
      "$omnihud_paperdoll_offset": paperdollOffset
    };
  }
  const brightText = [0.92, 0.94, 0.97];
  const mutedText = [0.76, 0.80, 0.86];
  return {
    "$title_text_color": brightText,
    "$pocket_title_text_color": brightText,
    "$body_text_color": [0.95, 0.96, 0.98],
    "$dark_body_text_color": mutedText,
    "$main_header_text_color": [1.0, 1.0, 1.0],
    "$sub_header_text_color": [0.95, 0.96, 0.98],
    "$generic_button_text_color": [0.96, 0.97, 0.99],
    "$light_button_default_text_color": brightText,
    "$light_button_hover_text_color": [1.0, 1.0, 1.0],
    "$light_button_pressed_text_color": theme.textAccent,
    "$light_button_locked_text_color": [0.60, 0.64, 0.70],
    "$dark_button_default_text_color": brightText,
    "$dark_button_hover_text_color": [1.0, 1.0, 1.0],
    "$dark_button_pressed_text_color": theme.textAccent,
    "$dark_button_locked_text_color": [0.60, 0.64, 0.70],
    "$light_toggle_default_text_color": brightText,
    "$light_toggle_hover_text_color": [1.0, 1.0, 1.0],
    "$light_toggle_checked_default_text_color": theme.textAccent,
    "$light_toggle_checked_hover_text_color": [1.0, 1.0, 1.0],
    "$dark_toggle_default_text_color": brightText,
    "$dark_toggle_hover_text_color": [1.0, 1.0, 1.0],
    "$dark_toggle_checked_default_text_color": theme.textAccent,
    "$dark_toggle_checked_hover_text_color": [1.0, 1.0, 1.0],
    "$tab_checked_text_color": theme.textAccent,
    "$tab_checked_hover_text_color": [1.0, 1.0, 1.0],
    "$tab_unchecked_text_color": mutedText,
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

  // Order subpacks with same memory_tier (0) so Bedrock auto-selects the LAST one (Midnight Slate Mobile HUD)
  const subpacks = [
    { folder_name: "vanilla_mobile",    name: "Vanilla Classic + Mobile HUD",      theme: THEMES.VANILLA_CLASSIC, hotbarOffset: [0, -18], paperdollOffset: [16, 18] },
    { folder_name: "sakura_pastel",     name: "Sakura Night + Balanced HUD",       theme: THEMES.SAKURA_PASTEL,   hotbarOffset: [0, -8],  paperdollOffset: [15, 15] },
    { folder_name: "royal_gold",        name: "Nordic Gold + Balanced HUD",        theme: THEMES.ROYAL_GOLD,      hotbarOffset: [0, -8],  paperdollOffset: [15, 15] },
    { folder_name: "crimson_fire",      name: "Crimson Velvet + Mobile HUD",       theme: THEMES.CRIMSON_FIRE,    hotbarOffset: [0, -18], paperdollOffset: [16, 18] },
    { folder_name: "dark_glass",        name: "Obsidian Dark + Balanced HUD",      theme: THEMES.DARK_GLASS,      hotbarOffset: [0, -8],  paperdollOffset: [15, 15] },
    { folder_name: "cyber_neon_pc",     name: "Midnight Slate + PC HUD",           theme: THEMES.CYBER_NEON,      hotbarOffset: [0, -4],  paperdollOffset: [15, 15] },
    { folder_name: "cyber_neon_claw",   name: "Midnight Slate + 3-4 Finger Claw",  theme: THEMES.CYBER_NEON,      hotbarOffset: [0, -28], paperdollOffset: [18, 22] },
    { folder_name: "cyber_neon_mobile", name: "Midnight Slate + Mobile HUD",       theme: THEMES.CYBER_NEON,      hotbarOffset: [0, -18], paperdollOffset: [16, 18] }
  ];

  const rpManifest = {
    format_version: 2,
    header: {
      name: "OmniHUD Studio v5.0 (Horizon)",
      description: "Horizon 100+ FPS In-Game Dark-Mode UI, Vanilla Main Menu & Blender 3D Snowball Weapon (1.20 - 26.x).",
      uuid: RP_HEADER_UUID,
      version: [5, 0, 0],
      min_engine_version: [1, 20, 0]
    },
    modules: [
      {
        type: "resources",
        uuid: RP_MODULE_UUID,
        version: [5, 0, 0]
      }
    ],
    subpacks: subpacks.map((sp) => ({
      folder_name: sp.folder_name,
      name: sp.name,
      memory_tier: 0
    }))
  };
  writeUtf8NoBom(path.join(RP_DIR, "manifest.json"), rpManifest);

  writeThemeTexturesToDir(path.join(RP_DIR, "textures", "ui"), THEMES.CYBER_NEON);
  writeUtf8NoBom(
    path.join(RP_DIR, "ui", "_global_variables.json"),
    buildGlobalVariables(THEMES.CYBER_NEON, [0, -18], [16, 18])
  );

  for (const sp of subpacks) {
    const spDir = path.join(RP_DIR, "subpacks", sp.folder_name);
    writeThemeTexturesToDir(path.join(spDir, "textures", "ui"), sp.theme);
    writeUtf8NoBom(
      path.join(spDir, "ui", "_global_variables.json"),
      buildGlobalVariables(sp.theme, sp.hotbarOffset, sp.paperdollOffset)
    );
  }

  // Clean HUD offset only (no overlays, no actionbar boxes, no pause hijack)
  writeUtf8NoBom(path.join(RP_DIR, "ui", "_ui_defs.json"), {
    ui_defs: ["ui/hud_screen.json"]
  });
  writeUtf8NoBom(path.join(RP_DIR, "ui", "hud_screen.json"), {
    namespace: "hud",
    centered_gui_elements_at_bottom_middle: {
      offset: "$omnihud_hotbar_offset"
    },
    hud_player_renderer: {
      offset: "$omnihud_paperdoll_offset"
    }
  });

  // Bundle Blender 5.3 3D Snowball Model + 2D Icon Sprite (keeps item looking like Snowball)
  const sbTex3d = fs.readFileSync(path.join(BLENDER_SNOWBALL_DIR, "snowball_3d_tex.png"));
  const sbIcon = fs.readFileSync(path.join(BLENDER_SNOWBALL_DIR, "snowball_icon_16.png"));
  const sbGeo = fs.readFileSync(path.join(BLENDER_SNOWBALL_DIR, "bedrock_snowball.geo.json"));
  const sbAttach = fs.readFileSync(path.join(BLENDER_SNOWBALL_DIR, "bedrock_snowball.attachable.json"));
  const sbAnim = fs.readFileSync(path.join(BLENDER_SNOWBALL_DIR, "bedrock_snowball.animation.json"));

  const writeSnowballAssetsToRp = (rpRoot) => {
    fs.mkdirSync(path.join(rpRoot, "textures", "entity"), { recursive: true });
    fs.mkdirSync(path.join(rpRoot, "textures", "items"), { recursive: true });
    fs.mkdirSync(path.join(rpRoot, "models", "entity"), { recursive: true });
    fs.mkdirSync(path.join(rpRoot, "attachables"), { recursive: true });
    fs.mkdirSync(path.join(rpRoot, "animations"), { recursive: true });
    fs.writeFileSync(path.join(rpRoot, "textures", "entity", "snowball_3d.png"), sbTex3d);
    fs.writeFileSync(path.join(rpRoot, "textures", "items", "snowball.png"), sbIcon);
    fs.writeFileSync(path.join(rpRoot, "models", "entity", "snowball_hand.geo.json"), sbGeo);
    fs.writeFileSync(path.join(rpRoot, "attachables", "snowball.entity.json"), sbAttach);
    fs.writeFileSync(path.join(rpRoot, "animations", "snowball_hand.animation.json"), sbAnim);
  };
  writeSnowballAssetsToRp(RP_DIR);

  writePng(path.join(RP_DIR, "textures", "items", "omnihud_tuner.png"), generateTunerItemIcon16());
  writeUtf8NoBom(path.join(RP_DIR, "textures", "item_texture.json"), {
    resource_pack_name: "omnihud",
    texture_name: "atlas.items",
    texture_data: {
      omnihud_tuner: {
        textures: "textures/items/omnihud_tuner"
      },
      snowball: {
        textures: "textures/items/snowball"
      }
    }
  });
  writeUtf8NoBom(path.join(RP_DIR, "texts", "en_US.lang"), "item.omnihud:tuner=OmniHUD Command & Studio Menu\nitem.snowball.name=Snowball\n");
  writeUtf8NoBom(path.join(RP_DIR, "texts", "th_TH.lang"), "item.omnihud:tuner=เมนูคำสั่งและตั้งค่า OmniHUD\nitem.snowball.name=Snowball\n");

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
  // Behavior Pack (Zero-Tick-Overhead Script API 2.0.0)
  // ==========================================================================
  const bpManifest = {
    format_version: 2,
    header: {
      name: "OmniHUD Studio v5.0 - Command, PvP Kit & Snowball 3D",
      description: "Horizon 100+ FPS Controller, Auto Crystal PvP Kit + 1-Hit Snowball Weapon (Slow + Fire + Lightning + 3s Kill).",
      uuid: BP_HEADER_UUID,
      version: [5, 0, 0],
      min_engine_version: [1, 21, 90]
    },
    modules: [
      { type: "data", uuid: BP_DATA_UUID, version: [1, 0, 0] },
      { type: "script", language: "javascript", uuid: BP_SCRIPT_UUID, version: [1, 0, 0], entry: "scripts/main.js" }
    ],
    dependencies: [
      { module_name: "@minecraft/server", version: "2.0.0" },
      { module_name: "@minecraft/server-ui", version: "2.0.0" },
      { uuid: RP_HEADER_UUID, version: [5, 0, 0] }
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
          value: "§bเมนูคำสั่ง & ตั้งค่า OmniHUD"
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

  writeUtf8NoBom(path.join(BP_DIR, "scripts", "main.js"), buildBpMainJs(false));

  const rpEntries = collectFilesFromDir(RP_DIR);
  writeZipFromFiles(rpEntries, path.join(DIST_BEDROCK, "OmniHUD-Bedrock-GlobalPack.mcpack"));

  const addonEntries = [
    ...collectFilesFromDir(RP_DIR, "OmniHUD_RP"),
    ...collectFilesFromDir(BP_DIR, "OmniHUD_BP")
  ];
  writeZipFromFiles(addonEntries, path.join(DIST_BEDROCK, "OmniHUD-Bedrock-AllInOne.mcaddon"));

  // ==========================================================================
  // Standalone Snowball Weapon Add-On (.mcaddon) — 3D Blender Model + 1-Hit Combo Only
  // ==========================================================================
  const SB_TMP = path.join(ROOT, ".tools", "sb_standalone_bedrock");
  fs.rmSync(SB_TMP, { recursive: true, force: true });
  const sbRp = path.join(SB_TMP, "Snowball_RP");
  const sbBp = path.join(SB_TMP, "Snowball_BP");
  fs.mkdirSync(sbRp, { recursive: true });
  fs.mkdirSync(sbBp, { recursive: true });
  writePng(path.join(sbRp, "pack_icon.png"), iconCanvas);
  writePng(path.join(sbBp, "pack_icon.png"), iconCanvas);
  writeSnowballAssetsToRp(sbRp);
  writeUtf8NoBom(path.join(sbRp, "texts", "en_US.lang"), "item.snowball.name=Snowball\n");
  writeUtf8NoBom(path.join(sbRp, "texts", "th_TH.lang"), "item.snowball.name=Snowball\n");
  writeUtf8NoBom(path.join(sbRp, "manifest.json"), {
    format_version: 2,
    header: {
      name: "Snowball Weapon 3D (Blender Edition)",
      description: "Standalone Blender 3D Snowball Weapon: 1 hit applies Slowness + Fire + Lightning + Death in 3s.",
      uuid: SB_RP_HEADER_UUID,
      version: [5, 0, 0],
      min_engine_version: [1, 20, 0]
    },
    modules: [{ type: "resources", uuid: SB_RP_MODULE_UUID, version: [5, 0, 0] }]
  });
  writeUtf8NoBom(path.join(sbBp, "manifest.json"), {
    format_version: 2,
    header: {
      name: "Snowball Weapon 3D - Behavior",
      description: "Standalone Snowball 1-Hit Lethal Combo (Zero Tick Loop).",
      uuid: SB_BP_HEADER_UUID,
      version: [5, 0, 0],
      min_engine_version: [1, 21, 90]
    },
    modules: [
      { type: "data", uuid: SB_BP_DATA_UUID, version: [1, 0, 0] },
      { type: "script", language: "javascript", uuid: SB_BP_SCRIPT_UUID, version: [1, 0, 0], entry: "scripts/main.js" }
    ],
    dependencies: [
      { module_name: "@minecraft/server", version: "2.0.0" },
      { uuid: SB_RP_HEADER_UUID, version: [5, 0, 0] }
    ]
  });
  writeUtf8NoBom(path.join(sbBp, "scripts", "main.js"), `import { world, system, EquipmentSlot, ItemStack } from "@minecraft/server";

const MARKED_TARGETS = new Set();

function triggerSnowballCombo(target, attacker) {
  if (!target) return;
  try {
    const valid = typeof target.isValid === "function" ? target.isValid() : target.isValid;
    if (!valid) return;
  } catch { return; }

  const tid = target.id;
  if (tid && MARKED_TARGETS.has(tid)) return;
  if (tid) MARKED_TARGETS.add(tid);

  try { target.addEffect("slowness", 80, { amplifier: 3, showParticles: true }); } catch {}
  try { target.setOnFire(5, true); } catch {}
  try { target.dimension.spawnEntity("minecraft:lightning_bolt", target.location); } catch {}
  try {
    if (attacker && attacker.typeId === "minecraft:player") {
      attacker.playSound("random.orb", { pitch: 1.6, volume: 0.65 });
    }
  } catch {}

  system.runTimeout(() => {
    if (tid) MARKED_TARGETS.delete(tid);
    try {
      const ok = typeof target.isValid === "function" ? target.isValid() : target.isValid;
      if (ok) target.kill();
    } catch {}
  }, 60);
}

world.afterEvents.playerSpawn.subscribe((ev) => {
  if (!ev.initialSpawn || !ev.player) return;
  system.runTimeout(() => {
    try {
      const inv = ev.player.getComponent("minecraft:inventory")?.container;
      if (inv) inv.addItem(new ItemStack("minecraft:snowball", 64));
    } catch {}
  }, 10);
});

world.afterEvents.entityHurt.subscribe((ev) => {
  const src = ev.damageSource;
  const attacker = src?.damagingEntity;
  if (!attacker || src?.cause !== "entityAttack" || ev.hurtEntity?.id === attacker.id) return;
  try {
    const eq = attacker.getComponent("minecraft:equippable");
    const held = eq?.getEquipment(EquipmentSlot.Mainhand);
    if (held?.typeId === "minecraft:snowball") {
      triggerSnowballCombo(ev.hurtEntity, attacker);
    }
  } catch {}
});

world.afterEvents.projectileHitEntity.subscribe((ev) => {
  if (ev.projectile?.typeId !== "minecraft:snowball") return;
  const target = ev.getEntityHit()?.entity;
  if (target) triggerSnowballCombo(target, ev.source);
});
`);
  const sbEntries = [
    ...collectFilesFromDir(sbRp, "Snowball_RP"),
    ...collectFilesFromDir(sbBp, "Snowball_BP")
  ];
  writeZipFromFiles(sbEntries, path.join(DIST_BEDROCK, "Snowball-Weapon-Bedrock.mcaddon"));
  fs.rmSync(SB_TMP, { recursive: true, force: true });

  console.log("Generated Bedrock GlobalPack.mcpack, AllInOne.mcaddon & Snowball-Weapon-Bedrock.mcaddon (v5.0.0)");
}

export function buildBpMainJs(isPrebuiltCreativeWorld = false) {
  return `import { world, system, ItemStack, EquipmentSlot, GameMode, EnchantmentTypes } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";

const IS_PREBUILT_CREATIVE_WORLD = ${isPrebuiltCreativeWorld ? "true" : "false"};
const PLAYLIST_PROP = "omnihud:playlist_v4";
const NOW_PLAYING_PROP = "omnihud:now_playing_v4";
const AUTO_KIT_WORLD_PROP = "omnihud:auto_pvp_kit_v4";
const AUTO_RULES_WORLD_PROP = "omnihud:auto_rules_v4";

function getBoolWorldProp(key, fallback) {
  try {
    const val = world.getDynamicProperty(key);
    if (typeof val === "boolean") return val;
  } catch {}
  return fallback;
}

function makeEnchantedItem(itemId, count, enchants) {
  const stack = new ItemStack(itemId, count);
  try {
    const comp = stack.getComponent("minecraft:enchantable");
    if (comp) {
      for (const [id, level] of enchants) {
        try {
          const type = EnchantmentTypes.get(id);
          if (type) comp.addEnchantment({ type, level });
        } catch {}
      }
    }
  } catch {}
  return stack;
}

function giveCrystalPvpKit(player) {
  try {
    const eq = player.getComponent("minecraft:equippable");
    if (eq) {
      eq.setEquipment(EquipmentSlot.Head, makeEnchantedItem("minecraft:netherite_helmet", 1, [["protection", 4], ["unbreaking", 3], ["mending", 1]]));
      eq.setEquipment(EquipmentSlot.Chest, makeEnchantedItem("minecraft:netherite_chestplate", 1, [["protection", 4], ["unbreaking", 3], ["mending", 1]]));
      eq.setEquipment(EquipmentSlot.Legs, makeEnchantedItem("minecraft:netherite_leggings", 1, [["blast_protection", 4], ["unbreaking", 3], ["mending", 1]]));
      eq.setEquipment(EquipmentSlot.Feet, makeEnchantedItem("minecraft:netherite_boots", 1, [["protection", 4], ["feather_falling", 4], ["unbreaking", 3], ["mending", 1]]));
      eq.setEquipment(EquipmentSlot.Offhand, new ItemStack("minecraft:totem_of_undying", 1));
    }
    const inv = player.getComponent("minecraft:inventory")?.container;
    if (inv) {
      inv.setItem(0, makeEnchantedItem("minecraft:netherite_sword", 1, [["sharpness", 5], ["unbreaking", 3], ["mending", 1], ["fire_aspect", 2]]));
      inv.setItem(1, new ItemStack("minecraft:snowball", 64));
      inv.setItem(2, new ItemStack("minecraft:end_crystal", 64));
      inv.setItem(3, new ItemStack("minecraft:obsidian", 64));
      inv.setItem(4, new ItemStack("minecraft:respawn_anchor", 64));
      inv.setItem(5, new ItemStack("minecraft:glowstone", 64));
      inv.setItem(6, new ItemStack("minecraft:enchanted_golden_apple", 64));
      inv.setItem(7, new ItemStack("minecraft:ender_pearl", 16));
      inv.setItem(8, new ItemStack("omnihud:tuner", 1));
      inv.addItem(makeEnchantedItem("minecraft:netherite_pickaxe", 1, [["efficiency", 5], ["unbreaking", 3], ["mending", 1]]));
      inv.addItem(makeEnchantedItem("minecraft:bow", 1, [["power", 5], ["unbreaking", 3], ["infinity", 1]]));
      inv.addItem(new ItemStack("minecraft:arrow", 64));
      inv.addItem(new ItemStack("minecraft:totem_of_undying", 2));
    }
  } catch {}
}

const SNOWBALL_COOLDOWN = new Set();

function applySnowballLethalCombo(target, attacker) {
  if (!target) return;
  try {
    const valid = typeof target.isValid === "function" ? target.isValid() : target.isValid;
    if (!valid) return;
  } catch { return; }

  const tid = target.id;
  if (tid && SNOWBALL_COOLDOWN.has(tid)) return;
  if (tid) SNOWBALL_COOLDOWN.add(tid);

  try { target.addEffect("slowness", 80, { amplifier: 3, showParticles: true }); } catch {}
  try { target.setOnFire(5, true); } catch {}
  try { target.dimension.spawnEntity("minecraft:lightning_bolt", target.location); } catch {}
  try {
    if (attacker && attacker.typeId === "minecraft:player") {
      attacker.playSound("random.orb", { pitch: 1.6, volume: 0.65 });
    }
  } catch {}

  system.runTimeout(() => {
    if (tid) SNOWBALL_COOLDOWN.delete(tid);
    try {
      const ok = typeof target.isValid === "function" ? target.isValid() : target.isValid;
      if (ok) target.kill();
    } catch {}
  }, 60);
}

function applySafeWorldRules() {
  if (!getBoolWorldProp(AUTO_RULES_WORLD_PROP, true)) return;
  try { world.gameRules.keepInventory = true; } catch {}
  try { world.gameRules.doDayLightCycle = false; } catch {}
  try { world.setTimeOfDay(6000); } catch {}
}

function runCmd(player, raw) {
  const clean = String(raw || "").trim().replace(/^\\/+/, "");
  if (!clean) return;
  try {
    player.runCommand(clean);
    player.sendMessage(\`§a[OK] รันคำสั่ง: /\${clean}\`);
  } catch (e) {
    player.sendMessage(\`§c[Error] /\${clean} -> \${e}\`);
  }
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
  const nowPlaying = String(player.getDynamicProperty(NOW_PLAYING_PROP) || "");
  const form = new ActionFormData()
    .title("OmniHUD v4.0 - เมนูคำสั่ง & ตั้งค่า")
    .body(nowPlaying ? \`เพลงที่เลือก: \${nowPlaying}\` : "เลือกหมวดเมนูที่ต้องการใช้งาน:")
    .button("1. เวลา / อากาศ / โหมดเกม / กฎเกม")
    .button("2. เสกม็อบ (/summon ทุกตัว)")
    .button("3. ชุด Crystal PvP / เสกของ / Enchant")
    .button("4. วาร์ป / บัฟยา / จัดการโลก")
    .button("5. พิมพ์คำสั่งอิสระ (ใช้ได้ทุกคำสั่ง)")
    .button("6. วางลิงก์เพลง YouTube & เพลงในเกม")
    .button("7. สลับธีม UI (6 แบบ) & ปุ่มมือถือ");

  const res = await form.show(player);
  if (res.canceled) return;
  if (res.selection === 0) await openTimeAndModeMenu(player);
  else if (res.selection === 1) await openSummonMenu(player);
  else if (res.selection === 2) await openGearMenu(player);
  else if (res.selection === 3) await openWorldUtilityMenu(player);
  else if (res.selection === 4) await openCustomCommandMenu(player);
  else if (res.selection === 5) await openMusicUrlModal(player);
  else if (res.selection === 6) await openThemeGuide(player);
}

async function openTimeAndModeMenu(player) {
  const actions = [
    ["เวลา: เช้า (Sunrise)", "time set sunrise"],
    ["เวลา: กลางวัน (Day)", "time set day"],
    ["เวลา: เที่ยงตรง (Noon)", "time set noon"],
    ["เวลา: เย็น (Sunset)", "time set sunset"],
    ["เวลา: กลางคืน (Night)", "time set night"],
    ["เวลา: เที่ยงคืน (Midnight)", "time set midnight"],
    ["ล็อกกลางวันตลอด (Always Day ON)", "gamerule dodaylightcycle false"],
    ["ปลดล็อกเวลาเดินปกติ", "gamerule dodaylightcycle true"],
    ["โหมด Creative (อมตะ/บินได้)", "gamemode creative @s"],
    ["โหมด Survival (เอาชีวิตรอด)", "gamemode survival @s"],
    ["โหมด Adventure", "gamemode adventure @s"],
    ["โหมด Spectator (ทะลุกำแพง)", "gamemode spectator @s"],
    ["เปิดของไม่ตก (Keep Inventory ON)", "gamerule keepinventory true"],
    ["อากาศแจ่มใส (Weather Clear)", "weather clear"],
    ["ฝนตก (Weather Rain)", "weather rain"],
    ["พายุฟ้าผ่า (Weather Thunder)", "weather thunder"]
  ];
  const form = new ActionFormData().title("เวลา / โหมดเกม / กฎเกม").body("กดปุ่มเพื่อรันคำสั่งทันที:");
  for (const [label] of actions) form.button(label);
  const res = await form.show(player);
  if (res.canceled) return;
  const cmd = actions[res.selection]?.[1];
  if (cmd) runCmd(player, cmd);
}

async function openSummonMenu(player) {
  const mobs = [
    ["พิมพ์ชื่อม็อบ / จำนวนเอง...", null],
    ["End Crystal (คริสตัลระเบิด)", "end_crystal"],
    ["Lightning Bolt (ฟ้าผ่า)", "lightning_bolt"],
    ["Iron Golem", "iron_golem"],
    ["Warden", "warden"],
    ["Wither", "wither"],
    ["Ender Dragon", "ender_dragon"],
    ["Villager", "villager"],
    ["Zombie", "zombie"],
    ["Skeleton", "skeleton"],
    ["Creeper", "creeper"],
    ["Blaze", "blaze"],
    ["Allay", "allay"],
    ["Horse", "horse"],
    ["TNT (จุดระเบิด)", "tnt"]
  ];
  const form = new ActionFormData().title("เสกม็อบ /summon").body("เลือกม็อบที่ต้องการเสกตรงหน้า:");
  for (const [label] of mobs) form.button(label);
  const res = await form.show(player);
  if (res.canceled) return;
  if (res.selection === 0) {
    const customForm = new ModalFormData()
      .title("กำหนด /summon เอง")
      .textField("ชื่อม็อบ / Entity ID (เช่น iron_golem, warden, end_crystal)", "iron_golem")
      .slider("จำนวนที่เสก", 1, 20, { defaultValue: 1, valueStep: 1 })
      .textField("พิกัด X Y Z (เว้นว่าง = ตรงหน้าผู้เล่น)", "~ ~ ~2");
    const cRes = await customForm.show(player);
    if (cRes.canceled) return;
    const entityId = String(cRes.formValues[0] || "").trim() || "iron_golem";
    const count = Math.max(1, Math.min(20, Number(cRes.formValues[1] || 1)));
    const coords = String(cRes.formValues[2] || "").trim() || "~ ~ ~2";
    for (let i = 0; i < count; i++) {
      runCmd(player, \`summon \${entityId} \${coords}\`);
    }
    return;
  }
  const picked = mobs[res.selection]?.[1];
  if (picked) runCmd(player, \`summon \${picked} ~ ~ ~2\`);
}

async function openGearMenu(player) {
  const autoKit = getBoolWorldProp(AUTO_KIT_WORLD_PROP, true);
  const form = new ActionFormData()
    .title("อาวุธ PvP / เสกของ / Enchant")
    .body(\`แจกชุด PvP อัตโนมัติตอนเข้าเกม: \${autoKit ? "เปิดอยู่" : "ปิดอยู่"}\`)
    .button("รับชุดเต็ม Crystal PvP + Enchant ทันที")
    .button(autoKit ? "ปิดแจกชุด PvP ตอนเข้าเกม" : "เปิดแจกชุด PvP ตอนเข้าเกม")
    .button("เสกไอเทมตามชื่อ (/give)")
    .button("Enchant ไอเทมในมือ: Sharpness 5")
    .button("Enchant ไอเทมในมือ: Protection 4")
    .button("Enchant ไอเทมในมือ: Blast Protection 4")
    .button("Enchant ไอเทมในมือ: Unbreaking 3")
    .button("Enchant ไอเทมในมือ: Mending 1")
    .button("Enchant ไอเทมในมือ: Efficiency 5");

  const res = await form.show(player);
  if (res.canceled) return;
  if (res.selection === 0) {
    giveCrystalPvpKit(player);
  } else if (res.selection === 1) {
    const next = !autoKit;
    world.setDynamicProperty(AUTO_KIT_WORLD_PROP, next);
    player.sendMessage(\`§e[OmniHUD] แจกชุด PvP ตอนเข้าเกม: \${next ? "§aเปิด" : "§7ปิด"}\`);
  } else if (res.selection === 2) {
    const items = ["end_crystal", "obsidian", "respawn_anchor", "glowstone", "enchanted_golden_apple", "totem_of_undying", "netherite_sword", "ender_pearl", "command_block", "barrier", "elytra"];
    const gf = new ModalFormData()
      .title("เสกไอเทม (/give)")
      .dropdown("เลือกไอเทมยอดนิยม:", items, { defaultValueIndex: 0 })
      .textField("หรือพิมพ์ Item ID เอง (ถ้าไม่ใช้ช่องบน):", "netherite_sword")
      .slider("จำนวนที่เสก:", 1, 64, { defaultValue: 16, valueStep: 1 });
    const gRes = await gf.show(player);
    if (gRes.canceled) return;
    const picked = items[Number(gRes.formValues[0] || 0)];
    const customId = String(gRes.formValues[1] || "").trim();
    const finalItem = customId || picked;
    const amt = Math.max(1, Math.min(64, Number(gRes.formValues[2] || 1)));
    runCmd(player, \`give @s \${finalItem} \${amt}\`);
  } else {
    const enchCmds = [
      null, null, null,
      "enchant @s sharpness 5",
      "enchant @s protection 4",
      "enchant @s blast_protection 4",
      "enchant @s unbreaking 3",
      "enchant @s mending 1",
      "enchant @s efficiency 5"
    ];
    runCmd(player, enchCmds[res.selection]);
  }
}

async function openWorldUtilityMenu(player) {
  const cmds = [
    ["บัฟ: Speed II + Strength II", ["effect @s speed 300 1", "effect @s strength 300 1"]],
    ["บัฟ: Regeneration III + Resistance IV", ["effect @s regeneration 120 2", "effect @s resistance 300 3"]],
    ["บัฟ: Night Vision + Fire Resistance", ["effect @s night_vision 600 0", "effect @s fire_resistance 600 0"]],
    ["ล้างบัฟยาทั้งหมด (/effect clear)", ["effect @s clear"]],
    ["เพิ่มเลเวล +100 Level (/xp 100L)", ["xp 100L @s"]],
    ["ตั้งจุดเกิดโลกตรงนี้ (/setworldspawn)", ["setworldspawn ~ ~ ~"]],
    ["ปูพื้นสนามประลอง Obsidian 11x11", ["fill ~-5 ~-1 ~-5 ~5 ~-1 ~5 obsidian"]],
    ["ลบม็อบรอบตัวทั้งหมด (/kill @e[type=!player])", ["kill @e[type=!player]"]],
    ["หาหมู่บ้านใกล้ที่สุด (/locate structure village)", ["locate structure village"]],
    ["หา Ancient City (/locate structure ancient_city)", ["locate structure ancient_city"]],
    ["วาร์ปไปพิกัด 0 100 0", ["tp @s 0 100 0"]]
  ];
  const form = new ActionFormData().title("วาร์ป / บัฟยา / จัดการโลก").body("เลือกคำสั่งที่ต้องการ:");
  for (const [label] of cmds) form.button(label);
  const res = await form.show(player);
  if (res.canceled) return;
  const list = cmds[res.selection]?.[1];
  if (list) for (const c of list) runCmd(player, c);
}

async function openCustomCommandMenu(player) {
  const templates = [
    "(พิมพ์คำสั่งเองในช่องล่าง)",
    "gamemode creative @s",
    "gamemode survival @s",
    "time set day",
    "gamerule dodaylightcycle false",
    "gamerule keepinventory true",
    "summon end_crystal ~ ~ ~2",
    "summon lightning_bolt ~ ~ ~4",
    "summon warden ~ ~ ~5",
    "give @s command_block 1",
    "give @s barrier 64",
    "effect @s speed 300 2",
    "tp @s ~ ~20 ~",
    "fill ~-5 ~-1 ~-5 ~5 ~-1 ~5 obsidian",
    "locate structure village",
    "kill @e[type=!player]",
    "weather clear",
    "xp 100L @s"
  ];
  const form = new ModalFormData()
    .title("รันคำสั่ง Minecraft ทุกคำสั่ง")
    .dropdown("แม่แบบคำสั่งด่วน (หรือพิมพ์เองช่องล่าง):", templates, { defaultValueIndex: 0 })
    .textField("พิมพ์คำสั่ง (ไม่ต้องใส่ / ก็ได้):", "เช่น /summon wither ~ ~ ~5 หรือ /time set noon");
  const res = await form.show(player);
  if (res.canceled) return;
  const tmpl = res.formValues[0] > 0 ? templates[res.formValues[0]] : "";
  const typed = String(res.formValues[1] || "").trim();
  const cmd = typed || tmpl;
  if (cmd) runCmd(player, cmd);
}

async function openMusicUrlModal(player) {
  const list = loadPlaylist(player);
  const curUrl = list[0]?.url || "https://www.youtube.com/watch?v=K4DyBUG242c";
  const form = new ModalFormData()
    .title("OmniHUD - ใส่ลิงก์เพลง YouTube")
    .textField("ช่องวางลิงก์ YouTube (วาง URL ตรงนี้):", "https://www.youtube.com/watch?v=...", { defaultValue: curUrl })
    .textField("ชื่อเพลง (เว้นว่างได้):", "My Music Track")
    .dropdown("การเล่นเพลง:", [
      "บันทึกลิงก์เพลงนี้ (เปิดฟังต่อเนื่องผ่านเว็บ Companion)",
      "เล่นเพลง Track 1 ในเกม (จาก .mcpack เพลง)",
      "เล่นเพลง Track 2 ในเกม",
      "หยุดเพลงทั้งหมด (Stop Sound)"
    ], { defaultValueIndex: 0 });

  const res = await form.show(player);
  if (res.canceled) return;
  const url = String(res.formValues[0] || "").trim();
  const title = String(res.formValues[1] || "").trim() || url || "YouTube Track";
  const mode = Number(res.formValues[2] || 0);

  if (url) {
    list.unshift({ name: title, url });
    savePlaylist(player, list);
    player.setDynamicProperty(NOW_PLAYING_PROP, title);
    player.sendMessage(\`§b[OmniHUD Music] บันทึกลิงก์เพลงแล้ว: \${title}\`);
  }
  if (mode === 1 || mode === 2) {
    try {
      player.runCommand("stopsound @s");
      player.playSound(\`omnihud.music.track\${mode}\`, { volume: 1.0, pitch: 1.0 });
      player.sendMessage(\`§a[OmniHUD Music] กำลังเล่น Track \${mode}\`);
    } catch {}
  } else if (mode === 3) {
    try { player.runCommand("stopsound @s"); } catch {}
    player.setDynamicProperty(NOW_PLAYING_PROP, "");
  }
}

async function openThemeGuide(player) {
  const form = new ActionFormData()
    .title("สลับธีม UI (6 แบบ) & ปุ่มมือถือ")
    .body("1) สลับ 6 ธีมทั้งเกม: ออกไปหน้า Settings -> Global Resources -> กด OmniHUD Studio v4.0 -> กดรูปฟันเฟือง\\n2) ย้าย/ปรับขนาดปุ่มมือถือ: Settings -> Touch -> Customize Controls");
  form.button("ปิด");
  await form.show(player);
}

world.afterEvents.playerSpawn.subscribe((ev) => {
  if (!ev.initialSpawn || !ev.player) return;
  const player = ev.player;
  system.runTimeout(() => {
    applySafeWorldRules();
    if (IS_PREBUILT_CREATIVE_WORLD) {
      try { player.setGameMode(GameMode.creative); } catch {}
      try {
        if (Math.abs(player.location.x - (-3)) < 30 && Math.abs(player.location.z - 4) < 30) {
          player.teleport({ x: 256.5, y: 4, z: 256.5 });
        }
      } catch {}
    }
    if (getBoolWorldProp(AUTO_KIT_WORLD_PROP, true)) {
      giveCrystalPvpKit(player);
    }
  }, 12);
});

world.afterEvents.itemUse.subscribe((ev) => {
  const { source: player, itemStack } = ev;
  if (!player || !itemStack) return;
  const id = itemStack.typeId;
  if (id === "omnihud:tuner" || (player.isSneaking && (id === "minecraft:compass" || id === "minecraft:clock"))) {
    system.run(() => openMainMenu(player));
  }
});

world.afterEvents.entityHurt.subscribe((ev) => {
  const src = ev.damageSource;
  const attacker = src?.damagingEntity;
  if (!attacker || src?.cause !== "entityAttack" || ev.hurtEntity?.id === attacker.id) return;
  try {
    const eq = attacker.getComponent("minecraft:equippable");
    const held = eq?.getEquipment(EquipmentSlot.Mainhand);
    if (held?.typeId === "minecraft:snowball") {
      applySnowballLethalCombo(ev.hurtEntity, attacker);
    }
  } catch {}
});

world.afterEvents.projectileHitEntity.subscribe((ev) => {
  if (ev.projectile?.typeId !== "minecraft:snowball") return;
  const target = ev.getEntityHit()?.entity;
  if (target) applySnowballLethalCombo(target, ev.source);
});

system.afterEvents.scriptEventReceive.subscribe((ev) => {
  if (ev.id === "omnihud:menu" && ev.sourceEntity?.typeId === "minecraft:player") {
    const player = ev.sourceEntity;
    system.run(() => openMainMenu(player));
  } else if (ev.id === "omnihud:kit" && ev.sourceEntity?.typeId === "minecraft:player") {
    const player = ev.sourceEntity;
    system.run(() => giveCrystalPvpKit(player));
  }
});
`;
}

// ============================================================================
// 5. Authentic Dark-Mode Container Recolorer for Java Edition
// ============================================================================
function recolorVanillaGuiPng(vanillaImg, theme) {
  const out = createCanvas(vanillaImg.w, vanillaImg.h);
  const cOutline = hexToRgba(theme.outline);
  const cSlotShadow = hexToRgba(theme.slotShadow);
  const cBevelDark = hexToRgba(theme.bevelDark);
  const cSlotBg = hexToRgba(theme.slotBg);
  const cPanel = hexToRgba(theme.panelBg);
  const cBevelLight = hexToRgba(theme.bevelLight);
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
      } else if (r <= 72) {
        mapped = cSlotShadow;
      } else if (r <= 112) {
        mapped = cBevelDark;
      } else if (r <= 165) {
        mapped = cSlotBg;
      } else if (r <= 220) {
        mapped = cPanel;
      } else {
        mapped = cBevelLight;
      }
      dst[i] = mapped[0];
      dst[i + 1] = mapped[1];
      dst[i + 2] = mapped[2];
      dst[i + 3] = a;
    } else {
      dst[i] = r;
      dst[i + 1] = g;
      dst[i + 2] = b;
      dst[i + 3] = a;
    }
  }
  return out;
}

function generateJavaPacksAndModAssets() {
  const targets = [JAVA_COMMON_RES, JAVA_263_RES, JAVA_120_RES];
  const iconCanvas = generateModIcon(256);

  const vanilla26Entries = readZipEntriesFromFile(JAR_263, "assets/minecraft/textures/gui/");
  const vanilla120Entries = readZipEntriesFromFile(JAR_120, "assets/minecraft/textures/gui/");

  const containerKeys = [];
  for (const k of vanilla26Entries.keys()) {
    if (k.startsWith("assets/minecraft/textures/gui/container/") && k.endsWith(".png")) {
      containerKeys.push(k.slice("assets/minecraft/textures/gui/".length));
    }
  }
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
  const sbTex3d = fs.readFileSync(path.join(BLENDER_SNOWBALL_DIR, "snowball_3d_tex.png"));
  const sbIcon = fs.readFileSync(path.join(BLENDER_SNOWBALL_DIR, "snowball_icon_16.png"));
  const sbJavaModel = fs.readFileSync(path.join(BLENDER_SNOWBALL_DIR, "java_snowball_3d.json"));

  for (const resDir of targets) {
    const themesRoot = path.join(resDir, "assets", "omnihud", "textures", "themes");
    fs.rmSync(themesRoot, { recursive: true, force: true });
    writePng(path.join(resDir, "omnihud.png"), iconCanvas);

    // Bundle Blender 3D Snowball model & Snowball sprite into each Java mod
    fs.mkdirSync(path.join(resDir, "assets", "omnihud", "textures", "item"), { recursive: true });
    fs.mkdirSync(path.join(resDir, "assets", "minecraft", "textures", "item"), { recursive: true });
    fs.mkdirSync(path.join(resDir, "assets", "minecraft", "models", "item"), { recursive: true });
    fs.writeFileSync(path.join(resDir, "assets", "omnihud", "textures", "item", "snowball_3d.png"), sbTex3d);
    fs.writeFileSync(path.join(resDir, "assets", "minecraft", "textures", "item", "snowball.png"), sbIcon);
    if (resDir === JAVA_263_RES) {
      fs.mkdirSync(path.join(resDir, "assets", "omnihud", "models", "item"), { recursive: true });
      fs.mkdirSync(path.join(resDir, "assets", "minecraft", "items"), { recursive: true });
      fs.writeFileSync(path.join(resDir, "assets", "omnihud", "models", "item", "snowball_3d.json"), sbJavaModel);
      writeUtf8NoBom(path.join(resDir, "assets", "minecraft", "items", "snowball.json"), {
        model: {
          type: "minecraft:select",
          property: "minecraft:display_context",
          cases: [
            { when: ["gui"], model: { type: "minecraft:model", model: "minecraft:item/snowball" } }
          ],
          fallback: { type: "minecraft:model", model: "omnihud:item/snowball_3d" }
        }
      });
    } else {
      fs.writeFileSync(path.join(resDir, "assets", "minecraft", "models", "item", "snowball.json"), sbJavaModel);
    }

    for (const theme of Object.values(THEMES)) {
      if (theme.id === "VANILLA_CLASSIC") continue;
      const slug = theme.id.toLowerCase();
      const base = path.join(themesRoot, slug);

      const hb = createCanvas(182, 22);
      const hbSlot = drawHotbarSlot(theme);
      for (let s = 0; s < 9; s++) {
        blitRegion(hb, hbSlot, 1 + s * 20, 0);
      }
      fillRect(hb, 0, 0, 1, 22, hexToRgba(theme.outline));
      fillRect(hb, 181, 0, 1, 22, hexToRgba(theme.outline));
      writePng(path.join(base, "hotbar.png"), hb);
      writePng(path.join(base, "hotbar_selection.png"), drawSelectedHotbarSlot(theme, 23));
      writePng(path.join(base, "hotbar_offhand_left.png"), drawHotbarOffhand(theme));
      writePng(path.join(base, "hotbar_offhand_right.png"), drawHotbarOffhand(theme));

      writePng(path.join(base, "button_normal.png"), drawCleanButton8(theme, "normal", 200, 20));
      writePng(path.join(base, "button_hover.png"), drawCleanButton8(theme, "hover", 200, 20));
      writePng(path.join(base, "panel.png"), drawBeveledPanel16(theme, true));
      writePng(path.join(base, "slot.png"), drawRecessedSlot5(theme, "normal"));

      for (const [rel, tmpl] of decodedTemplates.entries()) {
        writePng(path.join(base, rel), recolorVanillaGuiPng(tmpl, theme));
      }

      if (resDir === JAVA_120_RES && vanillaWidgets120) {
        const widgets = recolorVanillaGuiPng(vanillaWidgets120, theme);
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

        // Also update native widgets.png top hotbar ONLY (keeps vanilla menu buttons y>=46 intact for 100+ FPS)
        if (theme.id === "CYBER_NEON") {
          const hybridWidgets = createCanvas(vanillaWidgets120.w, vanillaWidgets120.h);
          vanillaWidgets120.data.copy(hybridWidgets.data);
          fillRect(hybridWidgets, 0, 0, 182, 46, [0, 0, 0, 0]);
          blitRegion(hybridWidgets, widgets, 0, 0, 0, 0, 182, 46);
          writePng(path.join(resDir, "assets", "minecraft", "textures", "gui", "widgets.png"), hybridWidgets);
        }
      } else if (theme.id === "CYBER_NEON") {
        // Native GUI Sprite Atlas hotbar (1.21.1 & 26.3 -> ZERO per-frame blitSprite mixin overhead!)
        const hudDir = path.join(resDir, "assets", "minecraft", "textures", "gui", "sprites", "hud");
        writePng(path.join(hudDir, "hotbar.png"), hb);
        writePng(path.join(hudDir, "hotbar_selection.png"), drawSelectedHotbarSlot(theme, 23));
        writePng(path.join(hudDir, "hotbar_offhand_left.png"), drawHotbarOffhand(theme));
        writePng(path.join(hudDir, "hotbar_offhand_right.png"), drawHotbarOffhand(theme));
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
  console.log(`Generated ${decodedTemplates.size} clean beveled container textures x 5 themes across all 3 Java resource trees.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))) {
  generateBedrockPacks();
  generateJavaPacksAndModAssets();
}
