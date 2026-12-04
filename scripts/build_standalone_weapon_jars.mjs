import fs from "node:fs";
import path from "node:path";
import { readZipEntriesFromFile, writeZipFromFiles } from "./generate_assets_and_bedrock.mjs";

const ROOT = "D:/Modminecraft-bedrock-Java";
const DIST_JAVA = path.join(ROOT, "dist", "java");
const PUB_DL = path.join(ROOT, "public", "downloads");

fs.mkdirSync(DIST_JAVA, { recursive: true });
fs.mkdirSync(PUB_DL, { recursive: true });

const TARGETS = [
  {
    src: path.join(ROOT, "java-mod-26.3", "build", "libs", "omnihud-fabric-26.3-6.1.0.jar"),
    outName: "Bat-Radar-Weapons-Java-26.x-Latest.jar",
    mcRange: ">=26.0",
    javaRange: ">=25",
    compat: "JAVA_25",
  },
  {
    src: path.join(ROOT, "java-mod", "fabric", "build", "libs", "omnihud-fabric-1.21.1-6.1.0.jar"),
    outName: "Bat-Radar-Weapons-Java-1.21.x.jar",
    mcRange: ">=1.21 <=1.21.11",
    javaRange: ">=21",
    compat: "JAVA_21",
  },
  {
    src: path.join(ROOT, "java-mod-1.20.1", "fabric", "build", "libs", "omnihud-fabric-1.20.1-6.1.0.jar"),
    outName: "Bat-Radar-Weapons-Java-1.20.x.jar",
    mcRange: ">=1.20 <=1.20.6",
    javaRange: ">=17",
    compat: "JAVA_17",
  },
];

const KEEP_EXACT_OR_PREFIX = [
  "com/omnihud/command/BatWeaponHelper",
  "com/omnihud/command/RadarWeaponHelper",
  "com/omnihud/mixin/BatAttackMixin",
  "com/omnihud/mixin/WeaponServerTickMixin",
  "com/omnihud/mixin/RadarItemUseMixin",
  "assets/omnihud/textures/item/bat_3d.png",
  "assets/omnihud/models/item/bat_3d.json",
  "assets/minecraft/textures/item/wooden_sword.png",
  "assets/minecraft/models/item/wooden_sword.json",
  "assets/minecraft/items/wooden_sword.json",
  "assets/omnihud/textures/item/radarplayyer_3d.png",
  "assets/omnihud/models/item/radarplayyer_3d.json",
  "assets/minecraft/textures/item/recovery_compass.png",
  "assets/minecraft/models/item/recovery_compass.json",
  "assets/minecraft/items/recovery_compass.json",
  "assets/minecraft/lang/en_us.json",
  "assets/minecraft/lang/th_th.json",
];

function buildStandaloneJar(target) {
  if (!fs.existsSync(target.src)) {
    throw new Error(`Missing compiled source JAR: ${target.src}`);
  }
  const srcEntries = readZipEntriesFromFile(target.src);
  const outEntries = [];

  let refmapName = null;
  const origMixinsBuf = srcEntries.get("omnihud.mixins.json");
  if (origMixinsBuf) {
    try {
      const parsed = JSON.parse(origMixinsBuf.toString("utf8"));
      if (parsed.refmap) refmapName = parsed.refmap;
    } catch {
      // ignore
    }
  }

  let copiedClasses = 0;
  let copiedAssets = 0;
  let iconBuf = null;
  let hasRefmap = false;

  for (const [name, data] of srcEntries.entries()) {
    const matchPrefix = KEEP_EXACT_OR_PREFIX.some((prefix) => name.startsWith(prefix));
    const isRefmap = refmapName && name === refmapName;

    if (matchPrefix || isRefmap) {
      outEntries.push({ name, data });
      if (name.endsWith(".class")) copiedClasses++;
      if (name.startsWith("assets/")) copiedAssets++;
      if (name === "assets/minecraft/textures/item/wooden_sword.png") {
        iconBuf = data;
      }
      if (isRefmap) hasRefmap = true;
    }
  }

  if (copiedClasses < 4) {
    throw new Error(`Expected >= 4 Bat/Radar classes in ${target.src}, got ${copiedClasses}`);
  }

  if (iconBuf) {
    outEntries.push({ name: "assets/batradarweapons/icon.png", data: iconBuf });
  }

  const mixinsCfg = {
    required: true,
    minVersion: "0.8",
    package: "com.omnihud.mixin",
    compatibilityLevel: target.compat,
    mixins: [
      "BatAttackMixin",
      "WeaponServerTickMixin",
      "RadarItemUseMixin",
    ],
    injectors: {
      defaultRequire: 1,
    },
  };
  if (refmapName && hasRefmap) {
    mixinsCfg.refmap = refmapName;
  }

  const fabricModJson = {
    schemaVersion: 1,
    id: "batradarweapons",
    version: "6.1.0",
    name: "bat & radarplayyer 3D Weapons",
    description:
      "3D bat weapon (1-hit Slowness IV, 5s Fire, Lightning Bolt & instant lethal hit) and radarplayyer (2s vortex-lift + lightning bomb).",
    authors: ["OmniHUD"],
    license: "MIT",
    icon: "assets/batradarweapons/icon.png",
    environment: "*",
    mixins: ["weapons.mixins.json"],
    depends: {
      fabricloader: ">=0.15.0",
      minecraft: target.mcRange,
      java: target.javaRange,
    },
  };

  outEntries.push({ name: "weapons.mixins.json", data: Buffer.from(JSON.stringify(mixinsCfg, null, 2), "utf8") });
  outEntries.push({ name: "fabric.mod.json", data: Buffer.from(JSON.stringify(fabricModJson, null, 2), "utf8") });
  outEntries.push({
    name: "META-INF/MANIFEST.MF",
    data: Buffer.from("Manifest-Version: 1.0\r\nImplementation-Title: bat & radarplayyer 3D Weapons\r\nImplementation-Version: 6.1.0\r\n\r\n", "utf8"),
  });

  const distPath = path.join(DIST_JAVA, target.outName);
  const pubPath = path.join(PUB_DL, target.outName);
  writeZipFromFiles(outEntries, distPath);
  fs.copyFileSync(distPath, pubPath);
  const size = fs.statSync(distPath).size;
  console.log(`Built ${target.outName}: ${size} bytes (${copiedClasses} classes, ${copiedAssets} assets, refmap=${mixinsCfg.refmap ?? "none"})`);
}

for (const t of TARGETS) {
  buildStandaloneJar(t);
}
console.log("Standalone Bat + radarplayyer Java JARs built successfully.");
