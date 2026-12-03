import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = "D:/Modminecraft-bedrock-Java";
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const V5_RP_UUID = "a54b8e90-ab29-4a70-c880-202605500001";
const SB_RP_UUID = "b39d8f60-df07-4e50-b860-202605500011";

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

function assertPngDims(buf, name, expectedW = null, expectedH = null) {
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error(`Invalid PNG header in ${name}`);
  }
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  if (expectedW !== null && w !== expectedW) throw new Error(`${name} width=${w}, expected ${expectedW}`);
  if (expectedH !== null && h !== expectedH) throw new Error(`${name} height=${h}, expected ${expectedH}`);
}

function verifyJavaJar(jarPath, loaderType, requireRefmap) {
  if (!fs.existsSync(jarPath)) throw new Error(`Missing JAR: ${jarPath}`);
  const stat = fs.statSync(jarPath);
  const entries = readZipEntries(jarPath);

  const required = [
    "com/omnihud/OmniHudMod.class",
    "com/omnihud/screen/OmniHudMainScreen.class",
    "com/omnihud/screen/HudLayoutEditorScreen.class",
    "com/omnihud/screen/YouTubeMusicScreen.class",
    "com/omnihud/command/PvpKitHelper.class",
    "com/omnihud/command/CommandExecutor.class",
    "com/omnihud/command/BatWeaponHelper.class",
    "com/omnihud/command/RadarWeaponHelper.class",
    "com/omnihud/command/StarterHouseHelper.class",
    "com/omnihud/hud/MotionHudHelper.class",
    "com/omnihud/mixin/PlayerListMixin.class",
    "com/omnihud/mixin/PlayerJoinTickMixin.class",
    "com/omnihud/mixin/BatAttackMixin.class",
    "com/omnihud/mixin/WeaponServerTickMixin.class",
    "com/omnihud/mixin/RadarItemUseMixin.class",
    "com/omnihud/mixin/CreativeInventoryNoDropMixin.class",
    "com/omnihud/theme/ThemeTextureRemapper.class",
    "com/omnihud/mixin/GuiGraphicsThemeMixin.class",
    "com/omnihud/audio/YouTubeAudioPlayer.class",
    "com/omnihud/audio/Fmp4AacDemuxer.class",
    "net/sourceforge/jaad/aac/Decoder.class",
    "assets/omnihud/textures/item/bat_3d.png",
    "assets/minecraft/textures/item/wooden_sword.png",
    "assets/omnihud/textures/item/radarplayyer_3d.png",
    "assets/minecraft/textures/item/recovery_compass.png",
    "assets/omnihud/textures/themes/cyber_neon/hotbar.png",
    "assets/omnihud/textures/themes/cyber_neon/container/crafting_table.png",
    "assets/omnihud/textures/themes/cyber_neon/container/inventory.png",
    "assets/omnihud/textures/themes/cyber_neon/container/generic_54.png",
    "assets/omnihud/textures/themes/cyber_neon/container/furnace.png",
    "assets/omnihud/textures/themes/sakura_pastel/container/crafting_table.png",
    "assets/omnihud/textures/themes/crimson_fire/hotbar.png",
    "omnihud.png",
    "omnihud.mixins.json"
  ];
  for (const r of required) {
    if (!entries.has(r)) throw new Error(`Missing ${r} in ${path.basename(jarPath)}`);
  }
  for (const forbidden of [
    "com/omnihud/mixin/AbstractButtonMixin.class",
    "com/omnihud/mixin/ScreenBackgroundMixin.class",
    "com/omnihud/command/SnowballWeaponHelper.class",
    "com/omnihud/mixin/SnowballAttackMixin.class",
    "com/omnihud/mixin/SnowballProjectileMixin.class",
    "assets/omnihud/textures/item/snowball_3d.png"
  ]) {
    if (entries.has(forbidden)) throw new Error(`Removed class/asset still present: ${forbidden} in ${path.basename(jarPath)}`);
  }

  assertPngDims(entries.get("omnihud.png"), `${jarPath}:omnihud.png`, 256, 256);
  assertPngDims(entries.get("assets/omnihud/textures/item/bat_3d.png"), `${jarPath}:bat_3d.png`, 16, 16);
  assertPngDims(entries.get("assets/minecraft/textures/item/wooden_sword.png"), `${jarPath}:wooden_sword.png`, 16, 16);
  assertPngDims(entries.get("assets/omnihud/textures/themes/cyber_neon/hotbar.png"), `${jarPath}:cyber_neon/hotbar.png`, 182, 22);
  assertPngDims(entries.get("assets/omnihud/textures/themes/cyber_neon/container/crafting_table.png"), `${jarPath}:crafting_table.png`, 256, 256);

  const mixins = assertJsonValid(entries.get("omnihud.mixins.json"), `${jarPath}:omnihud.mixins.json`);
  if (!mixins.client.includes("GuiGraphicsThemeMixin")) {
    throw new Error(`GuiGraphicsThemeMixin missing from omnihud.mixins.json in ${path.basename(jarPath)}`);
  }
  for (const rm of ["AbstractButtonMixin", "ScreenBackgroundMixin"]) {
    if (mixins.client.includes(rm)) throw new Error(`Removed mixin ${rm} still listed in ${path.basename(jarPath)}`);
  }
  for (const reqM of ["PlayerListMixin", "BatAttackMixin", "WeaponServerTickMixin", "RadarItemUseMixin"]) {
    if (!mixins.mixins || !mixins.mixins.includes(reqM)) {
      throw new Error(`${reqM} missing from omnihud.mixins.json in ${path.basename(jarPath)}`);
    }
  }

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
    for (const k of ["com/omnihud/mixin/GuiGraphicsThemeMixin", "com/omnihud/mixin/PlayerListMixin", "com/omnihud/mixin/BatAttackMixin", "com/omnihud/mixin/WeaponServerTickMixin"]) {
      if (!refmap.mappings[k]) {
        throw new Error(`Missing ${k} refmap in ${path.basename(jarPath)}`);
      }
    }
  }

  console.log(`[PASS] Java AllInOne ${loaderType.toUpperCase()}: ${path.basename(jarPath)} (${(stat.size / 1024).toFixed(1)} KB, ${entries.size} entries)`);
  return stat.size;
}

function verifyStandaloneJavaJar(jarPath, requireRefmap) {
  if (!fs.existsSync(jarPath)) throw new Error(`Missing Standalone JAR: ${jarPath}`);
  const stat = fs.statSync(jarPath);
  const entries = readZipEntries(jarPath);

  const required = [
    "com/omnihud/command/BatWeaponHelper.class",
    "com/omnihud/command/RadarWeaponHelper.class",
    "com/omnihud/mixin/BatAttackMixin.class",
    "com/omnihud/mixin/WeaponServerTickMixin.class",
    "com/omnihud/mixin/RadarItemUseMixin.class",
    "assets/omnihud/textures/item/bat_3d.png",
    "assets/minecraft/textures/item/wooden_sword.png",
    "assets/omnihud/textures/item/radarplayyer_3d.png",
    "assets/minecraft/textures/item/recovery_compass.png",
    "weapons.mixins.json",
    "fabric.mod.json"
  ];
  for (const r of required) {
    if (!entries.has(r)) throw new Error(`Missing ${r} in ${path.basename(jarPath)}`);
  }
  const fmj = assertJsonValid(entries.get("fabric.mod.json"), `${jarPath}:fabric.mod.json`);
  if (fmj.id !== "batradarweapons") throw new Error(`Unexpected standalone mod id: ${fmj.id}`);

  const mixins = assertJsonValid(entries.get("weapons.mixins.json"), `${jarPath}:weapons.mixins.json`);
  for (const m of ["BatAttackMixin", "WeaponServerTickMixin", "RadarItemUseMixin"]) {
    if (!mixins.mixins?.includes(m)) throw new Error(`Missing ${m} in ${path.basename(jarPath)} weapons.mixins.json`);
  }
  if (requireRefmap) {
    if (!mixins.refmap || !entries.has(mixins.refmap)) {
      throw new Error(`Missing standalone refmap ${mixins.refmap} in ${path.basename(jarPath)}`);
    }
  }

  console.log(`[PASS] Java Standalone Bat+Radar: ${path.basename(jarPath)} (${(stat.size / 1024).toFixed(1)} KB, ${entries.size} entries)`);
  return stat.size;
}

function verifyBedrockPack(packPath, mode) {
  if (!fs.existsSync(packPath)) throw new Error(`Missing Bedrock file: ${packPath}`);
  const stat = fs.statSync(packPath);
  const entries = readZipEntries(packPath);
  let jsonCount = 0;
  let pngCount = 0;

  for (const [name, data] of entries.entries()) {
    if (name.endsWith(".json") || name.endsWith(".js")) assertNoBom(data, `${packPath}:${name}`);
    if (name.endsWith(".json")) { JSON.parse(data.toString("utf8")); jsonCount++; }
    else if (name.endsWith(".png")) { assertPngDims(data, `${packPath}:${name}`); pngCount++; }
  }

  const rpPrefix = mode === "mcaddon" ? "OmniHUD_RP/" : (mode === "mcworld" ? "resource_packs/OmniHUD_RP/" : "");
  const bpPrefix = mode === "mcaddon" ? "OmniHUD_BP/" : (mode === "mcworld" ? "behavior_packs/OmniHUD_BP/" : null);

  const rpManifest = JSON.parse(entries.get(`${rpPrefix}manifest.json`).toString("utf8"));
  if (rpManifest.header.uuid !== V5_RP_UUID) {
    throw new Error(`Expected v5.0 RP UUID in ${path.basename(packPath)}, got ${rpManifest.header.uuid}`);
  }
  if (JSON.stringify(rpManifest.header.min_engine_version) !== "[1,20,0]") {
    throw new Error(`Expected RP min_engine_version [1,20,0] in ${path.basename(packPath)}`);
  }
  const firstSub = rpManifest.subpacks[0];
  if (firstSub.folder_name !== "cyber_neon_mobile" || firstSub.memory_tier !== 0) {
    throw new Error(`Expected first subpack (subpacks[0]) to be cyber_neon_mobile with memory_tier=0 in ${path.basename(packPath)}, got ${firstSub?.folder_name}`);
  }

  for (const reqAsset of [
    "textures/ui/dialog_background_opaque.png",
    "textures/ui/cell_image.png",
    "textures/ui/bg32.png",
    "textures/ui/hotbar_0.png",
    "textures/ui/hotbar_start_cap.png",
    "textures/ui/selected_hotbar_slot.png",
    "textures/ui/themes/cyber_neon/dialog_bg.png",
    "textures/ui/themes/sakura_pastel/dialog_bg.png",
    "ui/hud_screen.json",
    "ui/server_form.json",
    "textures/entity/bat_3d.png",
    "textures/items/bat.png",
    "models/entity/bat_hand.geo.json",
    "attachables/bat.entity.json",
    "animations/bat_hand.animation.json",
    "textures/entity/radar_3d.png",
    "textures/items/radarplayyer.png",
    "models/entity/radar_hand.geo.json",
    "attachables/radarplayyer.entity.json",
    "animations/radar_hand.animation.json",
    "sounds/sound_definitions.json"
  ]) {
    if (!entries.has(`${rpPrefix}${reqAsset}`)) {
      throw new Error(`Missing ${reqAsset} in ${path.basename(packPath)}`);
    }
  }
  for (const forbidden of ["textures/ui/StoreTopBar.png", "textures/ui/hud_tip_text_background.png", "ui/pause_screen.json", "ui/scoreboards.json"]) {
    if (entries.has(`${rpPrefix}${forbidden}`)) {
      throw new Error(`Must NOT override ${forbidden} (keeps vanilla menus/clean HUD) in ${path.basename(packPath)}`);
    }
  }

  if (bpPrefix) {
    const bpManifest = JSON.parse(entries.get(`${bpPrefix}manifest.json`).toString("utf8"));
    const hasRpDep = (bpManifest.dependencies || []).some((d) => d.uuid === rpManifest.header.uuid);
    if (!hasRpDep) throw new Error("BP manifest missing RP UUID dependency");
    const mainJs = entries.get(`${bpPrefix}scripts/main.js`)?.toString("utf8") || "";
    if (!mainJs.includes("giveCrystalPvpKit") || !mainJs.includes("openMusicUrlModal") || !mainJs.includes("applyBatLethalCombo") || !mainJs.includes("ItemLockMode.none") || !mainJs.includes("entityItemDrop") || !mainJs.includes("triggerRadarPlayyer") || !mainJs.includes("buildStockedHouse") || !mainJs.includes("openLanguageAndFontMenu") || !mainJs.includes("openLiveThemeMenu") || !mainJs.includes("registerCustomComponent") || !mainJs.includes("showFormSafe")) {
      throw new Error(`BP main.js missing v5.4 functions in ${path.basename(packPath)}`);
    }
    if (!entries.has(`${bpPrefix}items/bat.json`) || !entries.has(`${bpPrefix}items/radarplayyer.json`)) {
      throw new Error(`Missing bat/radarplayyer item definitions in ${path.basename(packPath)}`);
    }
    if (mainJs.includes("Global Resources")) {
      throw new Error(`BP main.js should no longer tell users to open Global Resources in ${path.basename(packPath)}`);
    }
  }

  if (mode === "mcworld") {
    for (const reqWorldFile of ["level.dat", "levelname.txt", "db/CURRENT", "world_resource_packs.json", "world_behavior_packs.json"]) {
      if (!entries.has(reqWorldFile)) throw new Error(`Missing ${reqWorldFile} in ${path.basename(packPath)}`);
    }
    const wrp = JSON.parse(entries.get("world_resource_packs.json").toString("utf8"));
    if (!wrp[0] || wrp[0].subpack !== "cyber_neon_mobile") {
      throw new Error(`world_resource_packs.json must specify subpack=cyber_neon_mobile in ${path.basename(packPath)}`);
    }
    const levelDat = entries.get("level.dat");
    if (levelDat.length < 100 || levelDat.readInt32LE(4) !== levelDat.length - 8) {
      throw new Error(`Invalid level.dat header length in ${path.basename(packPath)}`);
    }
  }

  console.log(`[PASS] Bedrock .${mode}: ${path.basename(packPath)} (${(stat.size / 1024).toFixed(1)} KB, ${jsonCount} JSONs, ${pngCount} PNGs)`);
  return stat.size;
}

function verifyBedrockStandalone(packPath) {
  if (!fs.existsSync(packPath)) throw new Error(`Missing Bedrock Standalone: ${packPath}`);
  const stat = fs.statSync(packPath);
  const entries = readZipEntries(packPath);
  const rpManifest = JSON.parse(entries.get("BatRadar_RP/manifest.json").toString("utf8"));
  if (rpManifest.header.uuid !== SB_RP_UUID) {
    throw new Error(`Expected Standalone BatRadar RP UUID, got ${rpManifest.header.uuid}`);
  }
  for (const req of [
    "BatRadar_RP/textures/entity/bat_3d.png",
    "BatRadar_RP/textures/items/bat.png",
    "BatRadar_RP/models/entity/bat_hand.geo.json",
    "BatRadar_RP/attachables/bat.entity.json",
    "BatRadar_RP/animations/bat_hand.animation.json",
    "BatRadar_RP/textures/entity/radar_3d.png",
    "BatRadar_RP/textures/items/radarplayyer.png",
    "BatRadar_RP/models/entity/radar_hand.geo.json",
    "BatRadar_RP/attachables/radarplayyer.entity.json",
    "BatRadar_RP/animations/radar_hand.animation.json",
    "BatRadar_BP/items/bat.json",
    "BatRadar_BP/items/radarplayyer.json",
    "BatRadar_BP/scripts/main.js"
  ]) {
    if (!entries.has(req)) throw new Error(`Missing ${req} in Bat-Radar-Weapons-Bedrock.mcaddon`);
  }
  const mainJs = entries.get("BatRadar_BP/scripts/main.js").toString("utf8");
  if (!mainJs.includes("triggerBatCombo") || !mainJs.includes("triggerRadarPlayyer")) {
    throw new Error("BatRadar_BP main.js missing triggerBatCombo/triggerRadarPlayyer");
  }
  console.log(`[PASS] Bedrock Standalone bat+radarplayyer: ${path.basename(packPath)} (${(stat.size / 1024).toFixed(1)} KB)`);
  return stat.size;
}

function verifyPublicMirror(filename, expectedSize) {
  const pubPath = path.join(ROOT, "public", "downloads", filename);
  if (!fs.existsSync(pubPath)) throw new Error(`Missing public download file: ${pubPath}`);
  const sz = fs.statSync(pubPath).size;
  if (sz !== expectedSize) throw new Error(`Size mismatch for ${filename}: dist=${expectedSize} vs public=${sz}`);
}

// 1. Verify Blender 3D & Offline PWA web files
for (const reqFile of [
  "assets-3d/bat/bat.blend",
  "assets-3d/bat/bat.glb",
  "assets-3d/bat/bat_3d_tex.png",
  "assets-3d/bat/bat_icon_16.png",
  "assets-3d/radar/radarplayyer.blend",
  "assets-3d/radar/radarplayyer.glb",
  "assets-3d/radar/radar_3d_tex.png",
  "assets-3d/radar/radar_icon_16.png",
  "public/sw.js",
  "public/manifest.webmanifest",
  "public/assets/bat-icon.png"
]) {
  const full = path.join(ROOT, reqFile);
  if (!fs.existsSync(full) || fs.statSync(full).size < 100) {
    throw new Error(`Missing or empty required artifact: ${reqFile}`);
  }
}

// 2. Verify 6 Java All-In-One JARs
const javaAllInOne = [
  ["OmniHUD-Fabric-26.x-Latest.jar", "fabric", false],
  ["OmniHUD-Fabric-Quilt-1.21.x.jar", "fabric", true],
  ["OmniHUD-Forge-1.21.x.jar", "forge", false],
  ["OmniHUD-NeoForge-1.21.x.jar", "neoforge", false],
  ["OmniHUD-Fabric-Quilt-1.20.x.jar", "fabric", true],
  ["OmniHUD-Forge-1.20.1.jar", "forge", true]
];
for (const [name, loader, refmap] of javaAllInOne) {
  verifyPublicMirror(name, verifyJavaJar(path.join(ROOT, "dist", "java", name), loader, refmap));
}

// 3. Verify 3 Java Standalone bat + radarplayyer JARs
for (const [name, refmap] of [
  ["Bat-Radar-Weapons-Java-26.x-Latest.jar", false],
  ["Bat-Radar-Weapons-Java-1.21.x.jar", true],
  ["Bat-Radar-Weapons-Java-1.20.x.jar", true]
]) {
  verifyPublicMirror(name, verifyStandaloneJavaJar(path.join(ROOT, "dist", "java", name), refmap));
}

// 4. Verify 4 Bedrock deliverables
verifyPublicMirror("OmniHUD-PvP-Creative-World.mcworld", verifyBedrockPack(path.join(ROOT, "dist", "bedrock", "OmniHUD-PvP-Creative-World.mcworld"), "mcworld"));
verifyPublicMirror("OmniHUD-Bedrock-AllInOne.mcaddon", verifyBedrockPack(path.join(ROOT, "dist", "bedrock", "OmniHUD-Bedrock-AllInOne.mcaddon"), "mcaddon"));
verifyPublicMirror("OmniHUD-Bedrock-GlobalPack.mcpack", verifyBedrockPack(path.join(ROOT, "dist", "bedrock", "OmniHUD-Bedrock-GlobalPack.mcpack"), "mcpack"));
verifyPublicMirror("Bat-Radar-Weapons-Bedrock.mcaddon", verifyBedrockStandalone(path.join(ROOT, "dist", "bedrock", "Bat-Radar-Weapons-Bedrock.mcaddon")));

// 5. Clean Branding & Emoji audit
const cleanFiles = [
  "public/index.html",
  "public/app.js",
  "public/sw.js",
  "README.md",
  "bedrock-addon/resource_pack/manifest.json",
  "bedrock-addon/resource_pack/ui/hud_screen.json",
  "bedrock-addon/behavior_pack/scripts/main.js"
];
const badBrandRegex = /free\s*fire|red\s*dot|จุดแดง/i;
const astralEmoji = /[\u{1F300}-\u{1FAFF}]/u;

for (const rel of cleanFiles) {
  const txt = fs.readFileSync(path.join(ROOT, rel), "utf8");
  if (badBrandRegex.test(txt)) {
    throw new Error(`Unwanted branding found in ${rel}`);
  }
}
if (astralEmoji.test(fs.readFileSync(path.join(ROOT, "bedrock-addon/behavior_pack/scripts/main.js"), "utf8"))) {
  throw new Error("Astral emoji found in Bedrock main.js (renders as unreadable box)");
}

for (const sub of [
  "java-mod/common/src/main/java",
  "java-mod-1.20.1/common/src/main/java",
  "java-mod-26.3/src/main/java"
]) {
  const walkJava = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walkJava(full);
      else if (e.name.endsWith(".java")) {
        const content = fs.readFileSync(full, "utf8");
        if (badBrandRegex.test(content)) {
          throw new Error(`Unwanted branding found in ${full}`);
        }
        if (astralEmoji.test(content)) {
          throw new Error(`Astral emoji found in ${full}`);
        }
      }
    }
  };
  walkJava(path.join(ROOT, sub));
}

console.log("ALL 13 DELIVERABLES (4 Bedrock + 6 Java AllInOne + 3 Java Standalone Snowball), BLENDER 3D ASSETS, OFFLINE PWA & V5.0 HORIZON FEATURES VERIFIED!");
