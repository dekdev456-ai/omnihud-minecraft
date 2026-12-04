import fs from "node:fs";
import path from "node:path";
import {
  RP_HEADER_UUID,
  BP_HEADER_UUID,
  buildBpMainJs,
  readZipEntriesFromFile,
  writeZipFromFiles,
  collectFilesFromDir
} from "./generate_assets_and_bedrock.mjs";

const ROOT = "D:/Modminecraft-bedrock-Java";
const TOOLS_DIR = path.join(ROOT, ".tools");
const BASE_WORLD_CACHE = path.join(TOOLS_DIR, "base_world.mcworld");
const SAMPLE_WORLD_URL = "https://raw.githubusercontent.com/microsoft/minecraft-samples/main/parkour_sample_world/SampleParkourWorld.mcworld";
const RP_DIR = path.join(ROOT, "bedrock-addon", "resource_pack");
const BP_DIR = path.join(ROOT, "bedrock-addon", "behavior_pack");
const OUT_MCWORLD = path.join(ROOT, "dist", "bedrock", "OmniHUD-PvP-Creative-World.mcworld");

// Lossless Little-Endian Bedrock NBT Reader & Writer (preserves exact tag types)
function readBedrockLevelDat(buf) {
  const formatVersion = buf.readInt32LE(0);
  let off = 8;

  const readStr = () => {
    const n = buf.readUInt16LE(off);
    off += 2;
    const s = buf.toString("utf8", off, off + n);
    off += n;
    return s;
  };

  const readPayload = (type) => {
    switch (type) {
      case 1: return { type, val: buf.readInt8(off++) };
      case 2: { const v = buf.readInt16LE(off); off += 2; return { type, val: v }; }
      case 3: { const v = buf.readInt32LE(off); off += 4; return { type, val: v }; }
      case 4: { const v = buf.readBigInt64LE(off); off += 8; return { type, val: v }; }
      case 5: { const v = buf.readFloatLE(off); off += 4; return { type, val: v }; }
      case 6: { const v = buf.readDoubleLE(off); off += 8; return { type, val: v }; }
      case 7: { const n = buf.readInt32LE(off); off += 4; const b = Buffer.from(buf.subarray(off, off + n)); off += n; return { type, val: b }; }
      case 8: return { type, val: readStr() };
      case 9: {
        const elemType = buf.readUInt8(off++);
        const n = buf.readInt32LE(off);
        off += 4;
        const arr = [];
        for (let i = 0; i < n; i++) arr.push(readPayload(elemType).val);
        return { type, elemType, val: arr };
      }
      case 10: {
        const map = new Map();
        while (true) {
          const ct = buf.readUInt8(off++);
          if (ct === 0) break;
          const k = readStr();
          map.set(k, readPayload(ct));
        }
        return { type, val: map };
      }
      case 11: {
        const n = buf.readInt32LE(off);
        off += 4;
        const ints = [];
        for (let i = 0; i < n; i++) { ints.push(buf.readInt32LE(off)); off += 4; }
        return { type, val: ints };
      }
      case 12: {
        const n = buf.readInt32LE(off);
        off += 4;
        const longs = [];
        for (let i = 0; i < n; i++) { longs.push(buf.readBigInt64LE(off)); off += 8; }
        return { type, val: longs };
      }
      default:
        throw new Error(`Unsupported NBT tag type: ${type}`);
    }
  };

  const rootType = buf.readUInt8(off++);
  const rootName = readStr();
  const root = readPayload(rootType);
  return { formatVersion, rootName, root };
}

function writeBedrockLevelDat(parsed) {
  const chunks = [];
  const writeByte = (v) => { const b = Buffer.alloc(1); b.writeInt8(v, 0); chunks.push(b); };
  const writeUByte = (v) => { const b = Buffer.alloc(1); b.writeUInt8(v, 0); chunks.push(b); };
  const writeShort = (v) => { const b = Buffer.alloc(2); b.writeInt16LE(v, 0); chunks.push(b); };
  const writeUShort = (v) => { const b = Buffer.alloc(2); b.writeUInt16LE(v, 0); chunks.push(b); };
  const writeInt = (v) => { const b = Buffer.alloc(4); b.writeInt32LE(v, 0); chunks.push(b); };
  const writeLong = (v) => { const b = Buffer.alloc(8); b.writeBigInt64LE(BigInt(v), 0); chunks.push(b); };
  const writeFloat = (v) => { const b = Buffer.alloc(4); b.writeFloatLE(v, 0); chunks.push(b); };
  const writeDouble = (v) => { const b = Buffer.alloc(8); b.writeDoubleLE(v, 0); chunks.push(b); };
  const writeStr = (s) => {
    const sb = Buffer.from(s, "utf8");
    writeUShort(sb.length);
    chunks.push(sb);
  };

  const writePayload = (tag) => {
    switch (tag.type) {
      case 1: writeByte(tag.val); break;
      case 2: writeShort(tag.val); break;
      case 3: writeInt(tag.val); break;
      case 4: writeLong(tag.val); break;
      case 5: writeFloat(tag.val); break;
      case 6: writeDouble(tag.val); break;
      case 7: writeInt(tag.val.length); chunks.push(tag.val); break;
      case 8: writeStr(tag.val); break;
      case 9:
        writeUByte(tag.elemType);
        writeInt(tag.val.length);
        for (const v of tag.val) writePayload({ type: tag.elemType, val: v });
        break;
      case 10:
        for (const [k, child] of tag.val.entries()) {
          writeUByte(child.type);
          writeStr(k);
          writePayload(child);
        }
        writeUByte(0);
        break;
      case 11:
        writeInt(tag.val.length);
        for (const iv of tag.val) writeInt(iv);
        break;
      case 12:
        writeInt(tag.val.length);
        for (const lv of tag.val) writeLong(lv);
        break;
      default:
        throw new Error(`Unsupported NBT tag type: ${tag.type}`);
    }
  };

  writeUByte(parsed.root.type);
  writeStr(parsed.rootName);
  writePayload(parsed.root);
  const body = Buffer.concat(chunks);
  const header = Buffer.alloc(8);
  header.writeInt32LE(parsed.formatVersion, 0);
  header.writeInt32LE(body.length, 4);
  return Buffer.concat([header, body]);
}

async function ensureBaseWorld() {
  if (fs.existsSync(BASE_WORLD_CACHE) && fs.statSync(BASE_WORLD_CACHE).size > 20000) {
    return;
  }
  fs.mkdirSync(TOOLS_DIR, { recursive: true });
  const resp = await fetch(SAMPLE_WORLD_URL);
  if (!resp.ok) throw new Error(`Failed to fetch base world template: HTTP ${resp.status}`);
  const arrBuf = await resp.arrayBuffer();
  fs.writeFileSync(BASE_WORLD_CACHE, Buffer.from(arrBuf));
  console.log(`Cached base world (${arrBuf.byteLength} bytes) at ${BASE_WORLD_CACHE}`);
}

export async function buildMcworld() {
  await ensureBaseWorld();
  const baseEntries = readZipEntriesFromFile(BASE_WORLD_CACHE);
  const levelDatRaw = baseEntries.get("level.dat");
  if (!levelDatRaw) throw new Error("Base .mcworld missing level.dat");

  const parsed = readBedrockLevelDat(levelDatRaw);
  const rootMap = parsed.root.val;

  const worldTitle = "OmniHUD v6.1 Creative PvP";
  rootMap.set("LevelName", { type: 8, val: worldTitle });
  rootMap.set("GameType", { type: 3, val: 1 }); // Creative
  rootMap.set("ForceGameType", { type: 1, val: 1 });
  rootMap.set("cheatsEnabled", { type: 1, val: 1 });
  rootMap.set("commandsEnabled", { type: 1, val: 1 });
  rootMap.set("hasBeenLoadedInCreative", { type: 1, val: 1 });
  rootMap.set("keepinventory", { type: 1, val: 1 });
  rootMap.set("dodaylightcycle", { type: 1, val: 0 });
  rootMap.set("daylightCycle", { type: 3, val: 1 }); // Always Day
  rootMap.set("pvp", { type: 1, val: 1 });
  rootMap.set("Time", { type: 4, val: 6000n });
  rootMap.set("SpawnX", { type: 3, val: 256 });
  rootMap.set("SpawnY", { type: 3, val: 4 });
  rootMap.set("SpawnZ", { type: 3, val: 256 });
  rootMap.set("MultiplayerGame", { type: 1, val: 1 });
  rootMap.set("MultiplayerGameIntent", { type: 1, val: 1 });
  rootMap.set("LANBroadcast", { type: 1, val: 1 });
  rootMap.set("LANBroadcastIntent", { type: 1, val: 1 });
  rootMap.set("XBLBroadcastIntent", { type: 3, val: 3 });
  rootMap.set("PlatformBroadcastIntent", { type: 3, val: 3 });
  rootMap.set("texturePacksRequired", { type: 1, val: 0 });
  rootMap.set("playerPermissionsLevel", { type: 3, val: 2 });

  const newLevelDat = writeBedrockLevelDat(parsed);
  const outEntries = [];

  for (const [name, data] of baseEntries.entries()) {
    if (name === "level.dat" || name === "level.dat_old" || name === "levelname.txt") continue;
    outEntries.push({ name, data });
  }
  outEntries.push({ name: "level.dat", data: newLevelDat });
  outEntries.push({ name: "level.dat_old", data: newLevelDat });
  outEntries.push({ name: "levelname.txt", data: Buffer.from(worldTitle, "utf8") });

  const rpActivation = [{ pack_id: RP_HEADER_UUID, subpack: "cyber_neon_mobile", version: [6, 1, 0] }];
  const bpActivation = [{ pack_id: BP_HEADER_UUID, version: [6, 1, 0] }];
  outEntries.push({ name: "world_resource_packs.json", data: Buffer.from(JSON.stringify(rpActivation, null, 2), "utf8") });
  outEntries.push({ name: "world_behavior_packs.json", data: Buffer.from(JSON.stringify(bpActivation, null, 2), "utf8") });

  for (const e of collectFilesFromDir(RP_DIR, "resource_packs/OmniHUD_RP")) {
    outEntries.push(e);
  }
  for (const e of collectFilesFromDir(BP_DIR, "behavior_packs/OmniHUD_BP")) {
    if (e.name === "behavior_packs/OmniHUD_BP/scripts/main.js") {
      outEntries.push({ name: e.name, data: Buffer.from(buildBpMainJs(true), "utf8") });
    } else {
      outEntries.push(e);
    }
  }

  writeZipFromFiles(outEntries, OUT_MCWORLD);
  console.log(`Generated ready-to-play mobile/PC creative world: ${OUT_MCWORLD}`);
}

await buildMcworld();
