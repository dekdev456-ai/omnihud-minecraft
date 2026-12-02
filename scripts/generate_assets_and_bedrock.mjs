import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";

const ROOT = "D:/Modminecraft-bedrock-Java";
const DIST_BEDROCK = path.join(ROOT, "dist", "bedrock");
const BEDROCK_DIR = path.join(ROOT, "bedrock-addon");
const RP_DIR = path.join(BEDROCK_DIR, "resource_pack");
const BP_DIR = path.join(BEDROCK_DIR, "behavior_pack");
const JAVA_COMMON_RES = path.join(ROOT, "java-mod", "common", "src", "main", "resources");
const JAVA_263_RES = path.join(ROOT, "java-mod-26.3", "src", "main", "resources");
const JAVA_120_RES = path.join(ROOT, "java-mod-1.20.1", "common", "src", "main", "resources");

// Deterministic UUIDs so RP <-> BP dependencies match cleanly across rebuilds
const RP_HEADER_UUID = "9b2a8f40-4d8e-4c11-9a10-202600000001";
const RP_MODULE_UUID = "9b2a8f40-4d8e-4c11-9a10-202600000002";
const BP_HEADER_UUID = "9b2a8f40-4d8e-4c11-9a10-202600000003";
const BP_DATA_UUID   = "9b2a8f40-4d8e-4c11-9a10-202600000004";
const BP_SCRIPT_UUID = "9b2a8f40-4d8e-4c11-9a10-202600000005";

// ============================================================================
// 1. CRC32, PNG RGBA Encoder & POSIX-clean ZIP Writer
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
    raw[rowStart] = 0; // filter type None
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

function writeZipFromFiles(entries, outZipPath) {
  fs.mkdirSync(path.dirname(outZipPath), { recursive: true });
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  // Deterministic timestamp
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
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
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
    label: "Neon Strike (Free Fire Esports)",
    panelBg: "#0E1528",
    panelInner: "#141F38",
    borderPrimary: "#00F0FF",
    borderSecondary: "#FFB800",
    slotBg: "#111A30",
    slotBorder: "#2D4F7A",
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
    slotBg: "#0F1219",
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
    label: "Booyah Crimson",
    panelBg: "#1C0C10",
    panelInner: "#291117",
    borderPrimary: "#FF3B30",
    borderSecondary: "#FF9500",
    slotBg: "#16090D",
    slotBorder: "#7D232A",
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
    slotBg: "#17100B",
    slotBorder: "#805C24",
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
    slotBg: "#22121F",
    slotBorder: "#964E75",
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
// 3. Procedural Texture Generators
// ============================================================================
function generateModIcon(size = 256) {
  const c = createCanvas(size, size);
  const bg = hexToRgba("#0B1120");
  const inner = hexToRgba("#141F38");
  const cyan = hexToRgba("#00F0FF");
  const gold = hexToRgba("#FFB800");
  const white = hexToRgba("#F2F7FF");
  const darkRing = hexToRgba("#080D18");

  // Rounded dark backdrop
  fillRect(c, 0, 0, size, size, bg);
  fillRect(c, 12, 12, size - 24, size - 24, inner);
  strokeRect(c, 12, 12, size - 24, size - 24, 6, cyan);

  // Corner gold esports brackets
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

  // Center Free Fire tactical reticle + HUD bar
  const cx = size / 2;
  const cy = size / 2 - 14;
  fillCircle(c, cx, cy, 56, darkRing);
  strokeCircle(c, cx, cy, 56, 7, cyan);
  strokeCircle(c, cx, cy, 38, 4, gold);
  fillCircle(c, cx, cy, 10, gold);

  // Crosshair ticks
  fillRect(c, cx - 3, cy - 72, 6, 22, white);
  fillRect(c, cx - 3, cy + 50, 6, 22, white);
  fillRect(c, cx - 72, cy - 3, 22, 6, white);
  fillRect(c, cx + 50, cy - 3, 22, 6, white);

  // Bottom mini hotbar preview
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

function drawPanelNineSlice(theme, w = 32, h = 32, opaque = true) {
  const c = createCanvas(w, h);
  const bgAlpha = opaque ? 242 : 210;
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
  fillRect(c, 4, 4, w - 8, h - 8, inner);
  strokeRect(c, 0, 0, w, h, 1, hexToRgba("#05070D", 230));
  strokeRect(c, 1, 1, w - 2, h - 2, 1, b1);
  strokeRect(c, 2, 2, w - 4, h - 4, 1, hexToRgba(theme.borderSecondary, 140));

  // Corner ornaments inside the 6px nine-slice border
  const corners = [[1, 1], [w - 5, 1], [1, h - 5], [w - 5, h - 5]];
  for (const [cx, cy] of corners) {
    fillRect(c, cx, cy, 4, 4, b2);
  }
  return c;
}

function drawSlotTexture(theme, inverted = false) {
  const c = createCanvas(18, 18);
  const bg = hexToRgba(inverted ? theme.panelInner : theme.slotBg, 235);
  const border = hexToRgba(theme.slotBorder);
  const accent = hexToRgba(theme.borderPrimary, 140);
  fillRect(c, 0, 0, 18, 18, bg);
  strokeRect(c, 0, 0, 18, 18, 1, border);
  // Subtle top-left bevel
  fillRect(c, 1, 1, 16, 1, hexToRgba("#000000", 110));
  fillRect(c, 1, 1, 1, 16, hexToRgba("#000000", 110));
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
  return c;
}

function drawHotbarSlot(theme) {
  const c = createCanvas(20, 22);
  fillRect(c, 0, 0, 20, 22, hexToRgba(theme.panelBg, 215));
  fillRect(c, 0, 0, 20, 2, hexToRgba(theme.borderPrimary, 200));
  fillRect(c, 0, 20, 20, 2, hexToRgba(theme.borderSecondary, 200));
  strokeRect(c, 1, 2, 18, 18, 1, hexToRgba(theme.slotBorder, 190));
  return c;
}

function drawHotbarCap(theme, left) {
  const c = createCanvas(2, 22);
  fillRect(c, 0, 0, 2, 22, hexToRgba(theme.borderPrimary));
  fillRect(c, left ? 1 : 0, 2, 1, 18, hexToRgba(theme.borderSecondary));
  return c;
}

function drawSelectedHotbarSlot(theme) {
  const c = createCanvas(24, 24);
  const col = hexToRgba(theme.activeSlot);
  const glow = hexToRgba(theme.borderPrimary, 160);
  strokeRect(c, 0, 0, 24, 24, 1, glow);
  strokeRect(c, 1, 1, 22, 22, 2, col);
  // Corner notches
  fillRect(c, 0, 0, 4, 4, col);
  fillRect(c, 20, 0, 4, 4, col);
  fillRect(c, 0, 20, 4, 4, col);
  fillRect(c, 20, 20, 4, 4, col);
  return c;
}

function drawButtonTexture(theme, state = "normal", w = 32, h = 20) {
  const c = createCanvas(w, h);
  const bgHex = state === "hover" ? theme.buttonHover : (state === "pressed" ? theme.buttonPressed : theme.buttonBg);
  const borderHex = state === "hover" ? theme.borderSecondary : theme.borderPrimary;
  fillRect(c, 0, 0, w, h, hexToRgba(bgHex, 238));
  strokeRect(c, 0, 0, w, h, 1, hexToRgba("#05070D", 230));
  strokeRect(c, 1, 1, w - 2, h - 2, 1, hexToRgba(borderHex, state === "disabled" ? 100 : 240));
  if (state === "hover" && theme.id !== "VANILLA_CLASSIC") {
    fillRect(c, 2, 2, w - 4, 1, hexToRgba("#FFFFFF", 60));
  }
  return c;
}

// Java Edition Container Textures (256x256 standard sheet, 176x166 window area)
function drawJavaContainerSheet(theme, kind) {
  const c = createCanvas(256, 256);
  const winW = kind === "generic_54" ? 176 : 176;
  const winH = kind === "generic_54" ? 222 : 166;
  const panel = drawPanelNineSlice(theme, winW, winH, true);
  // Blit panel into top-left of 256x256
  for (let y = 0; y < winH; y++) {
    for (let x = 0; x < winW; x++) {
      const idx = (y * winW + x) * 4;
      setPixel(c, x, y, [panel.data[idx], panel.data[idx + 1], panel.data[idx + 2], panel.data[idx + 3]]);
    }
  }

  const slot = drawSlotTexture(theme, false);
  const placeSlot = (sx, sy) => {
    for (let y = 0; y < 18; y++) {
      for (let x = 0; x < 18; x++) {
        const idx = (y * 18 + x) * 4;
        setPixel(c, sx + x, sy + y, [slot.data[idx], slot.data[idx + 1], slot.data[idx + 2], slot.data[idx + 3]]);
      }
    }
  };

  // Player inventory slots (present in most containers)
  const invYOffset = kind === "generic_54" ? 140 : 84;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 9; col++) {
      placeSlot(7 + col * 18, invYOffset + row * 18);
    }
  }
  for (let col = 0; col < 9; col++) {
    placeSlot(7 + col * 18, invYOffset + 58);
  }

  const accent = hexToRgba(theme.borderPrimary);
  const secondary = hexToRgba(theme.borderSecondary);

  if (kind === "crafting_table") {
    for (let r = 0; r < 3; r++) {
      for (let col = 0; col < 3; col++) {
        placeSlot(29 + col * 18, 16 + r * 18);
      }
    }
    // Output larger slot
    fillRect(c, 119, 30, 26, 26, hexToRgba(theme.slotBg));
    strokeRect(c, 119, 30, 26, 26, 2, secondary);
    // Arrow
    fillRect(c, 90, 41, 16, 4, accent);
    fillRect(c, 102, 37, 4, 12, accent);
    fillRect(c, 106, 39, 4, 8, accent);
  } else if (kind === "inventory") {
    for (let a = 0; a < 4; a++) placeSlot(7, 7 + a * 18); // Armor
    placeSlot(76, 61); // Offhand
    fillRect(c, 25, 7, 50, 72, hexToRgba("#050812", 220)); // Paperdoll
    strokeRect(c, 25, 7, 50, 72, 1, accent);
    for (let r = 0; r < 2; r++) for (let col = 0; col < 2; col++) placeSlot(97 + col * 18, 17 + r * 18);
    placeSlot(153, 27); // Output
    fillRect(c, 136, 34, 12, 3, accent);
  } else if (kind === "generic_54") {
    for (let r = 0; r < 6; r++) for (let col = 0; col < 9; col++) placeSlot(7 + col * 18, 17 + r * 18);
  } else if (kind === "furnace") {
    placeSlot(55, 16);
    placeSlot(55, 52);
    fillRect(c, 111, 30, 26, 26, hexToRgba(theme.slotBg));
    strokeRect(c, 111, 30, 26, 26, 2, secondary);
    fillRect(c, 80, 41, 18, 4, accent);
  } else if (kind === "anvil") {
    placeSlot(26, 46);
    placeSlot(75, 46);
    placeSlot(133, 46);
    fillRect(c, 59, 19, 110, 16, hexToRgba("#050812", 230));
    strokeRect(c, 59, 19, 110, 16, 1, accent);
  }
  return c;
}

// ============================================================================
// 4. Write Bedrock Resource Pack + Subpacks + JSON UI
// ============================================================================
function writeThemeTexturesToDir(texDir, theme) {
  const nineslice6 = { nineslice_size: 6, base_size: [32, 32] };
  const nineslice3 = { nineslice_size: 3, base_size: [18, 18] };
  const nineslice4Btn = { nineslice_size: 4, base_size: [32, 20] };

  const opaquePanel = drawPanelNineSlice(theme, 32, 32, true);
  const hollowPanel = drawPanelNineSlice(theme, 32, 32, false);
  for (const name of ["dialog_background_opaque"]) {
    writePng(path.join(texDir, `${name}.png`), opaquePanel);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), nineslice6);
  }
  for (const name of ["dialog_background_hollow_1", "dialog_background_hollow_2", "dialog_background_hollow_3", "dialog_background_hollow_4"]) {
    writePng(path.join(texDir, `${name}.png`), hollowPanel);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), nineslice6);
  }

  const slotNormal = drawSlotTexture(theme, false);
  const slotInvert = drawSlotTexture(theme, true);
  const slotHover = drawHighlightSlot(theme);
  for (const name of ["item_cell", "cell_image", "cell_image_normal"]) {
    writePng(path.join(texDir, `${name}.png`), slotNormal);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), nineslice3);
  }
  writePng(path.join(texDir, "cell_image_invert.png"), slotInvert);
  writeUtf8NoBom(path.join(texDir, "cell_image_invert.json"), nineslice3);

  for (const name of ["highlight_slot", "focus_border_selected"]) {
    writePng(path.join(texDir, `${name}.png`), slotHover);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), nineslice3);
  }

  // Hotbar
  const hbSlot = drawHotbarSlot(theme);
  for (let i = 0; i <= 8; i++) {
    writePng(path.join(texDir, `hotbar_${i}.png`), hbSlot);
  }
  writePng(path.join(texDir, "hotbar_start_cap.png"), drawHotbarCap(theme, true));
  writePng(path.join(texDir, "hotbar_end_cap.png"), drawHotbarCap(theme, false));
  writePng(path.join(texDir, "selected_hotbar_slot.png"), drawSelectedHotbarSlot(theme));

  // Buttons
  const btnNorm = drawButtonTexture(theme, "normal");
  const btnHover = drawButtonTexture(theme, "hover");
  const btnPress = drawButtonTexture(theme, "pressed");
  for (const name of ["button_borderless_light", "button_borderless_dark"]) {
    writePng(path.join(texDir, `${name}.png`), btnNorm);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), nineslice4Btn);
  }
  for (const name of ["button_borderless_lighthover", "button_borderless_darkhover"]) {
    writePng(path.join(texDir, `${name}.png`), btnHover);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), nineslice4Btn);
  }
  for (const name of ["button_borderless_lightpressed", "button_borderless_darkpressed"]) {
    writePng(path.join(texDir, `${name}.png`), btnPress);
    writeUtf8NoBom(path.join(texDir, `${name}.json`), nineslice4Btn);
  }
}

function buildGlobalVariables(theme, hotbarOffset, paperdollOffset, layoutLabel) {
  return {
    "$title_text_color": theme.textTitle,
    "$body_text_color": theme.textPrimary,
    "$main_header_text_color": theme.textTitle,
    "$generic_button_text_color": theme.textPrimary,
    "$pocket_title_text_color": theme.textTitle,
    "$light_button_default_text_color": theme.textPrimary,
    "$light_button_hover_text_color": theme.textAccent,
    "$light_button_pressed_text_color": theme.textAccent,
    "$dark_button_default_text_color": theme.textPrimary,
    "$dark_button_hover_text_color": theme.textAccent,
    "$dark_button_pressed_text_color": theme.textAccent,
    "$omnihud_hotbar_offset": hotbarOffset,
    "$omnihud_paperdoll_offset": paperdollOffset,
    "$omnihud_accent_color": theme.accentRgb,
    "$omnihud_bg_color": theme.bgRgb,
    "$omnihud_theme_label": `${theme.label} | ${layoutLabel}`
  };
}

function generateBedrockPacks() {
  fs.rmSync(BEDROCK_DIR, { recursive: true, force: true });
  fs.mkdirSync(RP_DIR, { recursive: true });
  fs.mkdirSync(BP_DIR, { recursive: true });

  const iconCanvas = generateModIcon(256);
  writePng(path.join(RP_DIR, "pack_icon.png"), iconCanvas);
  writePng(path.join(BP_DIR, "pack_icon.png"), iconCanvas);

  const subpacks = [
    { folder_name: "cyber_neon_ff",   name: "Neon Strike + Free Fire Mobile Pro HUD", theme: THEMES.CYBER_NEON,      hotbarOffset: [0, -18], paperdollOffset: [16, 18], layout: "FF Mobile Pro" },
    { folder_name: "cyber_neon_claw", name: "Neon Strike + Free Fire 3-4 Finger Claw", theme: THEMES.CYBER_NEON,     hotbarOffset: [0, -28], paperdollOffset: [18, 22], layout: "FF Claw" },
    { folder_name: "cyber_neon_pc",   name: "Neon Strike + PC Esports HUD",            theme: THEMES.CYBER_NEON,     hotbarOffset: [0, -4],  paperdollOffset: [15, 15], layout: "PC Esports" },
    { folder_name: "dark_glass",      name: "Obsidian Glass Minimal + Balanced HUD",   theme: THEMES.DARK_GLASS,     hotbarOffset: [0, -8],  paperdollOffset: [15, 15], layout: "Balanced" },
    { folder_name: "crimson_fire",    name: "Booyah Crimson + Free Fire Mobile Pro",   theme: THEMES.CRIMSON_FIRE,   hotbarOffset: [0, -18], paperdollOffset: [16, 18], layout: "FF Mobile Pro" },
    { folder_name: "royal_gold",      name: "Royal Fantasy RPG + Balanced HUD",        theme: THEMES.ROYAL_GOLD,     hotbarOffset: [0, -8],  paperdollOffset: [15, 15], layout: "Balanced" },
    { folder_name: "sakura_pastel",   name: "Sakura Blossom + Balanced HUD",           theme: THEMES.SAKURA_PASTEL,  hotbarOffset: [0, -8],  paperdollOffset: [15, 15], layout: "Balanced" },
    { folder_name: "vanilla_ff_hud",  name: "Vanilla Theme + Free Fire Mobile Pro",    theme: THEMES.VANILLA_CLASSIC,hotbarOffset: [0, -18], paperdollOffset: [16, 18], layout: "FF Mobile Pro" }
  ];

  const rpManifest = {
    format_version: 2,
    header: {
      name: "OmniHUD Studio - Global UI & Free Fire HUD (1.20-26.x)",
      description: "All-in-One Free Fire HUD layout + 6 Full-Game UI Themes + Full-Song Music Support (1.20.0 - 26.x). Tap Gear icon to switch Theme & Layout!",
      uuid: RP_HEADER_UUID,
      version: [2, 0, 0],
      min_engine_version: [1, 20, 0]
    },
    modules: [
      {
        type: "resources",
        uuid: RP_MODULE_UUID,
        version: [2, 0, 0]
      }
    ],
    subpacks: subpacks.map((sp) => ({
      folder_name: sp.folder_name,
      name: sp.name,
      memory_tier: 1
    }))
  };
  writeUtf8NoBom(path.join(RP_DIR, "manifest.json"), rpManifest);

  // Base textures & global variables (default: Cyber Neon FF)
  writeThemeTexturesToDir(path.join(RP_DIR, "textures", "ui"), THEMES.CYBER_NEON);
  writeUtf8NoBom(
    path.join(RP_DIR, "ui", "_global_variables.json"),
    buildGlobalVariables(THEMES.CYBER_NEON, [0, -18], [16, 18], "FF Mobile Pro")
  );

  // Subpacks
  for (const sp of subpacks) {
    const spDir = path.join(RP_DIR, "subpacks", sp.folder_name);
    writeThemeTexturesToDir(path.join(spDir, "textures", "ui"), sp.theme);
    writeUtf8NoBom(
      path.join(spDir, "ui", "_global_variables.json"),
      buildGlobalVariables(sp.theme, sp.hotbarOffset, sp.paperdollOffset, sp.layout)
    );
  }

  // ui/_ui_defs.json
  writeUtf8NoBom(path.join(RP_DIR, "ui", "_ui_defs.json"), {
    ui_defs: [
      "ui/hud_screen.json",
      "ui/pause_screen.json"
    ]
  });

  const makeAccentLayer = (ctrlName, toggleName, colorRgb) => ({
    [ctrlName]: {
      "type": "panel",
      "size": ["100%", "100%"],
      "controls": [
        {
          "top_line": {
            "type": "image",
            "texture": "textures/ui/White",
            "color": colorRgb,
            "alpha": 0.72,
            "size": ["100%", 2],
            "anchor_from": "top_middle",
            "anchor_to": "top_middle"
          }
        },
        {
          "corner_tl": {
            "type": "image",
            "texture": "textures/ui/White",
            "color": colorRgb,
            "alpha": 0.92,
            "size": [18, 2],
            "offset": [6, 6],
            "anchor_from": "top_left",
            "anchor_to": "top_left"
          }
        },
        {
          "corner_tr": {
            "type": "image",
            "texture": "textures/ui/White",
            "color": colorRgb,
            "alpha": 0.92,
            "size": [18, 2],
            "offset": [-6, 6],
            "anchor_from": "top_right",
            "anchor_to": "top_right"
          }
        }
      ],
      "bindings": [
        {
          "binding_type": "view",
          "source_control_name": toggleName,
          "source_property_name": "#toggle_state",
          "target_property_name": "#visible"
        }
      ]
    }
  });

  const makeCrosshairLayer = (ctrlName, toggleName, colorRgb) => ({
    [ctrlName]: {
      "type": "panel",
      "size": [16, 16],
      "controls": [
        {
          "dot": {
            "type": "image",
            "texture": "textures/ui/White",
            "color": [1.0, 0.22, 0.25],
            "alpha": 0.95,
            "size": [2, 2],
            "anchor_from": "center",
            "anchor_to": "center"
          }
        },
        {
          "top_tick": {
            "type": "image",
            "texture": "textures/ui/White",
            "color": colorRgb,
            "alpha": 0.92,
            "size": [1, 4],
            "offset": [0, -5],
            "anchor_from": "center",
            "anchor_to": "center"
          }
        },
        {
          "bot_tick": {
            "type": "image",
            "texture": "textures/ui/White",
            "color": colorRgb,
            "alpha": 0.92,
            "size": [1, 4],
            "offset": [0, 5],
            "anchor_from": "center",
            "anchor_to": "center"
          }
        },
        {
          "left_tick": {
            "type": "image",
            "texture": "textures/ui/White",
            "color": colorRgb,
            "alpha": 0.92,
            "size": [4, 1],
            "offset": [-5, 0],
            "anchor_from": "center",
            "anchor_to": "center"
          }
        },
        {
          "right_tick": {
            "type": "image",
            "texture": "textures/ui/White",
            "color": colorRgb,
            "alpha": 0.92,
            "size": [4, 1],
            "offset": [5, 0],
            "anchor_from": "center",
            "anchor_to": "center"
          }
        }
      ],
      "bindings": [
        {
          "binding_type": "view",
          "source_control_name": toggleName,
          "source_property_name": "#toggle_state",
          "target_property_name": "#visible"
        }
      ]
    }
  });

  // Safe ui/hud_screen.json using modifications & targeted overrides
  const hudScreenJson = {
    namespace: "hud",

    "centered_gui_elements_at_bottom_middle": {
      "offset": "$omnihud_hotbar_offset"
    },

    "hud_player_renderer": {
      "offset": "$omnihud_paperdoll_offset"
    },

    "omnihud_accent_frame": {
      "type": "panel",
      "size": ["100%", "100%"],
      "layer": 1,
      "controls": [
        makeAccentLayer("accent_neon",    "theme_neon_toggle",    THEMES.CYBER_NEON.accentRgb),
        makeAccentLayer("accent_glass",   "theme_glass_toggle",   THEMES.DARK_GLASS.accentRgb),
        makeAccentLayer("accent_crimson", "theme_crimson_toggle", THEMES.CRIMSON_FIRE.accentRgb),
        makeAccentLayer("accent_gold",    "theme_gold_toggle",    THEMES.ROYAL_GOLD.accentRgb),
        makeAccentLayer("accent_sakura",  "theme_sakura_toggle",  THEMES.SAKURA_PASTEL.accentRgb)
      ],
      "bindings": [
        {
          "binding_type": "view",
          "source_control_name": "toggle_frame_state",
          "source_property_name": "#toggle_state",
          "target_property_name": "#visible"
        }
      ]
    },

    "omnihud_crosshair_overlay": {
      "type": "panel",
      "size": [16, 16],
      "anchor_from": "center",
      "anchor_to": "center",
      "layer": 15,
      "controls": [
        makeCrosshairLayer("cross_neon",    "theme_neon_toggle",    THEMES.CYBER_NEON.accentRgb),
        makeCrosshairLayer("cross_glass",   "theme_glass_toggle",   THEMES.DARK_GLASS.accentRgb),
        makeCrosshairLayer("cross_crimson", "theme_crimson_toggle", THEMES.CRIMSON_FIRE.accentRgb),
        makeCrosshairLayer("cross_gold",    "theme_gold_toggle",    THEMES.ROYAL_GOLD.accentRgb),
        makeCrosshairLayer("cross_sakura",  "theme_sakura_toggle",  THEMES.SAKURA_PASTEL.accentRgb)
      ],
      "bindings": [
        {
          "binding_type": "view",
          "source_control_name": "toggle_crosshair_state",
          "source_property_name": "#toggle_state",
          "target_property_name": "#visible"
        }
      ]
    },

    "omnihud_live_badge": {
      "type": "panel",
      "size": [190, 22],
      "anchor_from": "top_left",
      "anchor_to": "top_left",
      "offset": [8, 8],
      "layer": 12,
      "controls": [
        {
          "bg": {
            "type": "image",
            "texture": "textures/ui/dialog_background_hollow_1",
            "size": ["100%", "100%"]
          }
        },
        {
          "label": {
            "type": "label",
            "text": "#text",
            "color": "$omnihud_accent_color",
            "font_scale_factor": 0.85,
            "shadow": true,
            "anchor_from": "left_middle",
            "anchor_to": "left_middle",
            "offset": [8, 0],
            "$omnihud_prefix": "OMNIHUD:",
            "controls": [
              {
                "data_control": {
                  "type": "panel",
                  "size": [0, 0],
                  "property_bag": {
                    "#preserved_text": "OMNIHUD:OmniHUD Ready"
                  },
                  "bindings": [
                    { "binding_name": "#hud_title_text_string" },
                    {
                      "binding_name": "#hud_title_text_string",
                      "binding_name_override": "#preserved_text",
                      "binding_condition": "visibility_changed"
                    },
                    {
                      "binding_type": "view",
                      "source_property_name": "(not (#hud_title_text_string = #preserved_text) and not ((#hud_title_text_string - $omnihud_prefix) = #hud_title_text_string))",
                      "target_property_name": "#visible"
                    }
                  ]
                }
              }
            ],
            "bindings": [
              {
                "binding_type": "view",
                "source_control_name": "data_control",
                "source_property_name": "(#preserved_text - $omnihud_prefix)",
                "target_property_name": "#text"
              }
            ]
          }
        }
      ],
      "bindings": [
        {
          "binding_type": "view",
          "source_control_name": "toggle_badge_state",
          "source_property_name": "#toggle_state",
          "target_property_name": "#visible"
        }
      ]
    },

    "omnihud_quick_drawer": {
      "type": "stack_panel",
      "orientation": "vertical",
      "size": [146, "100%c"],
      "anchor_from": "top_right",
      "anchor_to": "top_right",
      "offset": [-8, 30],
      "layer": 25,
      "controls": [
        {
          "header": {
            "type": "image",
            "texture": "textures/ui/dialog_background_opaque",
            "size": ["100%", 20],
            "controls": [
              {
                "title": {
                  "type": "label",
                  "text": "OmniHUD Quick Menu",
                  "color": "$title_text_color",
                  "font_scale_factor": 0.85,
                  "anchor_from": "center",
                  "anchor_to": "center"
                }
              }
            ]
          }
        },
        {
          "toggle_frame_state@common.toggle": {
            "size": ["100%", 20],
            "$toggle_view_binding_name": "toggle_frame_state",
            "$toggle_default_state": true,
            "$button_text": "HUD Accent Frame"
          }
        },
        {
          "toggle_crosshair_state@common.toggle": {
            "size": ["100%", 20],
            "$toggle_view_binding_name": "toggle_crosshair_state",
            "$toggle_default_state": false,
            "$button_text": "FreeFire Crosshair"
          }
        },
        {
          "toggle_badge_state@common.toggle": {
            "size": ["100%", 20],
            "$toggle_view_binding_name": "toggle_badge_state",
            "$toggle_default_state": true,
            "$button_text": "Status / Theme Badge"
          }
        },
        {
          "theme_neon_toggle@common.toggle": {
            "size": ["100%", 18],
            "$radio_toggle_group": true,
            "$toggle_name": "omnihud_hud_theme",
            "$toggle_view_binding_name": "theme_neon_toggle",
            "$toggle_default_state": true,
            "$button_text": "Theme: Neon Strike"
          }
        },
        {
          "theme_glass_toggle@common.toggle": {
            "size": ["100%", 18],
            "$radio_toggle_group": true,
            "$toggle_name": "omnihud_hud_theme",
            "$toggle_view_binding_name": "theme_glass_toggle",
            "$toggle_default_state": false,
            "$button_text": "Theme: Obsidian Glass"
          }
        },
        {
          "theme_crimson_toggle@common.toggle": {
            "size": ["100%", 18],
            "$radio_toggle_group": true,
            "$toggle_name": "omnihud_hud_theme",
            "$toggle_view_binding_name": "theme_crimson_toggle",
            "$toggle_default_state": false,
            "$button_text": "Theme: Booyah Crimson"
          }
        },
        {
          "theme_gold_toggle@common.toggle": {
            "size": ["100%", 18],
            "$radio_toggle_group": true,
            "$toggle_name": "omnihud_hud_theme",
            "$toggle_view_binding_name": "theme_gold_toggle",
            "$toggle_default_state": false,
            "$button_text": "Theme: Royal Gold"
          }
        },
        {
          "theme_sakura_toggle@common.toggle": {
            "size": ["100%", 18],
            "$radio_toggle_group": true,
            "$toggle_name": "omnihud_hud_theme",
            "$toggle_view_binding_name": "theme_sakura_toggle",
            "$toggle_default_state": false,
            "$button_text": "Theme: Sakura Blossom"
          }
        },
        {
          "tip": {
            "type": "label",
            "text": "$omnihud_theme_label",
            "color": "$omnihud_accent_color",
            "font_scale_factor": 0.72,
            "size": ["100%", 14]
          }
        }
      ],
      "bindings": [
        {
          "binding_type": "view",
          "source_control_name": "omnihud_gear_toggle",
          "source_property_name": "#toggle_state",
          "target_property_name": "#visible"
        }
      ]
    },

    "omnihud_gear_button@common.toggle": {
      "size": [22, 22],
      "anchor_from": "top_right",
      "anchor_to": "top_right",
      "offset": [-6, 6],
      "layer": 30,
      "$toggle_view_binding_name": "omnihud_gear_toggle",
      "$toggle_default_state": false,
      "$button_text": "HUD"
    },

    "root_panel": {
      "modifications": [
        {
          "array_name": "controls",
          "operation": "insert_back",
          "value": [
            { "omnihud_accent_frame@hud.omnihud_accent_frame": {} },
            { "omnihud_crosshair_overlay@hud.omnihud_crosshair_overlay": {} },
            { "omnihud_live_badge@hud.omnihud_live_badge": {} },
            { "omnihud_quick_drawer@hud.omnihud_quick_drawer": {} },
            { "omnihud_gear_button@hud.omnihud_gear_button": {} }
          ]
        }
      ]
    }
  };
  writeUtf8NoBom(path.join(RP_DIR, "ui", "hud_screen.json"), hudScreenJson);

  // Safe ui/pause_screen.json
  const pauseScreenJson = {
    namespace: "pause",

    "omnihud_pause_toggle@common.toggle": {
      "size": [110, 22],
      "anchor_from": "top_right",
      "anchor_to": "top_right",
      "offset": [-10, 10],
      "layer": 40,
      "$toggle_view_binding_name": "omnihud_pause_modal_toggle",
      "$toggle_default_state": false,
      "$button_text": "OmniHUD Studio"
    },

    "omnihud_pause_modal": {
      "type": "image",
      "texture": "textures/ui/dialog_background_opaque",
      "size": [260, 155],
      "anchor_from": "center",
      "anchor_to": "center",
      "layer": 60,
      "controls": [
        {
          "content": {
            "type": "stack_panel",
            "orientation": "vertical",
            "size": ["100% - 16px", "100% - 16px"],
            "anchor_from": "center",
            "anchor_to": "center",
            "controls": [
              {
                "header": {
                  "type": "label",
                  "text": "OmniHUD Studio - Theme & Free Fire HUD",
                  "color": "$title_text_color",
                  "size": ["100%", 16]
                }
              },
              {
                "active_theme": {
                  "type": "label",
                  "text": "$omnihud_theme_label",
                  "color": "$omnihud_accent_color",
                  "font_scale_factor": 0.9,
                  "size": ["100%", 14]
                }
              },
              {
                "guide_1": {
                  "type": "label",
                  "text": "1) Global Theme/Layout: Settings -> Global Resources -> OmniHUD -> Gear Icon",
                  "color": "$body_text_color",
                  "font_scale_factor": 0.8,
                  "size": ["100%", 24]
                }
              },
              {
                "guide_2": {
                  "type": "label",
                  "text": "2) Drag Touch Buttons: Settings -> Touch -> Customize Controls",
                  "color": "$body_text_color",
                  "font_scale_factor": 0.8,
                  "size": ["100%", 22]
                }
              },
              {
                "guide_3": {
                  "type": "label",
                  "text": "3) Live Add-On Menu: Use [OmniHUD Tuner] item or /scriptevent omnihud:menu",
                  "color": "$body_text_color",
                  "font_scale_factor": 0.8,
                  "size": ["100%", 24]
                }
              },
              {
                "close_tip": {
                  "type": "label",
                  "text": "(Tap 'OmniHUD Studio' top-right again to close)",
                  "color": "$omnihud_accent_color",
                  "font_scale_factor": 0.78,
                  "size": ["100%", 14]
                }
              }
            ]
          }
        }
      ],
      "bindings": [
        {
          "binding_type": "view",
          "source_control_name": "omnihud_pause_modal_toggle",
          "source_property_name": "#toggle_state",
          "target_property_name": "#visible"
        }
      ]
    },

    "pause_screen_content": {
      "modifications": [
        {
          "array_name": "controls",
          "operation": "insert_back",
          "value": [
            { "omnihud_pause_toggle@pause.omnihud_pause_toggle": {} },
            { "omnihud_pause_modal@pause.omnihud_pause_modal": {} }
          ]
        }
      ]
    }
  };
  writeUtf8NoBom(path.join(RP_DIR, "ui", "pause_screen.json"), pauseScreenJson);

  // Also put item icon texture in RP so omnihud:tuner displays properly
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
  // Behavior Pack (Script API 2.0.0 + Custom Item)
  // ==========================================================================
  const bpManifest = {
    format_version: 2,
    header: {
      name: "OmniHUD Studio - Behavior & Live HUD Controller",
      description: "Live Free Fire HUD Customizer, Crosshair, Coordinates/Speed Bar & Theme Controller via @minecraft/server-ui.",
      uuid: BP_HEADER_UUID,
      version: [1, 0, 0],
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
      {
        module_name: "@minecraft/server",
        version: "2.0.0"
      },
      {
        module_name: "@minecraft/server-ui",
        version: "2.0.0"
      },
      {
        uuid: RP_HEADER_UUID,
        version: [2, 0, 0]
      }
    ]
  };
  writeUtf8NoBom(path.join(BP_DIR, "manifest.json"), bpManifest);

  writeUtf8NoBom(path.join(BP_DIR, "items", "omnihud_tuner.json"), {
    format_version: "1.21.10",
    "minecraft:item": {
      description: {
        identifier: "omnihud:tuner",
        menu_category: {
          category: "equipment"
        }
      },
      components: {
        "minecraft:icon": "omnihud_tuner",
        "minecraft:max_stack_size": 1,
        "minecraft:display_name": {
          value: "§b⚙ ตั้งค่า OmniHUD Studio"
        }
      }
    }
  });

  writeUtf8NoBom(path.join(BP_DIR, "recipes", "omnihud_tuner.json"), {
    format_version: "1.20.10",
    "minecraft:recipe_shapeless": {
      description: {
        identifier: "omnihud:tuner_recipe"
      },
      tags: ["crafting_table", "inventory"],
      ingredients: [
        { item: "minecraft:stick" },
        { item: "minecraft:dirt" }
      ],
      result: {
        item: "omnihud:tuner",
        count: 1
      }
    }
  });

  const bpMainJs = `import { world, system, ItemStack } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";

const CONFIG_PROP = "omnihud:config";
const RECEIVED_PROP = "omnihud:received_tuner";
const PLAYLIST_PROP = "omnihud:playlist";

const THEMES = [
  { id: "CYBER_NEON",     label: "§bNeon Strike (Free Fire Esports)" },
  { id: "DARK_GLASS",     label: "§fObsidian Glass Minimal" },
  { id: "CRIMSON_FIRE",   label: "§cBooyah Crimson" },
  { id: "ROYAL_GOLD",     label: "§6Royal Fantasy RPG" },
  { id: "SAKURA_PASTEL",  label: "§dSakura Blossom" },
  { id: "VANILLA_CLASSIC",label: "§7Vanilla Classic" }
];

const PRESETS = [
  { id: "FF_2_FINGER", label: "Free Fire 2 นิ้ว (มือถือมาตรฐาน)", hotbarY: -18, scale: 100 },
  { id: "FF_3_CLAW",   label: "Free Fire 3 นิ้ว Claw",          hotbarY: -26, scale: 95 },
  { id: "FF_4_CLAW",   label: "Free Fire 4 นิ้ว Pro Esports",    hotbarY: -32, scale: 90 },
  { id: "PC_ESPORTS",  label: "PC Esports (ขอบล่างคมชัด)",      hotbarY: -4,  scale: 100 }
];

const CROSSHAIRS = ["Default", "Free Fire Red Dot", "Cyber Circle", "Pro Cross"];

function defaultConfig() {
  return {
    themeIndex: 0,
    presetIndex: 0,
    hotbarOffsetY: -18,
    hudScale: 100,
    crosshairIndex: 1,
    showLiveBar: true,
    showCoords: true,
    showSpeed: true,
    nowPlaying: ""
  };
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

function loadConfig(player) {
  try {
    const raw = player.getDynamicProperty(CONFIG_PROP);
    if (typeof raw === "string") {
      return { ...defaultConfig(), ...JSON.parse(raw) };
    }
  } catch {}
  return defaultConfig();
}

function saveConfig(player, cfg) {
  player.setDynamicProperty(CONFIG_PROP, JSON.stringify(cfg));
  pushHudState(player, cfg);
}

function pushHudState(player, cfg) {
  const theme = THEMES[cfg.themeIndex] || THEMES[0];
  const preset = PRESETS[cfg.presetIndex] || PRESETS[0];
  try {
    player.onScreenDisplay.setTitle(\`OMNIHUD:\${theme.label} §7| \${preset.label}\`, {
      stayDuration: 40,
      fadeInDuration: 0,
      fadeOutDuration: 0
    });
  } catch {}
}

async function openMainMenu(player) {
  const cfg = loadConfig(player);
  const theme = THEMES[cfg.themeIndex] || THEMES[0];
  const preset = PRESETS[cfg.presetIndex] || PRESETS[0];

  const form = new ActionFormData()
    .title("§b§l⚙ OmniHUD Studio")
    .body(
      \`§fธีมปัจจุบัน: \${theme.label}\\n\` +
      \`§fรูปแบบ HUD: §e\${preset.label}\\n\` +
      \`§fHotbar Y: §a\${cfg.hotbarOffsetY}px §7| §fScale: §a\${cfg.hudScale}%\\n\` +
      \`§7เลือกเมนูที่ต้องการปรับแต่งด้านล่าง:\`
    )
    .button("🎯 ปรับแต่ง HUD แบบ Free Fire\\n§7(ตำแหน่ง Hotbar, ขนาด, Crosshair, Preset)")
    .button("🎨 เลือกธีม UI ทั้งเกม (6 ธีม)\\n§7(เปลี่ยนสีสัน Live HUD & วิธีตั้ง Subpack)")
    .button("🎵 เปิดเพลง YouTube & เพลงเต็มในเกม\\n§7(บันทึกเพลย์ลิสต์ + เล่น Track เต็มเพลง)")
    .button("📱 คู่มือลากปุ่มสัมผัสบนมือถือ\\n§7(Touch Drag Controls + แถบสถานะ)");

  const res = await form.show(player);
  if (res.canceled) return;

  if (res.selection === 0) {
    await openHudCustomizer(player);
  } else if (res.selection === 1) {
    await openThemeSelector(player);
  } else if (res.selection === 2) {
    await openMusicMenu(player);
  } else if (res.selection === 3) {
    await openTouchGuide(player);
  }
}

async function openMusicMenu(player) {
  const cfg = loadConfig(player);
  const list = loadPlaylist(player);
  const nowStr = cfg.nowPlaying ? \`§a\${cfg.nowPlaying}\` : "§7ยังไม่ได้เลือกเพลง";

  const form = new ActionFormData()
    .title("🎵 OmniHUD YouTube & Full-Song Music")
    .body(
      \`§fเพลงปัจจุบัน: \${nowStr}\\n\` +
      "§7• สำหรับลิงก์ YouTube: วางลิงก์เก็บในเพลย์ลิสต์ด้านล่าง แล้วเปิดฟังเต็มเพลงผ่านหน้าเว็บ OmniHUD Companion บนมือถือ/คอม\\n" +
      "§7• สำหรับเล่นเสียงในเกมโดยตรง: สร้างแพ็กเพลง .mcpack จากหน้าเว็บแล้วกดปุ่ม Track 1-5 ด้านล่างได้เลย!"
    )
    .button("➕ ใส่ลิงก์ YouTube ใหม่เข้าเพลย์ลิสต์")
    .button("▶ เล่นเพลงในเกม Track 1 (omnihud.music.track1)")
    .button("▶ เล่นเพลงในเกม Track 2 (omnihud.music.track2)")
    .button("⏹ หยุดเพลงทั้งหมด");

  for (const item of list.slice(0, 5)) {
    form.button(\`🎵 \${item.name}\\n§7\${item.url}\`);
  }

  const res = await form.show(player);
  if (res.canceled) return;

  if (res.selection === 0) {
    const addForm = new ModalFormData()
      .title("➕ เพิ่มลิงก์เพลง YouTube")
      .textField("ชื่อเพลง", "เช่น NCS - On & On", "")
      .textField("ลิงก์ YouTube", "https://www.youtube.com/watch?v=...", "");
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
        player.sendMessage(\`§b[OmniHUD] §aบันทึกเพลง §f\${name} §aแล้ว! เปิดฟังเต็มเพลงได้ที่ §eOmniHUD Web Player §a(พร้อมขึ้นแถบ HUD)\`);
      }
    }
    return;
  }

  if (res.selection === 1 || res.selection === 2) {
    const trackNo = res.selection;
    try {
      player.runCommand("stopsound @s");
      player.playSound(\`omnihud.music.track\${trackNo}\`, { volume: 1.0, pitch: 1.0 });
      cfg.nowPlaying = \`In-Game Full Track #\${trackNo}\`;
      saveConfig(player, cfg);
      player.sendMessage(\`§b[OmniHUD] §aกำลังเล่นเสียงเต็มเพลง §fomnihud.music.track\${trackNo}\`);
    } catch {
      player.sendMessage("§cยังไม่ได้ใส่ไฟล์เพลง Custom Music .mcpack (สร้างได้ที่หน้าเว็บ OmniHUD!)");
    }
    return;
  }

  if (res.selection === 3) {
    try { player.runCommand("stopsound @s"); } catch {}
    cfg.nowPlaying = "";
    saveConfig(player, cfg);
    player.sendMessage("§b[OmniHUD] §eหยุดเพลงแล้ว");
    return;
  }

  const picked = list[res.selection - 4];
  if (picked) {
    cfg.nowPlaying = picked.name;
    saveConfig(player, cfg);
    player.sendMessage(\`§b[OmniHUD] §aตั้งเพลงบน HUD: §f\${picked.name} §7(\${picked.url})\`);
  }
}

async function openHudCustomizer(player) {
  const cfg = loadConfig(player);
  const form = new ModalFormData()
    .title("🎯 ปรับแต่ง HUD แบบ Free Fire")
    .dropdown("รูปแบบ Layout (Preset)", PRESETS.map((p) => p.label), cfg.presetIndex)
    .slider("ตำแหน่งความสูง Hotbar (Y-Offset)", -40, 20, 2, cfg.hotbarOffsetY)
    .slider("ขนาด HUD โดยรวม (%)", 60, 140, 5, cfg.hudScale)
    .dropdown("รูปแบบเป้าเล็ง (Crosshair)", CROSSHAIRS, cfg.crosshairIndex)
    .toggle("เปิดแถบข้อมูล Live Actionbar (พิกัด/ความเร็ว/ธีม)", cfg.showLiveBar)
    .toggle("แสดงพิกัด X Y Z", cfg.showCoords)
    .toggle("แสดงความเร็วการเคลื่อนที่ (BPS)", cfg.showSpeed);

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
  player.sendMessage(\`§b[OmniHUD] §aบันทึก Layout: §f\${PRESETS[cfg.presetIndex].label} §7(Crosshair: \${CROSSHAIRS[cfg.crosshairIndex]})\`);
}

async function openThemeSelector(player) {
  const cfg = loadConfig(player);
  const form = new ActionFormData()
    .title("🎨 เลือกธีม UI (OmniHUD Themes)")
    .body(
      "§fเลือกธีมที่ต้องการให้แสดงบน Live HUD:\\n" +
      "§7หมายเหตุ: สำหรับเปลี่ยนกรอบกล่อง/โต๊ะคราฟต์/Hotbar ใน Bedrock ให้ตั้งค่าที่ §eGlobal Resources -> OmniHUD -> ปุ่มฟันเฟือง ⚙ §7ด้วยนะครับ"
    );
  for (const t of THEMES) {
    form.button(t.label);
  }

  const res = await form.show(player);
  if (res.canceled) return;

  cfg.themeIndex = res.selection;
  saveConfig(player, cfg);
  player.sendMessage(\`§b[OmniHUD] §aเปลี่ยนธีม Live HUD เป็น §f\${THEMES[cfg.themeIndex].label} §aแล้ว!\`);
}

async function openTouchGuide(player) {
  const form = new ActionFormData()
    .title("📱 คู่มือปรับตำแหน่งปุ่มบนมือถือ")
    .body(
      "§b1. ลากปุ่มโจมตี / กระโดด / ย่อง / เดิน (D-Pad):\\n" +
      "§f   ไปที่ §eSettings -> Touch -> Customize Controls §fเพื่อลากปุ่มแต่ละปุ่มบนหน้าจอได้อิสระเหมือน Free Fire\\n\\n" +
      "§b2. เปลี่ยนธีมทั้งเกม (Inventory, Crafting Table, Chest):\\n" +
      "§f   ไปที่ §eSettings -> Global Resources -> OmniHUD Studio -> ปุ่ม ⚙ §fแล้วเลือก Subpack ธีม + ความสูง Hotbar ที่ต้องการ\\n\\n" +
      "§b3. เปิดเมนูนี้ได้ทุกเวลา:\\n" +
      "§f   กดใช้ไอเทม §b⚙ ตั้งค่า OmniHUD §fหรือย่อตัว (Sneak) แล้วกดใช้ §eCompass / Clock §fหรือรัน §a/scriptevent omnihud:menu"
    )
    .button("กลับหน้าหลัก");

  const res = await form.show(player);
  if (!res.canceled) await openMainMenu(player);
}

world.afterEvents.playerSpawn.subscribe((ev) => {
  const { player, initialSpawn } = ev;
  if (!initialSpawn) return;
  const cfg = loadConfig(player);
  pushHudState(player, cfg);

  if (!player.getDynamicProperty(RECEIVED_PROP)) {
    const inv = player.getComponent("minecraft:inventory")?.container;
    if (inv) {
      inv.addItem(new ItemStack("omnihud:tuner", 1));
      player.setDynamicProperty(RECEIVED_PROP, true);
      player.sendMessage("§b[OmniHUD] §fได้รับไอเทม §e⚙ ตั้งค่า OmniHUD §fแล้ว! กดใช้เพื่อเปิดเมนูปรับแต่ง HUD แบบ Free Fire");
    }
  }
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

system.runInterval(() => {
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
    const ch = CROSSHAIRS[cfg.crosshairIndex];
    if (ch && ch !== "Default") {
      parts.push(\`§e[\${ch}]\`);
    }
    if (cfg.nowPlaying) {
      parts.push(\`§d🎵 \${cfg.nowPlaying}\`);
    }
    player.onScreenDisplay.setActionBar(parts.join(" §8| "));
  }
}, 10);
`;
  writeUtf8NoBom(path.join(BP_DIR, "scripts", "main.js"), bpMainJs);

  // Package both All-In-One .mcaddon (RP+BP) AND Global .mcpack (RP only for multiplayer servers)
  const rpEntries = collectFilesFromDir(RP_DIR);
  writeZipFromFiles(rpEntries, path.join(DIST_BEDROCK, "OmniHUD-Bedrock-GlobalPack.mcpack"));

  const addonEntries = [
    ...collectFilesFromDir(RP_DIR, "OmniHUD_RP"),
    ...collectFilesFromDir(BP_DIR, "OmniHUD_BP")
  ];
  writeZipFromFiles(addonEntries, path.join(DIST_BEDROCK, "OmniHUD-Bedrock-AllInOne.mcaddon"));
  console.log("Generated Bedrock GlobalPack.mcpack & AllInOne.mcaddon (1.20-26.x + Music)");
}

// ============================================================================
// 5. Bundle All Theme Textures + Lang/Icon directly inside Java Mod JARs
// ============================================================================
function generateJavaPacksAndModAssets() {
  const targets = [JAVA_COMMON_RES, JAVA_263_RES, JAVA_120_RES];
  const iconCanvas = generateModIcon(256);

  for (const resDir of targets) {
    writePng(path.join(resDir, "omnihud.png"), iconCanvas);

    // Bundle all custom theme sprites inside each mod JAR under assets/omnihud/textures/themes/<slug>/
    for (const theme of Object.values(THEMES)) {
      if (theme.id === "VANILLA_CLASSIC") continue;
      const slug = theme.id.toLowerCase();
      const base = path.join(resDir, "assets", "omnihud", "textures", "themes", slug);

      // Hotbar & selector
      const hb = createCanvas(182, 22);
      for (let s = 0; s < 9; s++) {
        const slot = drawHotbarSlot(theme);
        for (let y = 0; y < 22; y++) {
          for (let x = 0; x < 20; x++) {
            const i = (y * 20 + x) * 4;
            setPixel(hb, 1 + s * 20 + x, y, [slot.data[i], slot.data[i + 1], slot.data[i + 2], slot.data[i + 3]]);
          }
        }
      }
      fillRect(hb, 0, 0, 1, 22, hexToRgba(theme.borderPrimary));
      fillRect(hb, 181, 0, 1, 22, hexToRgba(theme.borderPrimary));
      writePng(path.join(base, "hotbar.png"), hb);
      writePng(path.join(base, "hotbar_selection.png"), drawSelectedHotbarSlot(theme));
      writePng(path.join(base, "button_normal.png"), drawButtonTexture(theme, "normal", 200, 20));
      writePng(path.join(base, "button_hover.png"), drawButtonTexture(theme, "hover", 200, 20));
      writePng(path.join(base, "panel.png"), drawPanelNineSlice(theme, 64, 64, true));
      writePng(path.join(base, "slot.png"), drawSlotTexture(theme, false));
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
  console.log("Bundled all 5 custom theme texture sets + icon/lang assets into Java 1.21.1 and Java 26.3 resources");
}

generateBedrockPacks();
generateJavaPacksAndModAssets();
