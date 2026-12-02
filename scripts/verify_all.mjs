import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = "D:/Modminecraft-bedrock-Java";
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readZipEntries(zipPath) {
  const buf = fs.readFileSync(zipPath);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error(`Invalid ZIP (missing EOCD): ${zipPath}`);
  const entryCount = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  const entries = new Map();
  let ptr = cdOffset;
  for (let i = 0; i < entryCount; i++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) throw new Error(`Corrupt CD in ${zipPath}`);
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localOffset = buf.readUInt32LE(ptr + 42);
    const name = buf.toString("utf8", ptr + 46, ptr + 46 + nameLen);

    if (name.includes("\\")) throw new Error(`ZIP entry contains backslash: ${name} in ${zipPath}`);
    if (buf.readUInt32LE(localOffset) !== 0x04034b50) throw new Error(`Invalid local header in ${zipPath}`);

    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const compData = buf.subarray(dataStart, dataStart + compSize);
    const data = method === 0 ? Buffer.from(compData) : zlib.inflateRawSync(compData);
    entries.set(name, data);
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function assertNoBom(buf, name) {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    throw new Error(`UTF-8 BOM found in ${name}`);
  }
}

function assertJsonValid(buf, name) {
  assertNoBom(buf, name);
  return JSON.parse(buf.toString("utf8"));
}

function assertPngValid(buf, name) {
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error(`Invalid PNG header in ${name}`);
  }
}

function verifyJavaJar(jarPath, loaderType, requireRefmap) {
  if (!fs.existsSync(jarPath)) throw new Error(`Missing JAR: ${jarPath}`);
  const stat = fs.statSync(jarPath);
  const entries = readZipEntries(jarPath);

  const required = [
    "com/omnihud/OmniHudMod.class",
    "com/omnihud/screen/OmniHudMainScreen.class",
    "com/omnihud/screen/FreeFireHudEditorScreen.class",
    "com/omnihud/screen/YouTubeMusicScreen.class",
    "com/omnihud/audio/YouTubeAudioPlayer.class",
    "com/omnihud/audio/Fmp4AacDemuxer.class",
    "net/sourceforge/jaad/aac/Decoder.class",
    "assets/omnihud/textures/themes/cyber_neon/hotbar.png",
    "assets/omnihud/textures/themes/sakura_pastel/hotbar.png",
    "omnihud.png",
    "omnihud.mixins.json"
  ];
  for (const r of required) {
    if (!entries.has(r)) throw new Error(`Missing ${r} in ${path.basename(jarPath)}`);
  }
  assertPngValid(entries.get("omnihud.png"), `${jarPath}:omnihud.png`);
  assertPngValid(entries.get("assets/omnihud/textures/themes/cyber_neon/hotbar.png"), `${jarPath}:cyber_neon/hotbar.png`);
  assertJsonValid(entries.get("omnihud.mixins.json"), `${jarPath}:omnihud.mixins.json`);

  if (loaderType === "fabric") {
    const fmj = assertJsonValid(entries.get("fabric.mod.json"), "fabric.mod.json");
    if (fmj.depends && fmj.depends["fabric-api"]) {
      throw new Error(`fabric.mod.json in ${path.basename(jarPath)} must NOT hard-depend on fabric-api!`);
    }
  } else if (loaderType === "neoforge") {
    const toml = entries.get("META-INF/neoforge.mods.toml")?.toString("utf8");
    if (!toml || toml.includes("${")) throw new Error(`Invalid neoforge.mods.toml in ${path.basename(jarPath)}`);
  } else if (loaderType === "forge") {
    const toml = entries.get("META-INF/mods.toml")?.toString("utf8");
    if (!toml || toml.includes("${")) throw new Error(`Invalid mods.toml in ${path.basename(jarPath)}`);
    const mf = entries.get("META-INF/MANIFEST.MF")?.toString("utf8") || "";
    if (!mf.includes("MixinConfigs")) throw new Error(`Missing MixinConfigs in ${path.basename(jarPath)}`);
  }

  if (requireRefmap) {
    if (!entries.has("omnihud.refmap.json")) throw new Error(`Missing omnihud.refmap.json in ${path.basename(jarPath)}`);
    const refmap = assertJsonValid(entries.get("omnihud.refmap.json"), "omnihud.refmap.json");
    if (!refmap.mappings || Object.keys(refmap.mappings).length === 0) {
      throw new Error(`Empty mappings in omnihud.refmap.json of ${path.basename(jarPath)}`);
    }
  }

  console.log(`[PASS] Java ${loaderType.toUpperCase()}: ${path.basename(jarPath)} (${(stat.size / 1024).toFixed(1)} KB, ${entries.size} entries)`);
  return stat.size;
}

function verifyBedrockPack(packPath, isAddon) {
  if (!fs.existsSync(packPath)) throw new Error(`Missing Bedrock pack: ${packPath}`);
  const stat = fs.statSync(packPath);
  const entries = readZipEntries(packPath);
  let jsonCount = 0;
  let pngCount = 0;

  for (const [name, data] of entries.entries()) {
    if (name.endsWith(".json") || name.endsWith(".js")) assertNoBom(data, `${packPath}:${name}`);
    if (name.endsWith(".json")) { JSON.parse(data.toString("utf8")); jsonCount++; }
    else if (name.endsWith(".png")) { assertPngValid(data, `${packPath}:${name}`); pngCount++; }
  }

  const rpPrefix = isAddon ? "OmniHUD_RP/" : "";
  const rpManifest = JSON.parse(entries.get(`${rpPrefix}manifest.json`).toString("utf8"));
  if (JSON.stringify(rpManifest.header.min_engine_version) !== "[1,20,0]") {
    throw new Error(`Expected RP min_engine_version [1,20,0] in ${path.basename(packPath)}`);
  }
  if (!entries.has(`${rpPrefix}sounds/sound_definitions.json`)) {
    throw new Error(`Missing sounds/sound_definitions.json in ${path.basename(packPath)}`);
  }

  if (isAddon) {
    const bpManifest = JSON.parse(entries.get("OmniHUD_BP/manifest.json").toString("utf8"));
    const hasRpDep = (bpManifest.dependencies || []).some((d) => d.uuid === rpManifest.header.uuid);
    if (!hasRpDep) throw new Error("BP manifest missing RP UUID dependency");
  }

  console.log(`[PASS] Bedrock ${isAddon ? ".mcaddon" : ".mcpack"}: ${path.basename(packPath)} (${(stat.size / 1024).toFixed(1)} KB, ${jsonCount} JSONs, ${pngCount} PNGs)`);
  return stat.size;
}

function verifyPublicMirror(filename, expectedSize) {
  const pubPath = path.join(ROOT, "public", "downloads", filename);
  if (!fs.existsSync(pubPath)) throw new Error(`Missing public download file: ${pubPath}`);
  const sz = fs.statSync(pubPath).size;
  if (sz !== expectedSize) throw new Error(`Size mismatch for ${filename}: dist=${expectedSize} vs public=${sz}`);
}

const checks = [
  ["java", "OmniHUD-Fabric-26.x-Latest.jar", "fabric", false],
  ["java", "OmniHUD-Fabric-Quilt-1.21.x.jar", "fabric", true],
  ["java", "OmniHUD-Forge-1.21.x.jar", "forge", false],
  ["java", "OmniHUD-NeoForge-1.21.x.jar", "neoforge", false],
  ["java", "OmniHUD-Fabric-Quilt-1.20.x.jar", "fabric", true],
  ["java", "OmniHUD-Forge-1.20.1.jar", "forge", true]
];

for (const [dir, name, loader, refmap] of checks) {
  const sz = verifyJavaJar(path.join(ROOT, "dist", dir, name), loader, refmap);
  verifyPublicMirror(name, sz);
}

verifyPublicMirror("OmniHUD-Bedrock-AllInOne.mcaddon", verifyBedrockPack(path.join(ROOT, "dist", "bedrock", "OmniHUD-Bedrock-AllInOne.mcaddon"), true));
verifyPublicMirror("OmniHUD-Bedrock-GlobalPack.mcpack", verifyBedrockPack(path.join(ROOT, "dist", "bedrock", "OmniHUD-Bedrock-GlobalPack.mcpack"), false));

console.log("ALL 8 ALL-IN-ONE PACKAGES & PUBLIC DOWNLOADS VERIFIED!");
