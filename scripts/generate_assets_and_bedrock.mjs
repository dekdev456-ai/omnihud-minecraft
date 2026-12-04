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

// Fresh v6.1.0 deterministic UUIDs (Hex 0-9 a-f ONLY! 2s Vortex-Lift + Lightning radarplayyer)
export const RP_HEADER_UUID = "a61b2c30-de50-4a90-b120-202606100001";
const RP_MODULE_UUID = "a61b2c30-de50-4a90-b120-202606100002";
export const BP_HEADER_UUID = "a61b2c30-de50-4a90-b120-202606100003";
const BP_DATA_UUID   = "a61b2c30-de50-4a90-b120-202606100004";
const BP_SCRIPT_UUID = "a61b2c30-de50-4a90-b120-202606100005";

// Standalone bat + radarplayyer Weapon UUIDs
const SB_RP_HEADER_UUID = "b61c3d40-ef60-4b80-a230-202606100011";
const SB_RP_MODULE_UUID = "b61c3d40-ef60-4b80-a230-202606100012";
const SB_BP_HEADER_UUID = "b61c3d40-ef60-4b80-a230-202606100013";
const SB_BP_DATA_UUID   = "b61c3d40-ef60-4b80-a230-202606100014";
const SB_BP_SCRIPT_UUID = "b61c3d40-ef60-4b80-a230-202606100015";
const BLENDER_BAT_DIR = path.join(ROOT, "assets-3d", "bat");
const BLENDER_RADAR_DIR = path.join(ROOT, "assets-3d", "radar");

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
// 2. Original 6 HUD & Container Palettes (Dark & Classic UI)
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

// 5x5 recessed Minecraft slot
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

// Seamless classic tab chrome (12x11 Top, 11x12 Side)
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
function writeThemeTexturesToDir(texDir, theme, writeJson = true) {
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
    if (writeJson) writeUtf8NoBom(path.join(texDir, `${name}.json`), ns4_16);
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
    if (writeJson) writeUtf8NoBom(path.join(texDir, `${name}.json`), ns4_16);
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
    if (writeJson) writeUtf8NoBom(path.join(texDir, `${name}.json`), ns1_5);
  }
  for (const name of ["cell_image_invert", "recipe_book_light_button"]) {
    writePng(path.join(texDir, `${name}.png`), slotLBtn);
    if (writeJson) writeUtf8NoBom(path.join(texDir, `${name}.json`), ns1_5);
  }
  for (const name of ["cell_image_darkgrey", "cell_image_lock", "slot_disabled", "recipe_book_dark_button", "enchanting_dark_background"]) {
    writePng(path.join(texDir, `${name}.png`), slotDBtn);
    if (writeJson) writeUtf8NoBom(path.join(texDir, `${name}.json`), ns1_5);
  }
  writePng(path.join(texDir, "cell_image_red.png"), slotRed);
  if (writeJson) writeUtf8NoBom(path.join(texDir, "cell_image_red.json"), ns1_5);
  writePng(path.join(texDir, "bg_slot_dark.png"), slotDark);
  if (writeJson) writeUtf8NoBom(path.join(texDir, "bg_slot_dark.json"), ns1_5);
  writePng(path.join(texDir, "slot_invert.png"), slotInv);
  if (writeJson) writeUtf8NoBom(path.join(texDir, "slot_invert.json"), ns1_5);

  for (const name of [
    "highlight_slot", "focus_border_selected", "pocket_ui_highlight_slot",
    "pocket_ui_highlight_selected_slot", "recipe_book_touch_cell_selected",
    "recipe_book_dark_button_pressed", "slot_enabled_hover", "edit_box_indent_hover", "enchanting_active_background"
  ]) {
    writePng(path.join(texDir, `${name}.png`), name.includes("highlight") ? slotHi : slotSel);
    if (writeJson) writeUtf8NoBom(path.join(texDir, `${name}.json`), ns1_5);
  }

  // Seamless Tabs
  for (const pos of ["", "LeftMost", "RightMost"]) {
    const tf = `TabTopFront${pos}`;
    const tb = `TabTopBack${pos}`;
    writePng(path.join(texDir, `${tf}.png`), drawSeamlessTab(theme, "top", true, false));
    if (writeJson) writeUtf8NoBom(path.join(texDir, `${tf}.json`), ns4_top);
    writePng(path.join(texDir, `${tf}Hover.png`), drawSeamlessTab(theme, "top", true, true));
    if (writeJson) writeUtf8NoBom(path.join(texDir, `${tf}Hover.json`), ns4_top);
    writePng(path.join(texDir, `${tb}.png`), drawSeamlessTab(theme, "top", false, false));
    if (writeJson) writeUtf8NoBom(path.join(texDir, `${tb}.json`), ns4_top);
    writePng(path.join(texDir, `${tb}Hover.png`), drawSeamlessTab(theme, "top", false, true));
    if (writeJson) writeUtf8NoBom(path.join(texDir, `${tb}Hover.json`), ns4_top);
  }
  for (const side of ["Left", "Right"]) {
    const dir = side.toLowerCase();
    for (const pos of ["", "TopMost", "BottomMost"]) {
      const tf = `Tab${side}Front${pos}`;
      const tb = `Tab${side}Back${pos}`;
      writePng(path.join(texDir, `${tf}.png`), drawSeamlessTab(theme, dir, true, false));
      if (writeJson) writeUtf8NoBom(path.join(texDir, `${tf}.json`), ns4_side);
      writePng(path.join(texDir, `${tf}Hover.png`), drawSeamlessTab(theme, dir, true, true));
      if (writeJson) writeUtf8NoBom(path.join(texDir, `${tf}Hover.json`), ns4_side);
      writePng(path.join(texDir, `${tb}.png`), drawSeamlessTab(theme, dir, false, false));
      if (writeJson) writeUtf8NoBom(path.join(texDir, `${tb}.json`), ns4_side);
      writePng(path.join(texDir, `${tb}Hover.png`), drawSeamlessTab(theme, dir, false, true));
      if (writeJson) writeUtf8NoBom(path.join(texDir, `${tb}Hover.json`), ns4_side);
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

  // IMPORTANT: Bedrock auto-selects subpacks[0] by default! Put Dark-Mode cyber_neon_mobile FIRST so textures apply out of the box!
  const subpacks = [
    { folder_name: "cyber_neon_mobile", name: "Midnight Slate + Mobile HUD (Default)", theme: THEMES.CYBER_NEON,      hotbarOffset: [0, -18], paperdollOffset: [16, 18] },
    { folder_name: "cyber_neon_claw",   name: "Midnight Slate + 3-4 Finger Claw",    theme: THEMES.CYBER_NEON,      hotbarOffset: [0, -28], paperdollOffset: [18, 22] },
    { folder_name: "cyber_neon_pc",     name: "Midnight Slate + PC HUD",             theme: THEMES.CYBER_NEON,      hotbarOffset: [0, -4],  paperdollOffset: [15, 15] },
    { folder_name: "dark_glass",        name: "Obsidian Dark + Balanced HUD",        theme: THEMES.DARK_GLASS,      hotbarOffset: [0, -8],  paperdollOffset: [15, 15] },
    { folder_name: "crimson_fire",      name: "Crimson Velvet + Mobile HUD",         theme: THEMES.CRIMSON_FIRE,    hotbarOffset: [0, -18], paperdollOffset: [16, 18] },
    { folder_name: "royal_gold",        name: "Nordic Gold + Balanced HUD",          theme: THEMES.ROYAL_GOLD,      hotbarOffset: [0, -8],  paperdollOffset: [15, 15] },
    { folder_name: "sakura_pastel",     name: "Sakura Night + Balanced HUD",         theme: THEMES.SAKURA_PASTEL,   hotbarOffset: [0, -8],  paperdollOffset: [15, 15] },
    { folder_name: "vanilla_mobile",    name: "Vanilla Classic + Mobile HUD",        theme: THEMES.VANILLA_CLASSIC, hotbarOffset: [0, -18], paperdollOffset: [16, 18] }
  ];

  const rpManifest = {
    format_version: 2,
    header: {
      name: "OmniHUD v6.1 — Resource Pack (HUD & Weapons)",
      description: "OmniHUD v6.1 Dark & Classic UI Themes, HUD Layout, and 3D bat + radarplayyer Models.",
      uuid: RP_HEADER_UUID,
      version: [6, 1, 0],
      min_engine_version: [1, 20, 0]
    },
    modules: [
      {
        type: "resources",
        uuid: RP_MODULE_UUID,
        version: [6, 1, 0]
      }
    ],
    subpacks: subpacks.map((sp) => ({
      folder_name: sp.folder_name,
      name: sp.name,
      memory_tier: 0
    }))
  };
  writeUtf8NoBom(path.join(RP_DIR, "manifest.json"), rpManifest);

  writeThemeTexturesToDir(path.join(RP_DIR, "textures", "ui"), THEMES.CYBER_NEON, true);
  writeUtf8NoBom(
    path.join(RP_DIR, "ui", "_global_variables.json"),
    buildGlobalVariables(THEMES.CYBER_NEON, [0, -18], [16, 18])
  );

  // Per-theme live assets for instant in-game switching via OmniHUD Menu (no Global Resources needed!)
  const liveThemeSlugs = [
    { idx: 1, slug: "cyber_neon",      theme: THEMES.CYBER_NEON },
    { idx: 2, slug: "dark_glass",      theme: THEMES.DARK_GLASS },
    { idx: 3, slug: "crimson_fire",    theme: THEMES.CRIMSON_FIRE },
    { idx: 4, slug: "royal_gold",      theme: THEMES.ROYAL_GOLD },
    { idx: 5, slug: "sakura_pastel",   theme: THEMES.SAKURA_PASTEL },
    { idx: 6, slug: "vanilla_classic", theme: THEMES.VANILLA_CLASSIC }
  ];
  for (const lt of liveThemeSlugs) {
    const ltDir = path.join(RP_DIR, "textures", "ui", "themes", lt.slug);
    writePng(path.join(ltDir, "dialog_bg.png"), drawBeveledPanel16(lt.theme, true));
    writeUtf8NoBom(path.join(ltDir, "dialog_bg.json"), { nineslice_size: 4, base_size: [16, 16] });
    writePng(path.join(ltDir, "hotbar_cell.png"), drawHotbarSlot(lt.theme));
    writePng(path.join(ltDir, "selected_hotbar_slot.png"), drawSelectedHotbarSlot(lt.theme, 24));
  }

  for (const sp of subpacks) {
    const spDir = path.join(RP_DIR, "subpacks", sp.folder_name);
    if (sp.theme !== THEMES.CYBER_NEON) {
      writeThemeTexturesToDir(path.join(spDir, "textures", "ui"), sp.theme, false);
    }
    writeUtf8NoBom(
      path.join(spDir, "ui", "_global_variables.json"),
      buildGlobalVariables(sp.theme, sp.hotbarOffset, sp.paperdollOffset)
    );
  }

  // UI definitions: Pure crash-free HUD offsets + Mojang-compliant Large-Font Server Forms (zero custom view bindings!)
  writeUtf8NoBom(path.join(RP_DIR, "ui", "_ui_defs.json"), {
    ui_defs: ["ui/hud_screen.json", "ui/server_form.json"]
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

  writeUtf8NoBom(path.join(RP_DIR, "ui", "server_form.json"), {
    namespace: "server_form",
    "long_form@common_dialogs.main_panel_no_buttons": {
      "$title_panel": "common_dialogs.standard_title_label",
      "$title_size": ["100% - 18px", 12],
      "$title_max_size": ["100% - 18px", 12],
      "size": [292, 220],
      "max_size": ["94%", "92%"],
      "$text_name": "#title_text",
      "$title_text_binding_type": "none",
      "$child_control": "server_form.long_form_panel",
      "layer": 2
    },
    "custom_form@common_dialogs.main_panel_no_buttons": {
      "$title_panel": "common_dialogs.standard_title_label",
      "$title_size": ["100% - 18px", 12],
      "$title_max_size": ["100% - 18px", 12],
      "size": [292, 220],
      "max_size": ["94%", "92%"],
      "$text_name": "#title_text",
      "$title_text_binding_type": "none",
      "$child_control": "server_form.custom_form_panel",
      "layer": 2
    },
    long_form_scrolling_content: {
      type: "stack_panel",
      size: ["100% - 4px", "100%c"],
      orientation: "vertical",
      anchor_from: "top_left",
      anchor_to: "top_left",
      controls: [
        {
          label_offset_panel: {
            type: "panel",
            size: ["100%", "100%c"],
            controls: [
              {
                main_label: {
                  type: "label",
                  offset: [4, 4],
                  font_scale_factor: 1.2,
                  color: "$main_header_text_color",
                  shadow: true,
                  size: ["100% - 8px", "default"],
                  anchor_from: "top_left",
                  anchor_to: "top_left",
                  text: "#form_text"
                }
              }
            ]
          }
        },
        { padding: { type: "panel", size: ["100%", 6] } },
        {
          wrapping_panel: {
            type: "panel",
            size: ["100%", "100%c"],
            controls: [{ "long_form_dynamic_buttons_panel@server_form.long_form_dynamic_buttons_panel": {} }]
          }
        }
      ]
    },
    dynamic_button: {
      type: "stack_panel",
      size: ["100%", 34],
      orientation: "horizontal",
      controls: [
        {
          panel_name: {
            type: "panel",
            size: [34, "100%c"],
            bindings: [
              {
                binding_type: "view",
                source_control_name: "image",
                resolve_sibling_scope: true,
                source_property_name: "(not (#texture = ''))",
                target_property_name: "#visible"
              }
            ],
            controls: [
              {
                image: {
                  type: "image",
                  layer: 2,
                  size: [32, 32],
                  offset: [0, 1],
                  bindings: [
                    { binding_name: "#form_button_texture", binding_name_override: "#texture", binding_type: "collection", binding_collection_name: "form_buttons" },
                    { binding_name: "#form_button_texture_file_system", binding_name_override: "#texture_file_system", binding_type: "collection", binding_collection_name: "form_buttons" },
                    { binding_type: "view", source_property_name: "(not ((#texture = '') or (#texture = 'loading')))", target_property_name: "#visible" }
                  ]
                }
              },
              {
                "progress@progress.progress_loading_bars": {
                  size: [30, 4],
                  offset: [-2, 16],
                  bindings: [
                    { binding_type: "view", source_control_name: "image", resolve_sibling_scope: true, source_property_name: "(#texture = 'loading')", target_property_name: "#visible" }
                  ]
                }
              }
            ]
          }
        },
        {
          "form_button@common_buttons.dark_text_button": {
            "$pressed_button_name": "button.form_button_click",
            "anchor_from": "top_left",
            "anchor_to": "top_left",
            "size": ["fill", 34],
            "$button_text": "#form_button_text",
            "$button_font_scale_factor": 1.18,
            "$button_text_binding_type": "collection",
            "$button_text_grid_collection_name": "form_buttons",
            "$button_text_max_size": ["100% - 8px", 24],
            "bindings": [{ binding_type: "collection_details", binding_collection_name: "form_buttons" }]
          }
        }
      ]
    },
    custom_form_scrolling_content: {
      type: "stack_panel",
      size: ["100% - 4px", "100%c"],
      offset: [2, 0],
      orientation: "vertical",
      anchor_from: "top_left",
      anchor_to: "top_left",
      controls: [
        { "generated_form@server_form.generated_contents": {} },
        {
          "submit_button@common_buttons.dark_text_button": {
            "$pressed_button_name": "button.submit_custom_form",
            "anchor_from": "top_left",
            "anchor_to": "top_left",
            "size": ["100%", 34],
            "$button_text": "#submit_text",
            "$button_font_scale_factor": 1.18,
            "$button_text_max_size": ["100% - 8px", 24],
            "$button_text_binding_type": "global",
            "$button_binding_condition": "once",
            "bindings": [{ binding_name: "#submit_button_visible", binding_name_override: "#visible" }]
          }
        }
      ]
    }
  });

  // Bundle Blender 5.3 3D bat + radarplayyer Models & Sprites
  const batTex3d = fs.readFileSync(path.join(BLENDER_BAT_DIR, "bat_3d_tex.png"));
  const batIcon = fs.readFileSync(path.join(BLENDER_BAT_DIR, "bat_icon_16.png"));
  const batGeo = fs.readFileSync(path.join(BLENDER_BAT_DIR, "bedrock_bat.geo.json"));
  const batAttach = fs.readFileSync(path.join(BLENDER_BAT_DIR, "bedrock_bat.attachable.json"));
  const batAnim = fs.readFileSync(path.join(BLENDER_BAT_DIR, "bedrock_bat.animation.json"));

  const rdTex3d = fs.readFileSync(path.join(BLENDER_RADAR_DIR, "radar_3d_tex.png"));
  const rdIcon = fs.readFileSync(path.join(BLENDER_RADAR_DIR, "radar_icon_16.png"));
  const rdGeo = fs.readFileSync(path.join(BLENDER_RADAR_DIR, "bedrock_radar.geo.json"));
  const rdAttach = fs.readFileSync(path.join(BLENDER_RADAR_DIR, "bedrock_radar.attachable.json"));
  const rdAnim = fs.readFileSync(path.join(BLENDER_RADAR_DIR, "bedrock_radar.animation.json"));

  const writeWeaponAssetsToRp = (rpRoot) => {
    fs.mkdirSync(path.join(rpRoot, "textures", "entity"), { recursive: true });
    fs.mkdirSync(path.join(rpRoot, "textures", "items"), { recursive: true });
    fs.mkdirSync(path.join(rpRoot, "models", "entity"), { recursive: true });
    fs.mkdirSync(path.join(rpRoot, "attachables"), { recursive: true });
    fs.mkdirSync(path.join(rpRoot, "animations"), { recursive: true });
    fs.writeFileSync(path.join(rpRoot, "textures", "entity", "bat_3d.png"), batTex3d);
    fs.writeFileSync(path.join(rpRoot, "textures", "items", "bat.png"), batIcon);
    fs.writeFileSync(path.join(rpRoot, "models", "entity", "bat_hand.geo.json"), batGeo);
    fs.writeFileSync(path.join(rpRoot, "attachables", "bat.entity.json"), batAttach);
    fs.writeFileSync(path.join(rpRoot, "animations", "bat_hand.animation.json"), batAnim);
    fs.writeFileSync(path.join(rpRoot, "textures", "entity", "radar_3d.png"), rdTex3d);
    fs.writeFileSync(path.join(rpRoot, "textures", "items", "radarplayyer.png"), rdIcon);
    fs.writeFileSync(path.join(rpRoot, "models", "entity", "radar_hand.geo.json"), rdGeo);
    fs.writeFileSync(path.join(rpRoot, "attachables", "radarplayyer.entity.json"), rdAttach);
    fs.writeFileSync(path.join(rpRoot, "animations", "radar_hand.animation.json"), rdAnim);
  };
  writeWeaponAssetsToRp(RP_DIR);

  writePng(path.join(RP_DIR, "textures", "items", "omnihud_tuner.png"), generateTunerItemIcon16());
  writeUtf8NoBom(path.join(RP_DIR, "textures", "item_texture.json"), {
    resource_pack_name: "omnihud",
    texture_name: "atlas.items",
    texture_data: {
      omnihud_tuner: {
        textures: "textures/items/omnihud_tuner"
      },
      bat: {
        textures: "textures/items/bat"
      },
      radarplayyer: {
        textures: "textures/items/radarplayyer"
      }
    }
  });
  writeUtf8NoBom(path.join(RP_DIR, "texts", "en_US.lang"), "item.omnihud:tuner=OmniHUD Command & Studio Menu\nitem.omnihud:bat=bat\nitem.omnihud:radarplayyer=radarplayyer\n");
  writeUtf8NoBom(path.join(RP_DIR, "texts", "th_TH.lang"), "item.omnihud:tuner=เมนูคำสั่งและตั้งค่า OmniHUD\nitem.omnihud:bat=bat\nitem.omnihud:radarplayyer=radarplayyer\n");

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
      name: "OmniHUD v6.1 — Behavior Pack (Weapons, Menu & PvP)",
      description: "OmniHUD v6.1 In-Game Settings Menu, 3D bat 1-Hit Kill, radarplayyer 2s Vortex-Lift + Lightning Bomb, PvP Kit & Stocked House.",
      uuid: BP_HEADER_UUID,
      version: [6, 1, 0],
      min_engine_version: [1, 21, 90]
    },
    modules: [
      { type: "data", uuid: BP_DATA_UUID, version: [1, 0, 0] },
      { type: "script", language: "javascript", uuid: BP_SCRIPT_UUID, version: [1, 0, 0], entry: "scripts/main.js" }
    ],
    dependencies: [
      { module_name: "@minecraft/server", version: "2.0.0" },
      { module_name: "@minecraft/server-ui", version: "2.0.0" }
    ]
  };
  writeUtf8NoBom(path.join(BP_DIR, "manifest.json"), bpManifest);

  const batItemDef = {
    format_version: "1.21.90",
    "minecraft:item": {
      description: {
        identifier: "omnihud:bat",
        menu_category: { category: "equipment" }
      },
      components: {
        "minecraft:icon": "bat",
        "minecraft:max_stack_size": 1,
        "minecraft:hand_equipped": true,
        "minecraft:display_name": {
          value: "§6bat"
        },
        "omnihud:bat_component": {}
      }
    }
  };
  writeUtf8NoBom(path.join(BP_DIR, "items", "bat.json"), batItemDef);

  const radarItemDef = {
    format_version: "1.21.90",
    "minecraft:item": {
      description: {
        identifier: "omnihud:radarplayyer",
        menu_category: { category: "equipment" }
      },
      components: {
        "minecraft:icon": "radarplayyer",
        "minecraft:max_stack_size": 64,
        "minecraft:use_modifiers": {
          use_duration: 0.1,
          movement_modifier: 1.0
        },
        "minecraft:display_name": {
          value: "§eradarplayyer"
        },
        "omnihud:radar_component": {}
      }
    }
  };
  writeUtf8NoBom(path.join(BP_DIR, "items", "radarplayyer.json"), radarItemDef);

  writeUtf8NoBom(path.join(BP_DIR, "items", "omnihud_tuner.json"), {
    format_version: "1.21.90",
    "minecraft:item": {
      description: {
        identifier: "omnihud:tuner",
        menu_category: { category: "equipment" }
      },
      components: {
        "minecraft:icon": "omnihud_tuner",
        "minecraft:max_stack_size": 1,
        "minecraft:use_modifiers": {
          use_duration: 0.1,
          movement_modifier: 1.0
        },
        "minecraft:display_name": {
          value: "§bตั้งค่า OmniHUD"
        },
        "omnihud:tuner_component": {}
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

  const oldGlobal = path.join(DIST_BEDROCK, "OmniHUD-Bedrock-GlobalPack.mcpack");
  if (fs.existsSync(oldGlobal)) fs.unlinkSync(oldGlobal);

  const rpEntries = collectFilesFromDir(RP_DIR);
  writeZipFromFiles(rpEntries, path.join(DIST_BEDROCK, "OmniHUD-ResourcePack.mcpack"));

  const bpEntries = collectFilesFromDir(BP_DIR);
  writeZipFromFiles(bpEntries, path.join(DIST_BEDROCK, "OmniHUD-BehaviorPack.mcpack"));

  const addonEntries = [
    ...collectFilesFromDir(RP_DIR, "OmniHUD_RP"),
    ...collectFilesFromDir(BP_DIR, "OmniHUD_BP")
  ];
  writeZipFromFiles(addonEntries, path.join(DIST_BEDROCK, "OmniHUD-Bedrock-AllInOne.mcaddon"));

  // ==========================================================================
  // Standalone bat + radarplayyer Weapon Add-On (.mcaddon) — 3D Blender Models Only
  // ==========================================================================
  const SB_TMP = path.join(ROOT, ".tools", "bat_standalone_bedrock");
  fs.rmSync(SB_TMP, { recursive: true, force: true });
  const sbRp = path.join(SB_TMP, "BatRadar_RP");
  const sbBp = path.join(SB_TMP, "BatRadar_BP");
  fs.mkdirSync(sbRp, { recursive: true });
  fs.mkdirSync(sbBp, { recursive: true });
  writePng(path.join(sbRp, "pack_icon.png"), iconCanvas);
  writePng(path.join(sbBp, "pack_icon.png"), iconCanvas);
  writeWeaponAssetsToRp(sbRp);
  writeUtf8NoBom(path.join(sbRp, "textures", "item_texture.json"), {
    resource_pack_name: "batradarweapons",
    texture_name: "atlas.items",
    texture_data: {
      bat: { textures: "textures/items/bat" },
      radarplayyer: { textures: "textures/items/radarplayyer" }
    }
  });
  writeUtf8NoBom(path.join(sbRp, "texts", "en_US.lang"), "item.omnihud:bat=bat\nitem.omnihud:radarplayyer=radarplayyer\n");
  writeUtf8NoBom(path.join(sbRp, "texts", "th_TH.lang"), "item.omnihud:bat=bat\nitem.omnihud:radarplayyer=radarplayyer\n");
  writeUtf8NoBom(path.join(sbRp, "manifest.json"), {
    format_version: 2,
    header: {
      name: "bat & radarplayyer 3D Weapons (v6.1)",
      description: "Standalone 3D bat (1-hit Slow+Fire+Lightning Kill) & radarplayyer (2s Vortex-Lift + Lightning bomb).",
      uuid: SB_RP_HEADER_UUID,
      version: [6, 1, 0],
      min_engine_version: [1, 20, 0]
    },
    modules: [{ type: "resources", uuid: SB_RP_MODULE_UUID, version: [6, 1, 0] }]
  });
  writeUtf8NoBom(path.join(sbBp, "manifest.json"), {
    format_version: 2,
    header: {
      name: "bat & radarplayyer 3D - Behavior v6.1",
      description: "Standalone bat (1-hit Slow+Fire+Lightning Kill) + radarplayyer (2s Vortex-Lift + Lightning bomb).",
      uuid: SB_BP_HEADER_UUID,
      version: [6, 1, 0],
      min_engine_version: [1, 21, 90]
    },
    modules: [
      { type: "data", uuid: SB_BP_DATA_UUID, version: [1, 0, 0] },
      { type: "script", language: "javascript", uuid: SB_BP_SCRIPT_UUID, version: [1, 0, 0], entry: "scripts/main.js" }
    ],
    dependencies: [
      { module_name: "@minecraft/server", version: "2.0.0" }
    ]
  });
  writeUtf8NoBom(path.join(sbBp, "items", "bat.json"), batItemDef);
  writeUtf8NoBom(path.join(sbBp, "items", "radarplayyer.json"), radarItemDef);
  writeUtf8NoBom(path.join(sbBp, "scripts", "main.js"), `import { world, system, EquipmentSlot, ItemStack } from "@minecraft/server";

const MARKED_TARGETS = new Set();
const RADAR_CD = new Map();

system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
  itemComponentRegistry.registerCustomComponent("omnihud:radar_component", {
    onUse(ev) {
      if (ev.source) system.run(() => triggerRadarPlayyer(ev.source));
    },
    onUseOn(ev) {
      if (ev.source) system.run(() => triggerRadarPlayyer(ev.source));
    }
  });
  itemComponentRegistry.registerCustomComponent("omnihud:bat_component", {
    onHitEntity(ev) {
      if (ev.hitEntity) triggerBatCombo(ev.hitEntity, ev.attackingEntity);
    }
  });
});

function triggerBatCombo(target, attacker) {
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
      attacker.playSound("random.anvil_land", { pitch: 1.35, volume: 0.65 });
    }
  } catch {}

  system.runTimeout(() => {
    if (tid) MARKED_TARGETS.delete(tid);
    try {
      const ok = typeof target.isValid === "function" ? target.isValid() : target.isValid;
      if (ok) target.kill();
    } catch {}
  }, 20);
}

function pullAndLiftRadarTargets(dim, center, casterId, boostUp = 0.55) {
  try {
    const list = dim.getEntities({ location: center, maxDistance: 7.5 });
    for (const ent of list) {
      if (!ent || ent.id === casterId || ent.typeId === "minecraft:lightning_bolt") continue;
      const ex = ent.location.x, ey = ent.location.y, ez = ent.location.z;
      const dx = (center.x - ex) * 0.28;
      const dz = (center.z - ez) * 0.28;
      try { ent.addEffect("levitation", 30, { amplifier: 7, showParticles: true }); } catch {}
      let moved = false;
      try { ent.applyImpulse({ x: dx, y: boostUp, z: dz }); moved = true; } catch {}
      if (!moved) {
        try { ent.applyKnockback({ x: dx * 2.2, z: dz * 2.2 }, boostUp); moved = true; } catch {}
      }
      if (!moved) {
        try { ent.teleport({ x: ex + dx * 0.6, y: ey + 0.65, z: ez + dz * 0.6 }); } catch {}
      }
    }
  } catch {}
}

function triggerRadarPlayyer(player) {
  const now = system.currentTick;
  const prev = RADAR_CD.get(player.id) || 0;
  if (now - prev < 8) return;
  RADAR_CD.set(player.id, now);

  const dim = player.dimension;
  let targetPos = null;
  try {
    const hit = player.getBlockFromViewDirection({ maxDistance: 32 });
    if (hit?.block) {
      targetPos = { x: hit.block.x + 0.5, y: hit.block.y + 1.0, z: hit.block.z + 0.5 };
    }
  } catch {}
  if (!targetPos) {
    const dir = player.getViewDirection();
    const loc = player.location;
    targetPos = { x: loc.x + dir.x * 3.5, y: loc.y + 0.5, z: loc.z + dir.z * 3.5 };
  }

  try { player.playSound("note.pling", { pitch: 1.5, volume: 0.9 }); } catch {}
  try { dim.spawnParticle("minecraft:basic_flame_particle", targetPos); } catch {}
  try { dim.spawnParticle("minecraft:portal_directional", targetPos); } catch {}
  try { player.onScreenDisplay.setActionBar("§e[radarplayyer] ดูดขึ้นฟ้า + ฟ้าผ่า & ระเบิดใน 2 วินาที!"); } catch {}
  pullAndLiftRadarTargets(dim, targetPos, player.id, 0.52);

  for (const tk of [10, 20, 30]) {
    system.runTimeout(() => {
      try { dim.spawnParticle("minecraft:basic_flame_particle", targetPos); } catch {}
      try { player.playSound("note.pling", { pitch: 1.5 + tk * 0.018, volume: 0.75 }); } catch {}
      pullAndLiftRadarTargets(dim, targetPos, player.id, 0.58);
    }, tk);
  }
  system.runTimeout(() => {
    pullAndLiftRadarTargets(dim, targetPos, player.id, 0.85);
    try { dim.spawnEntity("minecraft:lightning_bolt", targetPos); } catch {}
    try { dim.createExplosion(targetPos, 2.2, { breaksBlocks: true, causesFire: false }); } catch {}
  }, 40);
}

world.afterEvents.playerSpawn.subscribe((ev) => {
  if (!ev.initialSpawn || !ev.player) return;
  system.runTimeout(() => {
    try {
      const inv = ev.player.getComponent("minecraft:inventory")?.container;
      if (inv) {
        const bat = new ItemStack("omnihud:bat", 1);
        try { bat.nameTag = "§6bat"; } catch {}
        inv.addItem(bat);
        inv.addItem(new ItemStack("omnihud:radarplayyer", 16));
      }
    } catch {}
  }, 10);
});

world.afterEvents.itemUse.subscribe((ev) => {
  if (ev.source && ev.itemStack?.typeId === "omnihud:radarplayyer") {
    system.run(() => triggerRadarPlayyer(ev.source));
  }
});

world.afterEvents.entityHurt.subscribe((ev) => {
  const src = ev.damageSource;
  const attacker = src?.damagingEntity;
  if (!attacker || src?.cause !== "entityAttack" || ev.hurtEntity?.id === attacker.id) return;
  try {
    const eq = attacker.getComponent("minecraft:equippable");
    const held = eq?.getEquipment(EquipmentSlot.Mainhand);
    if (held?.typeId === "omnihud:bat") {
      triggerBatCombo(ev.hurtEntity, attacker);
    }
  } catch {}
});
`);
  const sbEntries = [
    ...collectFilesFromDir(sbRp, "BatRadar_RP"),
    ...collectFilesFromDir(sbBp, "BatRadar_BP")
  ];
  const oldSbMcaddon = path.join(DIST_BEDROCK, "Snowball-Weapon-Bedrock.mcaddon");
  if (fs.existsSync(oldSbMcaddon)) fs.unlinkSync(oldSbMcaddon);
  writeZipFromFiles(sbEntries, path.join(DIST_BEDROCK, "Bat-Radar-Weapons-Bedrock.mcaddon"));
  fs.rmSync(SB_TMP, { recursive: true, force: true });

  console.log("Generated Bedrock ResourcePack.mcpack, BehaviorPack.mcpack, AllInOne.mcaddon & Bat-Radar-Weapons-Bedrock.mcaddon (v6.1.0)");
}

export function buildBpMainJs(isPrebuiltCreativeWorld = false) {
  return `import { world, system, ItemStack, ItemLockMode, BlockPermutation, DisplaySlotId, EquipmentSlot, GameMode, EnchantmentTypes } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";

const IS_PREBUILT_CREATIVE_WORLD = ${isPrebuiltCreativeWorld ? "true" : "false"};
const PLAYLIST_PROP = "omnihud:playlist_v4";
const NOW_PLAYING_PROP = "omnihud:now_playing_v4";
const AUTO_KIT_WORLD_PROP = "omnihud:auto_pvp_kit_v4";
const AUTO_RULES_WORLD_PROP = "omnihud:auto_rules_v4";
const LOCK_ITEMS_WORLD_PROP = "omnihud:lock_items_v5";
const HOUSE_BUILT_WORLD_PROP = "omnihud:house_built_v52";
const THEME_WORLD_PROP = "omnihud:theme_v5";
const LANG_PROP = "omnihud:lang_v5";
const FONT_PROP = "omnihud:font_v5";

const THEME_NAMES = [
  "",
  "1. Midnight Slate (Sky Dark)",
  "2. Obsidian Dark (Clean Matte)",
  "3. Crimson Velvet (Rose Dark)",
  "4. Nordic Gold (Amber Dark)",
  "5. Sakura Night (Pink Dark)",
  "6. Vanilla Classic"
];

function getBoolWorldProp(key, fallback) {
  try {
    const val = world.getDynamicProperty(key);
    if (typeof val === "boolean") return val;
  } catch {}
  return fallback;
}

function getThemeIdx() {
  try {
    const val = Number(world.getDynamicProperty(THEME_WORLD_PROP) || 1);
    if (val >= 1 && val <= 6) return val;
  } catch {}
  return 1;
}

function getLang(player) {
  try {
    const val = player?.getDynamicProperty(LANG_PROP);
    if (val === "en" || val === "th") return val;
  } catch {}
  return "th";
}

function getFontMode(player) {
  try {
    const val = player?.getDynamicProperty(FONT_PROP);
    if (val === "xl" || val === "large") return val;
  } catch {}
  return "large";
}

function tr(player, th, en) {
  return getLang(player) === "en" ? en : th;
}

const THEME_COLORS = ["", "§b§l", "§f§l", "§c§l", "§6§l", "§d§l", "§a§l"];

function fmtTitle(player, text) {
  const thIdx = getThemeIdx();
  const c = THEME_COLORS[thIdx] || "§b§l";
  return \`\${c}\${text}\`;
}

async function showFormSafe(player, form, retries = 8) {
  try {
    const res = await form.show(player);
    if (res && res.canceled && res.cancelationReason === "UserBusy" && retries > 0) {
      await new Promise((resolve) => system.runTimeout(resolve, 4));
      return showFormSafe(player, form, retries - 1);
    }
    return res || { canceled: true };
  } catch {
    return { canceled: true };
  }
}

function prepareStack(stack, keepSafe, player = null) {
  if (!stack) return stack;
  // IMPORTANT: Always keep ItemLockMode.none so every item can move freely between all slots & storage chests!
  // Dropping onto the ground is blocked via world.afterEvents.entityItemDrop instead.
  try { stack.lockMode = ItemLockMode.none; } catch {}
  if (keepSafe) {
    try { stack.keepOnDeath = true; } catch {}
  }
  if (stack.typeId === "omnihud:tuner") {
    try {
      stack.nameTag = player
        ? tr(player, "§b§lตั้งค่า OmniHUD (คลิกขวา / แตะ)", "§b§lOmniHUD Settings (Right-Click)")
        : "§b§lตั้งค่า OmniHUD (คลิกขวา / แตะ)";
    } catch {}
  } else if (stack.typeId === "omnihud:bat") {
    try { stack.nameTag = "§6bat"; } catch {}
  } else if (stack.typeId === "omnihud:radarplayyer") {
    try { stack.nameTag = "§eradarplayyer"; } catch {}
  }
  return stack;
}

function applyInventoryLock(player, keepSafe) {
  try {
    const inv = player.getComponent("minecraft:inventory")?.container;
    if (!inv) return;
    for (let i = 0; i < inv.size; i++) {
      const item = inv.getItem(i);
      if (!item) continue;
      const isTuner = item.typeId === "omnihud:tuner";
      try {
        item.lockMode = ItemLockMode.none;
        if (isTuner || keepSafe) item.keepOnDeath = true;
        if (isTuner) {
          item.nameTag = tr(player, "§b§lตั้งค่า OmniHUD (คลิกขวา / แตะ)", "§b§lOmniHUD Settings (Right-Click)");
        }
        inv.setItem(i, item);
      } catch {}
      try {
        const slot = inv.getSlot(i);
        if (slot && slot.hasItem) slot.lockMode = ItemLockMode.none;
      } catch {}
    }
    const eq = player.getComponent("minecraft:equippable");
    if (eq) {
      for (const s of [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet, EquipmentSlot.Offhand]) {
        try {
          const piece = eq.getEquipment(s);
          if (piece) {
            piece.lockMode = ItemLockMode.none;
            if (keepSafe) piece.keepOnDeath = true;
            eq.setEquipment(s, piece);
          }
        } catch {}
      }
    }
  } catch {}
}

function safeCreateItem(id, count, fallbackId = null, nameTag = null) {
  let stack = null;
  try {
    stack = new ItemStack(id, count);
  } catch {
    if (fallbackId) {
      try { stack = new ItemStack(fallbackId, count); } catch {}
    }
  }
  if (stack && nameTag) {
    try { stack.nameTag = nameTag; } catch {}
  }
  return stack;
}

function makeEnchantedItem(itemId, count, enchants, lockIt = false) {
  const stack = safeCreateItem(itemId, count);
  if (!stack) return null;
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
  return prepareStack(stack, lockIt);
}

function giveCrystalPvpKit(player) {
  const lockKit = getBoolWorldProp(LOCK_ITEMS_WORLD_PROP, true);
  const putSlot = (inv, slot, stack) => {
    if (!stack) return;
    try { inv.setItem(slot, stack); } catch {}
  };
  const addSafe = (inv, stack) => {
    if (!stack) return;
    try { inv.addItem(stack); } catch {}
  };
  try {
    const eq = player.getComponent("minecraft:equippable");
    if (eq) {
      try { eq.setEquipment(EquipmentSlot.Head, makeEnchantedItem("minecraft:netherite_helmet", 1, [["protection", 4], ["unbreaking", 3], ["mending", 1]], lockKit)); } catch {}
      try { eq.setEquipment(EquipmentSlot.Chest, makeEnchantedItem("minecraft:netherite_chestplate", 1, [["protection", 4], ["unbreaking", 3], ["mending", 1]], lockKit)); } catch {}
      try { eq.setEquipment(EquipmentSlot.Legs, makeEnchantedItem("minecraft:netherite_leggings", 1, [["blast_protection", 4], ["unbreaking", 3], ["mending", 1]], lockKit)); } catch {}
      try { eq.setEquipment(EquipmentSlot.Feet, makeEnchantedItem("minecraft:netherite_boots", 1, [["protection", 4], ["feather_falling", 4], ["unbreaking", 3], ["mending", 1]], lockKit)); } catch {}
      try { eq.setEquipment(EquipmentSlot.Offhand, prepareStack(safeCreateItem("minecraft:totem_of_undying", 1), lockKit)); } catch {}
    }
    const inv = player.getComponent("minecraft:inventory")?.container;
    if (inv) {
      putSlot(inv, 0, makeEnchantedItem("minecraft:netherite_sword", 1, [["sharpness", 5], ["unbreaking", 3], ["mending", 1], ["fire_aspect", 2]], lockKit));
      putSlot(inv, 1, prepareStack(safeCreateItem("omnihud:bat", 1, "minecraft:wooden_sword", "§6bat"), lockKit));
      putSlot(inv, 2, prepareStack(safeCreateItem("minecraft:end_crystal", 64), lockKit));
      putSlot(inv, 3, prepareStack(safeCreateItem("minecraft:obsidian", 64), lockKit));
      putSlot(inv, 4, prepareStack(safeCreateItem("minecraft:respawn_anchor", 64), lockKit));
      putSlot(inv, 5, prepareStack(safeCreateItem("minecraft:glowstone", 64), lockKit));
      putSlot(inv, 6, prepareStack(safeCreateItem("minecraft:enchanted_golden_apple", 64), lockKit));
      putSlot(inv, 7, prepareStack(safeCreateItem("omnihud:radarplayyer", 16, "minecraft:recovery_compass", "§eradarplayyer"), lockKit));
      putSlot(inv, 8, prepareStack(safeCreateItem("omnihud:tuner", 1, "minecraft:nether_star", "§bตั้งค่า OmniHUD"), true, player));
      addSafe(inv, prepareStack(safeCreateItem("minecraft:ender_pearl", 16), lockKit));
      addSafe(inv, makeEnchantedItem("minecraft:netherite_pickaxe", 1, [["efficiency", 5], ["unbreaking", 3], ["mending", 1]], lockKit));
      addSafe(inv, makeEnchantedItem("minecraft:bow", 1, [["power", 5], ["unbreaking", 3], ["infinity", 1]], lockKit));
      addSafe(inv, prepareStack(safeCreateItem("minecraft:arrow", 64), lockKit));
      addSafe(inv, prepareStack(safeCreateItem("minecraft:totem_of_undying", 2), lockKit));
    }
    applyInventoryLock(player, lockKit);
  } catch {}
}

const RADAR_COOLDOWN = new Map();

function pullAndLiftRadarTargets(dim, center, casterId, boostUp = 0.55) {
  try {
    const list = dim.getEntities({ location: center, maxDistance: 7.5 });
    for (const ent of list) {
      if (!ent || ent.id === casterId || ent.typeId === "minecraft:lightning_bolt") continue;
      const ex = ent.location.x, ey = ent.location.y, ez = ent.location.z;
      const dx = (center.x - ex) * 0.28;
      const dz = (center.z - ez) * 0.28;
      try { ent.addEffect("levitation", 30, { amplifier: 7, showParticles: true }); } catch {}
      let moved = false;
      try { ent.applyImpulse({ x: dx, y: boostUp, z: dz }); moved = true; } catch {}
      if (!moved) {
        try { ent.applyKnockback({ x: dx * 2.2, z: dz * 2.2 }, boostUp); moved = true; } catch {}
      }
      if (!moved) {
        try { ent.teleport({ x: ex + dx * 0.6, y: ey + 0.65, z: ez + dz * 0.6 }); } catch {}
      }
    }
  } catch {}
}

function triggerRadarPlayyer(player) {
  const now = system.currentTick;
  const prev = RADAR_COOLDOWN.get(player.id) || 0;
  if (now - prev < 8) return;
  RADAR_COOLDOWN.set(player.id, now);

  const dim = player.dimension;
  let targetPos = null;
  try {
    const hit = player.getBlockFromViewDirection({ maxDistance: 32 });
    if (hit?.block) {
      targetPos = { x: hit.block.x + 0.5, y: hit.block.y + 1.0, z: hit.block.z + 0.5 };
    }
  } catch {}
  if (!targetPos) {
    const dir = player.getViewDirection();
    const loc = player.location;
    targetPos = { x: loc.x + dir.x * 3.5, y: loc.y + 0.5, z: loc.z + dir.z * 3.5 };
  }

  try { player.playSound("note.pling", { pitch: 1.5, volume: 0.9 }); } catch {}
  try { dim.spawnParticle("minecraft:basic_flame_particle", targetPos); } catch {}
  try { dim.spawnParticle("minecraft:portal_directional", targetPos); } catch {}
  try {
    player.onScreenDisplay.setActionBar(tr(player, "§e[radarplayyer] ดูดขึ้นฟ้า + ฟ้าผ่า & ระเบิดใน 2 วินาที!", "§e[radarplayyer] Vortex Lift + Lightning Blast in 2s!"));
  } catch {}
  pullAndLiftRadarTargets(dim, targetPos, player.id, 0.52);

  for (const tk of [10, 20, 30]) {
    system.runTimeout(() => {
      try { dim.spawnParticle("minecraft:basic_flame_particle", targetPos); } catch {}
      try { player.playSound("note.pling", { pitch: 1.5 + tk * 0.018, volume: 0.75 }); } catch {}
      pullAndLiftRadarTargets(dim, targetPos, player.id, 0.58);
    }, tk);
  }
  system.runTimeout(() => {
    pullAndLiftRadarTargets(dim, targetPos, player.id, 0.85);
    try { dim.spawnEntity("minecraft:lightning_bolt", targetPos); } catch {}
    try { dim.createExplosion(targetPos, 2.2, { breaksBlocks: true, causesFire: false }); } catch {}
  }, 40);
}

function buildStockedHouse(player, bx = null, by = null, bz = null) {
  if (!player) return;
  const dim = player.dimension;
  const hx = bx !== null ? bx : Math.floor(player.location.x) + 4;
  const hy = by !== null ? by : Math.floor(player.location.y) - 1;
  const hz = bz !== null ? bz : Math.floor(player.location.z) - 4;

  const setBlk = (x, y, z, id) => {
    try { dim.setBlockType({ x, y, z }, id); } catch {}
  };

  // Tick 0: Clear lower interior volume + lay stone_bricks floor & front step
  for (let x = hx; x <= hx + 8; x++) {
    for (let z = hz; z <= hz + 8; z++) {
      for (let y = hy + 1; y <= hy + 3; y++) setBlk(x, y, z, "minecraft:air");
      setBlk(x, hy, z, "minecraft:stone_bricks");
    }
  }
  setBlk(hx - 1, hy, hz + 4, "minecraft:stone_bricks");
  setBlk(hx - 1, hy + 1, hz + 4, "minecraft:air");
  setBlk(hx - 1, hy + 2, hz + 4, "minecraft:air");

  // Tick 2: Clear upper interior, build Oak walls, Glass windows & Glowstone Roof
  system.runTimeout(() => {
    for (let x = hx; x <= hx + 8; x++) {
      for (let z = hz; z <= hz + 8; z++) {
        setBlk(x, hy + 4, z, "minecraft:air");
        setBlk(x, hy + 5, z, "minecraft:air");
      }
    }
    for (let y = hy + 1; y <= hy + 4; y++) {
      for (let x = hx; x <= hx + 8; x++) {
        for (let z = hz; z <= hz + 8; z++) {
          const onEdgeX = x === hx || x === hx + 8;
          const onEdgeZ = z === hz || z === hz + 8;
          if (!onEdgeX && !onEdgeZ) continue;
          if (onEdgeX && onEdgeZ) {
            setBlk(x, y, z, "minecraft:oak_log");
          } else if (x === hx && z === hz + 4 && (y === hy + 1 || y === hy + 2)) {
            setBlk(x, y, z, "minecraft:air");
          } else if ((y === hy + 2 || y === hy + 3) && (z === hz + 3 || z === hz + 4 || z === hz + 5 || x === hx + 3 || x === hx + 4 || x === hx + 5) && x !== hx) {
            setBlk(x, y, z, "minecraft:glass");
          } else {
            setBlk(x, y, z, "minecraft:oak_planks");
          }
        }
      }
    }
    for (let x = hx; x <= hx + 8; x++) {
      for (let z = hz; z <= hz + 8; z++) {
        const isEdge = x === hx || x === hx + 8 || z === hz || z === hz + 8;
        const isLamp = (x === hx + 2 || x === hx + 6) && (z === hz + 2 || z === hz + 6);
        setBlk(x, hy + 5, z, isLamp ? "minecraft:glowstone" : (isEdge ? "minecraft:stone_bricks" : "minecraft:oak_planks"));
      }
    }
  }, 2);

  // Tick 4: Place 2-block Bed, Workstations & Chests, then populate Stocked Chests safely
  system.runTimeout(() => {
    try {
      const footPerm = BlockPermutation.resolve("minecraft:bed", { direction: 0, head_piece_bit: false, occupied_bit: false });
      const headPerm = BlockPermutation.resolve("minecraft:bed", { direction: 0, head_piece_bit: true, occupied_bit: false });
      dim.getBlock({ x: hx + 6, y: hy + 1, z: hz + 6 })?.setPermutation(footPerm);
      dim.getBlock({ x: hx + 6, y: hy + 1, z: hz + 7 })?.setPermutation(headPerm);
    } catch {
      try { player.runCommand(\`setblock \${hx + 6} \${hy + 1} \${hz + 6} bed ["direction"=0,"head_piece_bit"=false]\`); } catch {}
      try { player.runCommand(\`setblock \${hx + 6} \${hy + 1} \${hz + 7} bed ["direction"=0,"head_piece_bit"=true]\`); } catch {}
    }

    setBlk(hx + 3, hy + 1, hz + 7, "minecraft:crafting_table");
    setBlk(hx + 4, hy + 1, hz + 7, "minecraft:furnace");
    setBlk(hx + 5, hy + 1, hz + 7, "minecraft:anvil");
    setBlk(hx + 7, hy + 1, hz + 4, "minecraft:enchanting_table");
    setBlk(hx + 7, hy + 1, hz + 5, "minecraft:ender_chest");
    setBlk(hx + 2, hy + 1, hz + 1, "minecraft:chest");
    setBlk(hx + 2, hy + 1, hz + 7, "minecraft:barrel");
    setBlk(hx + 6, hy + 1, hz + 1, "minecraft:chest");
    setBlk(hx + 6, hy + 1, hz + 2, "minecraft:chest");

    system.runTimeout(() => {
      const addChest = (c, item) => { if (c && item) try { c.addItem(item); } catch {} };
      try {
        const wc = dim.getBlock({ x: hx + 6, y: hy + 1, z: hz + 1 })?.getComponent("minecraft:inventory")?.container;
        if (wc) {
          addChest(wc, makeEnchantedItem("minecraft:netherite_sword", 1, [["sharpness", 5], ["unbreaking", 3], ["mending", 1], ["fire_aspect", 2]], false));
          addChest(wc, prepareStack(safeCreateItem("omnihud:bat", 1, "minecraft:wooden_sword", "§6bat"), false));
          addChest(wc, prepareStack(safeCreateItem("omnihud:radarplayyer", 16, "minecraft:recovery_compass", "§eradarplayyer"), false));
          addChest(wc, makeEnchantedItem("minecraft:bow", 1, [["power", 5], ["unbreaking", 3], ["infinity", 1]], false));
          addChest(wc, safeCreateItem("minecraft:arrow", 64));
          addChest(wc, safeCreateItem("minecraft:end_crystal", 64));
          addChest(wc, safeCreateItem("minecraft:obsidian", 64));
          addChest(wc, safeCreateItem("minecraft:respawn_anchor", 64));
          addChest(wc, safeCreateItem("minecraft:glowstone", 64));
          addChest(wc, makeEnchantedItem("minecraft:netherite_helmet", 1, [["protection", 4], ["unbreaking", 3], ["mending", 1]], false));
          addChest(wc, makeEnchantedItem("minecraft:netherite_chestplate", 1, [["protection", 4], ["unbreaking", 3], ["mending", 1]], false));
          addChest(wc, makeEnchantedItem("minecraft:netherite_leggings", 1, [["blast_protection", 4], ["unbreaking", 3], ["mending", 1]], false));
          addChest(wc, makeEnchantedItem("minecraft:netherite_boots", 1, [["protection", 4], ["feather_falling", 4], ["unbreaking", 3], ["mending", 1]], false));
          addChest(wc, safeCreateItem("minecraft:totem_of_undying", 3));
          addChest(wc, safeCreateItem("minecraft:ender_pearl", 16));
        }
        const fc = dim.getBlock({ x: hx + 6, y: hy + 1, z: hz + 2 })?.getComponent("minecraft:inventory")?.container;
        if (fc) {
          addChest(fc, safeCreateItem("minecraft:enchanted_golden_apple", 64));
          addChest(fc, safeCreateItem("minecraft:golden_apple", 64));
          addChest(fc, safeCreateItem("minecraft:golden_carrot", 64));
          addChest(fc, safeCreateItem("minecraft:cooked_beef", 64));
          addChest(fc, safeCreateItem("minecraft:cooked_porkchop", 64));
          addChest(fc, safeCreateItem("minecraft:bread", 64));
          addChest(fc, safeCreateItem("minecraft:baked_potato", 64));
          addChest(fc, safeCreateItem("minecraft:experience_bottle", 64));
          addChest(fc, safeCreateItem("minecraft:firework_rocket", 64));
          addChest(fc, safeCreateItem("minecraft:elytra", 1));
          addChest(fc, safeCreateItem("minecraft:oak_log", 64));
          addChest(fc, safeCreateItem("minecraft:torch", 64));
          addChest(fc, safeCreateItem("minecraft:water_bucket", 1));
        }
        player.sendMessage(tr(
          player,
          \`§a[OmniHUD] สร้างบ้านพร้อมเตียง + กล่องเก็บของ + เสบียง + อาวุธครบ ที่ (\${hx}, \${hy + 1}, \${hz}) แล้ว!\`,
          \`§a[OmniHUD] Built stocked house (Bed + Chests + Food + Weapons) at (\${hx}, \${hy + 1}, \${hz})!\`
        ));
      } catch {}
    }, 2);
  }, 4);
}

const BAT_COOLDOWN = new Set();

function applyBatLethalCombo(target, attacker) {
  if (!target) return;
  try {
    const valid = typeof target.isValid === "function" ? target.isValid() : target.isValid;
    if (!valid) return;
  } catch { return; }

  const tid = target.id;
  if (tid && BAT_COOLDOWN.has(tid)) return;
  if (tid) BAT_COOLDOWN.add(tid);

  try { target.addEffect("slowness", 80, { amplifier: 3, showParticles: true }); } catch {}
  try { target.setOnFire(5, true); } catch {}
  try { target.dimension.spawnEntity("minecraft:lightning_bolt", target.location); } catch {}
  try {
    if (attacker && attacker.typeId === "minecraft:player") {
      attacker.playSound("random.anvil_land", { pitch: 1.35, volume: 0.65 });
    }
  } catch {}

  system.runTimeout(() => {
    if (tid) BAT_COOLDOWN.delete(tid);
    try {
      const ok = typeof target.isValid === "function" ? target.isValid() : target.isValid;
      if (ok) target.kill();
    } catch {}
  }, 20);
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
    player.sendMessage(tr(player, \`§a[OK] รันคำสั่ง: /\${clean}\`, \`§a[OK] Ran: /\${clean}\`));
  } catch {
    try {
      const fallback = clean.replace(/@s\\b/g, JSON.stringify(player.name));
      player.dimension.runCommand(fallback);
      player.sendMessage(tr(player, \`§a[OK] รันคำสั่ง: /\${clean}\`, \`§a[OK] Ran: /\${clean}\`));
    } catch (e2) {
      player.sendMessage(\`§c[Error] /\${clean} -> \${e2}\`);
    }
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
  const lockKit = getBoolWorldProp(LOCK_ITEMS_WORLD_PROP, true);
  const form = new ActionFormData()
    .title(fmtTitle(player, "OmniHUD"))
    .button(tr(player, "รับอาวุธ bat + radarplayyer + ชุด PvP", "Get Weapons & PvP Kit"))
    .button(tr(player, "สร้างบ้านพร้อมของครบ", "Build Stocked House"))
    .button(tr(player, "คำสั่งเกม (เวลา / โหมด / เสกม็อบ / พิมพ์เอง)", "Commands"))
    .button(tr(player, "เพลง (> เล่น / หยุด / ใส่ลิงก์)", "Music"))
    .button(tr(player, "ธีม / ภาษา / ตัวอักษร", "Theme & Language"))
    .button(tr(player, \`ล็อกห้ามทิ้งของ: \${lockKit ? "เปิด" : "ปิด"}\`, \`No-Drop Lock: \${lockKit ? "ON" : "OFF"}\`));

  const res = await showFormSafe(player, form);
  if (res.canceled) return;
  if (res.selection === 0) giveCrystalPvpKit(player);
  else if (res.selection === 1) buildStockedHouse(player);
  else if (res.selection === 2) {
    const cf = new ActionFormData()
      .title(fmtTitle(player, tr(player, "คำสั่งเกม", "Commands")))
      .button(tr(player, "เวลา / โหมดเกม / กฎเกม", "Time / Mode / Rules"))
      .button(tr(player, "เสกม็อบ (/summon)", "Summon Mobs"))
      .button(tr(player, "พิมพ์คำสั่งอิสระ (/...)", "Custom Command"))
      .button(tr(player, "วาร์ป / บัฟยา / จัดการโลก", "World & Effects"))
      .button(tr(player, "< กลับ", "< Back"));
    const cr = await showFormSafe(player, cf);
    if (cr.canceled || cr.selection === 4) { if (!cr.canceled) await openMainMenu(player); return; }
    if (cr.selection === 0) await openTimeAndModeMenu(player);
    else if (cr.selection === 1) await openSummonMenu(player);
    else if (cr.selection === 2) await openCustomCommandMenu(player);
    else if (cr.selection === 3) await openWorldUtilityMenu(player);
  }
  else if (res.selection === 3) await openMusicUrlModal(player);
  else if (res.selection === 4) {
    const tf = new ActionFormData()
      .title(fmtTitle(player, tr(player, "ธีม & ภาษา", "Theme & Language")))
      .button(tr(player, "สลับธีม UI", "Switch UI Theme"))
      .button(tr(player, "ภาษา & ขนาดตัวอักษร", "Language & Text Size"))
      .button(tr(player, "< กลับ", "< Back"));
    const trRes = await showFormSafe(player, tf);
    if (trRes.canceled || trRes.selection === 2) { if (!trRes.canceled) await openMainMenu(player); return; }
    if (trRes.selection === 0) await openLiveThemeMenu(player);
    else if (trRes.selection === 1) await openLanguageAndFontMenu(player);
  }
  else if (res.selection === 5) {
    const next = !lockKit;
    world.setDynamicProperty(LOCK_ITEMS_WORLD_PROP, next);
    applyInventoryLock(player, next);
    player.sendMessage(tr(player, \`§e[OmniHUD] ล็อกห้ามทิ้ง: \${next ? "§aเปิด" : "§7ปิด"}\`, \`§e[OmniHUD] No-Drop Lock: \${next ? "§aON" : "§7OFF"}\`));
  }
}

async function openLanguageAndFontMenu(player) {
  const curLang = getLang(player);
  const curFont = getFontMode(player);
  const form = new ActionFormData()
    .title(fmtTitle(player, tr(player, "ตั้งค่าภาษา & ขนาดตัวอักษร", "Language & Font Size")))
    .body(tr(
      player,
      "กดเลือกภาษาหรือขนาดตัวหนังสือได้เลย (มีผลทันที):",
      "Choose your preferred language and text size (applies immediately):"
    ))
    .button((curLang === "th" ? "* " : "") + "ภาษาไทย (Thai)")
    .button((curLang === "en" ? "* " : "") + "English")
    .button((curFont === "large" ? "* " : "") + tr(player, "ขนาดตัวอักษร: ใหญ่ (แนะนำ)", "Text Size: Large (Default)"))
    .button((curFont === "xl" ? "* " : "") + tr(player, "ขนาดตัวอักษร: ใหญ่มาก (Extra Large)", "Text Size: Extra Large (XL)"))
    .button(tr(player, "< กลับเมนูหลัก", "< Back"));

  const res = await showFormSafe(player, form);
  if (res.canceled || res.selection === 4) {
    if (!res.canceled) await openMainMenu(player);
    return;
  }
  if (res.selection === 0) {
    player.setDynamicProperty(LANG_PROP, "th");
    applyInventoryLock(player, getBoolWorldProp(LOCK_ITEMS_WORLD_PROP, true));
    player.sendMessage("§a[OmniHUD] เปลี่ยนภาษาเป็น: ภาษาไทย");
  } else if (res.selection === 1) {
    player.setDynamicProperty(LANG_PROP, "en");
    applyInventoryLock(player, getBoolWorldProp(LOCK_ITEMS_WORLD_PROP, true));
    player.sendMessage("§a[OmniHUD] Language switched to: English");
  } else if (res.selection === 2) {
    player.setDynamicProperty(FONT_PROP, "large");
  } else if (res.selection === 3) {
    player.setDynamicProperty(FONT_PROP, "xl");
  }
  await openMainMenu(player);
}

async function openLiveThemeMenu(player) {
  const cur = getThemeIdx();
  const form = new ActionFormData()
    .title(fmtTitle(player, tr(player, "สลับธีม UI ทันที (ไม่ต้องออกหน้าหลัก)", "Switch UI Theme Live")))
    .body(tr(
      player,
      "เลือกธีมที่ชอบเพื่อเปลี่ยนสีเมนู & แถบช่องของด้านล่าง (Hotbar) ทันที:",
      "Select a theme to update menus & your bottom Hotbar right away:"
    ));

  for (let i = 1; i <= 6; i++) {
    form.button((cur === i ? "* " : "") + THEME_NAMES[i]);
  }
  form.button(tr(player, "< กลับเมนูหลัก", "< Back"));

  const res = await showFormSafe(player, form);
  if (res.canceled || res.selection === 6) {
    if (!res.canceled) await openMainMenu(player);
    return;
  }
  const picked = res.selection + 1;
  world.setDynamicProperty(THEME_WORLD_PROP, picked);
  try { player.playSound("random.click", { pitch: 1.25, volume: 0.7 }); } catch {}
  player.sendMessage(tr(player, \`§b[OmniHUD] เปลี่ยนธีมเป็น \${THEME_NAMES[picked]} แล้ว!\`, \`§b[OmniHUD] Switched theme to \${THEME_NAMES[picked]}!\`));
  await openMainMenu(player);
}

async function openTimeAndModeMenu(player) {
  const actions = [
    [tr(player, "เวลา: เช้า (Sunrise)", "Time: Sunrise"), "time set sunrise"],
    [tr(player, "เวลา: กลางวัน (Day)", "Time: Day"), "time set day"],
    [tr(player, "เวลา: เที่ยงตรง (Noon)", "Time: Noon"), "time set noon"],
    [tr(player, "เวลา: เย็น (Sunset)", "Time: Sunset"), "time set sunset"],
    [tr(player, "เวลา: กลางคืน (Night)", "Time: Night"), "time set night"],
    [tr(player, "ล็อกกลางวันตลอด (Always Day ON)", "Always Day: ON"), "gamerule dodaylightcycle false"],
    [tr(player, "ปลดล็อกเวลาเดินปกติ", "Daylight Cycle: ON"), "gamerule dodaylightcycle true"],
    [tr(player, "โหมด Creative (อมตะ/บินได้)", "GameMode: Creative"), "gamemode creative @s"],
    [tr(player, "โหมด Survival (เอาชีวิตรอด)", "GameMode: Survival"), "gamemode survival @s"],
    [tr(player, "โหมด Adventure", "GameMode: Adventure"), "gamemode adventure @s"],
    [tr(player, "โหมด Spectator (ทะลุกำแพง)", "GameMode: Spectator"), "gamemode spectator @s"],
    [tr(player, "เปิดของไม่ตก (Keep Inventory ON)", "Keep Inventory: ON"), "gamerule keepinventory true"],
    [tr(player, "อากาศแจ่มใส (Weather Clear)", "Weather: Clear"), "weather clear"],
    [tr(player, "ฝนตก (Weather Rain)", "Weather: Rain"), "weather rain"],
    [tr(player, "พายุฟ้าผ่า (Weather Thunder)", "Weather: Thunder"), "weather thunder"]
  ];
  const form = new ActionFormData()
    .title(fmtTitle(player, tr(player, "เวลา / โหมดเกม / กฎเกม", "Time / Mode / Rules")))
    .body(tr(player, "กดปุ่มเพื่อรันคำสั่งทันที:", "Tap any action:"));
  for (const [label] of actions) form.button(label);
  const res = await showFormSafe(player, form);
  if (res.canceled) return;
  const cmd = actions[res.selection]?.[1];
  if (cmd) runCmd(player, cmd);
}

async function openSummonMenu(player) {
  const mobs = [
    [tr(player, "พิมพ์ชื่อม็อบ / จำนวนเอง...", "Custom /summon..."), null],
    ["End Crystal", "end_crystal"],
    ["Lightning Bolt", "lightning_bolt"],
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
    ["TNT", "tnt"]
  ];
  const form = new ActionFormData()
    .title(fmtTitle(player, tr(player, "เสกม็อบ /summon", "Summon Entities")))
    .body(tr(player, "เลือกม็อบที่ต้องการเสกตรงหน้า:", "Select entity to summon:"));
  for (const [label] of mobs) form.button(label);
  const res = await showFormSafe(player, form);
  if (res.canceled) return;
  if (res.selection === 0) {
    const customForm = new ModalFormData()
      .title(fmtTitle(player, tr(player, "กำหนด /summon เอง", "Custom /summon")))
      .textField(tr(player, "ชื่อม็อบ / Entity ID", "Entity ID"), "iron_golem")
      .slider(tr(player, "จำนวนที่เสก", "Count"), 1, 20, { defaultValue: 1, valueStep: 1 })
      .textField(tr(player, "พิกัด X Y Z", "Coordinates X Y Z"), "~ ~ ~2");
    const cRes = await showFormSafe(player, customForm);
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
  const lockKit = getBoolWorldProp(LOCK_ITEMS_WORLD_PROP, true);
  const form = new ActionFormData()
    .title(fmtTitle(player, tr(player, "ล็อกของห้ามทิ้ง & อาวุธ PvP", "No-Drop Lock & PvP Kit")))
    .body(tr(
      player,
      \`ล็อกของในกระเป๋าห้ามทิ้ง: \${lockKit ? "เปิด (ห้ามทิ้งทุกชิ้น)" : "ปิด (ล็อกเฉพาะตัวตั้งค่า)"}\\nแจกชุดอัตโนมัติ: \${autoKit ? "เปิด" : "ปิด"}\`,
      \`No-Drop Inventory Lock: \${lockKit ? "ON (All Kit Locked)" : "OFF (Menu Item Always Locked)"}\\nAuto-Kit on Join: \${autoKit ? "ON" : "OFF"}\`
    ))
    .button(tr(player, \`ล็อกของในกระเป๋าห้ามทิ้ง: \${lockKit ? "เปิดอยู่ (กดปิด)" : "ปิดอยู่ (กดเปิด)"}\`, \`No-Drop Lock: \${lockKit ? "ON (Tap to Disable)" : "OFF (Tap to Enable)"}\`))
    .button(tr(player, "รับชุด Crystal PvP + bat 3D + radarplayyer + ตั้งค่า", "Give Crystal PvP + bat 3D + radarplayyer + Settings"))
    .button(autoKit ? tr(player, "ปิดแจกชุด PvP ตอนเข้าเกม", "Disable Auto-Kit on Join") : tr(player, "เปิดแจกชุด PvP ตอนเข้าเกม", "Enable Auto-Kit on Join"))
    .button(tr(player, "เสกไอเทมตามชื่อ (/give)", "Give Custom Item (/give)"))
    .button("Enchant: Sharpness 5")
    .button("Enchant: Protection 4")
    .button("Enchant: Blast Protection 4")
    .button("Enchant: Unbreaking 3")
    .button("Enchant: Mending 1")
    .button("Enchant: Efficiency 5");

  const res = await showFormSafe(player, form);
  if (res.canceled) return;
  if (res.selection === 0) {
    const next = !lockKit;
    world.setDynamicProperty(LOCK_ITEMS_WORLD_PROP, next);
    applyInventoryLock(player, next);
    player.sendMessage(tr(
      player,
      \`§e[OmniHUD] ล็อกของในกระเป๋าห้ามทิ้ง: \${next ? "§aเปิด (ห้ามทิ้ง)" : "§7ปิด (ยังห้ามทิ้งไอเทมตั้งค่า)"}\`,
      \`§e[OmniHUD] No-Drop Lock: \${next ? "§aON" : "§7OFF (Menu item remains locked)"}\`
    ));
  } else if (res.selection === 1) {
    giveCrystalPvpKit(player);
  } else if (res.selection === 2) {
    const next = !autoKit;
    world.setDynamicProperty(AUTO_KIT_WORLD_PROP, next);
    player.sendMessage(tr(player, \`§e[OmniHUD] แจกชุด PvP ตอนเข้าเกม: \${next ? "§aเปิด" : "§7ปิด"}\`, \`§e[OmniHUD] Auto PvP Kit: \${next ? "§aON" : "§7OFF"}\`));
  } else if (res.selection === 3) {
    const items = ["omnihud:bat", "omnihud:radarplayyer", "end_crystal", "obsidian", "respawn_anchor", "glowstone", "enchanted_golden_apple", "totem_of_undying", "netherite_sword", "ender_pearl", "command_block", "barrier", "elytra"];
    const gf = new ModalFormData()
      .title(fmtTitle(player, tr(player, "เสกไอเทม (/give)", "Give Item (/give)")))
      .dropdown(tr(player, "เลือกไอเทมยอดนิยม:", "Popular Items:"), items, { defaultValueIndex: 0 })
      .textField(tr(player, "หรือพิมพ์ Item ID เอง:", "Or custom Item ID:"), "netherite_sword")
      .slider(tr(player, "จำนวนที่เสก:", "Count:"), 1, 64, { defaultValue: 16, valueStep: 1 });
    const gRes = await showFormSafe(player, gf);
    if (gRes.canceled) return;
    const picked = items[Number(gRes.formValues[0] || 0)];
    const customId = String(gRes.formValues[1] || "").trim();
    const finalItem = customId || picked;
    const amt = Math.max(1, Math.min(64, Number(gRes.formValues[2] || 1)));
    runCmd(player, \`give @s \${finalItem} \${amt}\`);
  } else {
    const enchCmds = [
      null, null, null, null,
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
    [tr(player, "บัฟ: Speed II + Strength II", "Buff: Speed II + Strength II"), ["effect @s speed 300 1", "effect @s strength 300 1"]],
    [tr(player, "บัฟ: Regeneration III + Resistance IV", "Buff: Regen III + Resistance IV"), ["effect @s regeneration 120 2", "effect @s resistance 300 3"]],
    [tr(player, "บัฟ: Night Vision + Fire Resistance", "Buff: Night Vision + Fire Res"), ["effect @s night_vision 600 0", "effect @s fire_resistance 600 0"]],
    [tr(player, "ล้างบัฟยาทั้งหมด (/effect clear)", "Clear Effects"), ["effect @s clear"]],
    [tr(player, "เพิ่มเลเวล +100 Level (/xp 100L)", "Add +100 Levels"), ["xp 100L @s"]],
    [tr(player, "ตั้งจุดเกิดโลกตรงนี้ (/setworldspawn)", "Set World Spawn Here"), ["setworldspawn ~ ~ ~"]],
    [tr(player, "ปูพื้นสนามประลอง Obsidian 11x11", "Build 11x11 Obsidian Arena"), ["fill ~-5 ~-1 ~-5 ~5 ~-1 ~5 obsidian"]],
    [tr(player, "ลบม็อบรอบตัวทั้งหมด (/kill @e[type=!player])", "Clear Non-Player Entities"), ["kill @e[type=!player]"]],
    [tr(player, "หาหมู่บ้านใกล้ที่สุด (/locate structure village)", "Locate Village"), ["locate structure village"]],
    [tr(player, "หา Ancient City (/locate structure ancient_city)", "Locate Ancient City"), ["locate structure ancient_city"]],
    [tr(player, "วาร์ปไปพิกัด 0 100 0", "TP to 0 100 0"), ["tp @s 0 100 0"]]
  ];
  const form = new ActionFormData()
    .title(fmtTitle(player, tr(player, "วาร์ป / บัฟยา / จัดการโลก", "World & Effect Tools")))
    .body(tr(player, "เลือกคำสั่งที่ต้องการ:", "Choose a command:"));
  for (const [label] of cmds) form.button(label);
  const res = await showFormSafe(player, form);
  if (res.canceled) return;
  const list = cmds[res.selection]?.[1];
  if (list) for (const c of list) runCmd(player, c);
}

async function openCustomCommandMenu(player) {
  const templates = [
    tr(player, "(พิมพ์คำสั่งเองในช่องล่าง)", "(Type command below)"),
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
    .title(fmtTitle(player, tr(player, "รันคำสั่ง Minecraft ทุกคำสั่ง", "Run Any Minecraft Command")))
    .dropdown(tr(player, "แม่แบบคำสั่งด่วน:", "Quick Template:"), templates, { defaultValueIndex: 0 })
    .textField(tr(player, "พิมพ์คำสั่ง (ไม่ต้องใส่ / ก็ได้):", "Command:"), "/summon wither ~ ~ ~5");
  const res = await showFormSafe(player, form);
  if (res.canceled) return;
  const tmpl = res.formValues[0] > 0 ? templates[res.formValues[0]] : "";
  const typed = String(res.formValues[1] || "").trim();
  const cmd = typed || tmpl;
  if (cmd) runCmd(player, cmd);
}

function playBedrockMusicChoice(player, choiceIdx) {
  const mCmd = (c) => {
    try { player.runCommand(c); }
    catch { try { player.dimension.runCommand(c.replace(/@s\\b/g, JSON.stringify(player.name))); } catch {} }
  };
  mCmd("music stop 0");
  mCmd("stopsound @s");
  if (choiceIdx === 1) {
    mCmd("music play record.creator 1.0 1 loop");
    try { player.playSound("omnihud.music.track1", { volume: 1.0, pitch: 1.0 }); } catch {}
  } else if (choiceIdx === 2) {
    mCmd("music play record.pigstep 1.0 1 loop");
  } else if (choiceIdx === 3) {
    mCmd("music play record.otherside 1.0 1 loop");
  } else if (choiceIdx === 4) {
    mCmd("music play record.precipice 1.0 1 loop");
  } else if (choiceIdx === 5) {
    try { player.playSound("omnihud.music.track1", { volume: 1.0, pitch: 1.0 }); } catch {}
  }
}

async function openMusicUrlModal(player) {
  const list = loadPlaylist(player);
  const curUrl = list[0]?.url || "https://www.youtube.com/watch?v=K4DyBUG242c";
  const curTitle = String(player.getDynamicProperty(NOW_PLAYING_PROP) || list[0]?.name || "None");
  const hub = new ActionFormData()
    .title(fmtTitle(player, tr(player, "OmniHUD - เครื่องเล่นเพลง & ลิงก์ YouTube", "OmniHUD - Music Player")))
    .body(tr(player, \`เพลงล่าสุด: \${curTitle}\\nลิงก์: \${curUrl}\`, \`Last Track: \${curTitle}\\nURL: \${curUrl}\`))
    .button(tr(player, "> ใส่ลิงก์เพลง YouTube & กดเล่นทันที", "> Paste YouTube URL & Play Now"))
    .button(tr(player, "> กดเล่นเพลงตอนนี้เลย (Creator Beat)", "> Play Music Now (Creator Beat)"))
    .button(tr(player, "> เล่นเพลง Pigstep (PvP Beat)", "> Play Pigstep (PvP Beat)"))
    .button(tr(player, "> เล่นเพลง Otherside", "> Play Otherside"))
    .button(tr(player, "> เล่นเพลง Precipice", "> Play Precipice"))
    .button(tr(player, "> เล่นเพลงจากแพ็ก .mcpack (Track 1)", "> Play Pack Track 1 (.mcpack)"))
    .button(tr(player, "หยุดเล่นเพลงทั้งหมด (Stop)", "Stop All Music"))
    .button(tr(player, "< กลับเมนูหลัก", "< Back"));

  const pick = await showFormSafe(player, hub);
  if (pick.canceled || pick.selection === 7) {
    if (!pick.canceled) await openMainMenu(player);
    return;
  }
  if (pick.selection >= 1 && pick.selection <= 5) {
    playBedrockMusicChoice(player, pick.selection);
    player.sendMessage(tr(player, "§a[OmniHUD Music] กำลังเล่นเพลงในเกมแล้ว!", "§a[OmniHUD Music] Playing music now!"));
    return;
  }
  if (pick.selection === 6) {
    playBedrockMusicChoice(player, 0);
    player.setDynamicProperty(NOW_PLAYING_PROP, "");
    player.sendMessage(tr(player, "§e[OmniHUD Music] หยุดเล่นเพลงแล้ว", "§e[OmniHUD Music] Stopped music"));
    return;
  }

  const form = new ModalFormData()
    .title(fmtTitle(player, tr(player, "ใส่ลิงก์เพลง YouTube & กดเล่น", "YouTube Music Link & Play")))
    .textField(tr(player, "ช่องวางลิงก์ YouTube:", "Paste YouTube URL:"), "https://www.youtube.com/watch?v=...", { defaultValue: curUrl })
    .textField(tr(player, "ชื่อเพลง:", "Track Name:"), "My Music Track")
    .dropdown(tr(player, "เลือกเสียงเพลงที่จะเล่น:", "Music Track:"), [
      tr(player, "> เล่นเพลงทันที (Creator Beat)", "> Play Immediately (Creator Beat)"),
      tr(player, "> เล่นเพลง Pigstep (PvP)", "> Play Pigstep (PvP)"),
      tr(player, "> เล่นเพลง Otherside", "> Play Otherside"),
      tr(player, "> เล่นเพลง Precipice", "> Play Precipice"),
      tr(player, "> เล่นเพลงจากแพ็ก .mcpack", "> Play Pack Track 1"),
      tr(player, "หยุดเพลง", "Stop Music")
    ], { defaultValueIndex: 0 })
    .submitButton(tr(player, "> กดเล่นเพลงทันที", "> Play Music Now"));

  const res = await showFormSafe(player, form);
  if (res.canceled) return;
  const url = String(res.formValues[0] || "").trim();
  const title = String(res.formValues[1] || "").trim() || url || "YouTube Track";
  const mode = Number(res.formValues[2] || 0);

  if (url) {
    list.unshift({ name: title, url });
    savePlaylist(player, list);
    player.setDynamicProperty(NOW_PLAYING_PROP, title);
  }
  if (mode === 5) {
    playBedrockMusicChoice(player, 0);
    player.setDynamicProperty(NOW_PLAYING_PROP, "");
  } else {
    playBedrockMusicChoice(player, mode + 1);
    player.sendMessage(tr(player, \`§a[OmniHUD Music] บันทึก & กำลังเล่นเพลง: \${title}\`, \`§a[OmniHUD Music] Saved & Playing: \${title}\`));
  }
}

const MENU_OPEN_CD = new Map();

function triggerOpenMenu(player) {
  if (!player) return;
  const now = system.currentTick;
  const prev = MENU_OPEN_CD.get(player.id) || 0;
  if (now - prev < 10) return;
  MENU_OPEN_CD.set(player.id, now);
  system.run(() => openMainMenu(player));
}

system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
  itemComponentRegistry.registerCustomComponent("omnihud:tuner_component", {
    onUse(ev) {
      if (ev.source) triggerOpenMenu(ev.source);
    },
    onUseOn(ev) {
      if (ev.source) triggerOpenMenu(ev.source);
    }
  });
  itemComponentRegistry.registerCustomComponent("omnihud:radar_component", {
    onUse(ev) {
      if (ev.source) system.run(() => triggerRadarPlayyer(ev.source));
    },
    onUseOn(ev) {
      if (ev.source) system.run(() => triggerRadarPlayyer(ev.source));
    }
  });
  itemComponentRegistry.registerCustomComponent("omnihud:bat_component", {
    onHitEntity(ev) {
      if (ev.hitEntity) applyBatLethalCombo(ev.hitEntity, ev.attackingEntity);
    }
  });
});

world.afterEvents.playerSpawn.subscribe((ev) => {
  if (!ev.initialSpawn || !ev.player) return;
  const player = ev.player;
  system.runTimeout(() => {
    try {
      const ok = typeof player.isValid === "function" ? player.isValid() : player.isValid;
      if (!ok) return;
    } catch { return; }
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
    } else {
      applyInventoryLock(player, getBoolWorldProp(LOCK_ITEMS_WORLD_PROP, true));
    }
    if (!getBoolWorldProp(HOUSE_BUILT_WORLD_PROP, false)) {
      world.setDynamicProperty(HOUSE_BUILT_WORLD_PROP, true);
      system.runTimeout(() => buildStockedHouse(player), 20);
    }
  }, 30);
});

world.afterEvents.itemUse.subscribe((ev) => {
  const { source: player, itemStack } = ev;
  if (!player || !itemStack) return;
  const id = itemStack.typeId;
  if (id === "omnihud:tuner" || (player.isSneaking && (id === "minecraft:compass" || id === "minecraft:clock" || id === "minecraft:nether_star"))) {
    triggerOpenMenu(player);
  } else if (id === "omnihud:radarplayyer") {
    system.run(() => triggerRadarPlayyer(player));
  }
});

if (world.afterEvents.itemUseOn) {
  world.afterEvents.itemUseOn.subscribe((ev) => {
    const { source: player, itemStack } = ev;
    if (!player || !itemStack) return;
    const id = itemStack.typeId;
    if (id === "omnihud:tuner") {
      triggerOpenMenu(player);
    } else if (id === "omnihud:radarplayyer") {
      system.run(() => triggerRadarPlayyer(player));
    }
  });
}

if (world.afterEvents.entityItemDrop) {
  world.afterEvents.entityItemDrop.subscribe((ev) => {
    const entity = ev.entity;
    if (!entity || entity.typeId !== "minecraft:player") return;
    const lockAll = getBoolWorldProp(LOCK_ITEMS_WORLD_PROP, true);
    const inv = entity.getComponent("minecraft:inventory")?.container;
    if (!inv) return;
    for (const dropEnt of (ev.items || [])) {
      try {
        const comp = dropEnt.getComponent("minecraft:item");
        const stack = comp?.itemStack;
        if (!stack) continue;
        if (lockAll || stack.typeId === "omnihud:tuner") {
          inv.addItem(prepareStack(stack, true, entity));
          dropEnt.remove();
        }
      } catch {}
    }
  });
}

world.afterEvents.entityHurt.subscribe((ev) => {
  const src = ev.damageSource;
  const attacker = src?.damagingEntity;
  if (!attacker || src?.cause !== "entityAttack" || ev.hurtEntity?.id === attacker.id) return;
  try {
    const eq = attacker.getComponent("minecraft:equippable");
    const held = eq?.getEquipment(EquipmentSlot.Mainhand);
    if (held?.typeId === "omnihud:bat" || (held?.typeId === "minecraft:wooden_sword" && String(held?.nameTag || "").includes("bat"))) {
      applyBatLethalCombo(ev.hurtEntity, attacker);
    }
  } catch {}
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
  const batTex3d = fs.readFileSync(path.join(BLENDER_BAT_DIR, "bat_3d_tex.png"));
  const batIcon = fs.readFileSync(path.join(BLENDER_BAT_DIR, "bat_icon_16.png"));
  const batJavaModel = fs.readFileSync(path.join(BLENDER_BAT_DIR, "java_bat_3d.json"));
  const rdTex3d = fs.readFileSync(path.join(BLENDER_RADAR_DIR, "radar_3d_tex.png"));
  const rdIcon = fs.readFileSync(path.join(BLENDER_RADAR_DIR, "radar_icon_16.png"));
  const rdJavaModel = fs.readFileSync(path.join(BLENDER_RADAR_DIR, "java_radar_3d.json"));

  for (const resDir of targets) {
    const themesRoot = path.join(resDir, "assets", "omnihud", "textures", "themes");
    fs.rmSync(themesRoot, { recursive: true, force: true });
    writePng(path.join(resDir, "omnihud.png"), iconCanvas);

    // Clean up old snowball weapon overrides so vanilla snowballs remain untouched
    for (const staleRel of [
      path.join("assets", "omnihud", "textures", "item", "snowball_3d.png"),
      path.join("assets", "omnihud", "models", "item", "snowball_3d.json"),
      path.join("assets", "minecraft", "textures", "item", "snowball.png"),
      path.join("assets", "minecraft", "models", "item", "snowball.json"),
      path.join("assets", "minecraft", "items", "snowball.json")
    ]) {
      const stalePath = path.join(resDir, staleRel);
      if (fs.existsSync(stalePath)) fs.unlinkSync(stalePath);
    }

    // Bundle Blender 3D bat + radarplayyer models & sprites into each Java mod
    fs.mkdirSync(path.join(resDir, "assets", "omnihud", "textures", "item"), { recursive: true });
    fs.mkdirSync(path.join(resDir, "assets", "minecraft", "textures", "item"), { recursive: true });
    fs.mkdirSync(path.join(resDir, "assets", "minecraft", "models", "item"), { recursive: true });
    fs.writeFileSync(path.join(resDir, "assets", "omnihud", "textures", "item", "bat_3d.png"), batTex3d);
    fs.writeFileSync(path.join(resDir, "assets", "minecraft", "textures", "item", "wooden_sword.png"), batIcon);
    fs.writeFileSync(path.join(resDir, "assets", "omnihud", "textures", "item", "radarplayyer_3d.png"), rdTex3d);
    fs.writeFileSync(path.join(resDir, "assets", "minecraft", "textures", "item", "recovery_compass.png"), rdIcon);
    if (resDir === JAVA_263_RES) {
      fs.mkdirSync(path.join(resDir, "assets", "omnihud", "models", "item"), { recursive: true });
      fs.mkdirSync(path.join(resDir, "assets", "minecraft", "items"), { recursive: true });
      fs.writeFileSync(path.join(resDir, "assets", "omnihud", "models", "item", "bat_3d.json"), batJavaModel);
      fs.writeFileSync(path.join(resDir, "assets", "omnihud", "models", "item", "radarplayyer_3d.json"), rdJavaModel);
      writeUtf8NoBom(path.join(resDir, "assets", "minecraft", "items", "wooden_sword.json"), {
        model: {
          type: "minecraft:select",
          property: "minecraft:display_context",
          cases: [
            { when: ["gui"], model: { type: "minecraft:model", model: "minecraft:item/wooden_sword" } }
          ],
          fallback: { type: "minecraft:model", model: "omnihud:item/bat_3d" }
        }
      });
      writeUtf8NoBom(path.join(resDir, "assets", "minecraft", "items", "recovery_compass.json"), {
        model: {
          type: "minecraft:model",
          model: "omnihud:item/radarplayyer_3d"
        }
      });
    } else {
      fs.writeFileSync(path.join(resDir, "assets", "minecraft", "models", "item", "wooden_sword.json"), batJavaModel);
      fs.writeFileSync(path.join(resDir, "assets", "minecraft", "models", "item", "recovery_compass.json"), rdJavaModel);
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
      "omnihud.category": "OmniHUD Studio",
      "item.minecraft.wooden_sword": "bat",
      "item.minecraft.recovery_compass": "radarplayyer"
    });
    writeUtf8NoBom(path.join(resDir, "assets", "omnihud", "lang", "th_th.json"), {
      "omnihud.title": "ตั้งค่า OmniHUD Studio",
      "omnihud.key.open": "เปิดหน้าตั้งค่า OmniHUD",
      "omnihud.category": "OmniHUD Studio",
      "item.minecraft.wooden_sword": "bat",
      "item.minecraft.recovery_compass": "radarplayyer"
    });
    writeUtf8NoBom(path.join(resDir, "assets", "minecraft", "lang", "en_us.json"), {
      "item.minecraft.wooden_sword": "bat",
      "item.minecraft.recovery_compass": "radarplayyer"
    });
    writeUtf8NoBom(path.join(resDir, "assets", "minecraft", "lang", "th_th.json"), {
      "item.minecraft.wooden_sword": "bat",
      "item.minecraft.recovery_compass": "radarplayyer"
    });
  }
  console.log(`Generated ${decodedTemplates.size} clean beveled container textures x 5 themes across all 3 Java resource trees.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))) {
  generateBedrockPacks();
  generateJavaPacksAndModAssets();
}
