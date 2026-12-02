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
    src: path.join(ROOT, "java-mod-26.3", "build", "libs", "omnihud-fabric-26.3-1.0.0.jar"),
    outName: "Snowball-Weapon-Java-26.x-Latest.jar",
    mcRange: ">=26.0",
    javaRange: ">=25",
    compat: "JAVA_25",
  },
  {
    src: path.join(ROOT, "java-mod", "fabric", "build", "libs", "omnihud-fabric-1.21.1-1.0.0.jar"),
    outName: "Snowball-Weapon-Java-1.21.x.jar",
    mcRange: ">=1.21 <=1.21.11",
    javaRange: ">=21",
    compat: "JAVA_21",
  },
  {
    src: path.join(ROOT, "java-mod-1.20.1", "fabric", "build", "libs", "omnihud-fabric-1.20.1-1.0.0.jar"),
    outName: "Snowball-Weapon-Java-1.20.x.jar",
    mcRange: ">=1.20 <=1.20.6",
    javaRange: ">=17",
    compat: "JAVA_17",
  },
];

const KEEP_EXACT_OR_PREFIX = [
  "com/omnihud/command/SnowballWeaponHelper",
  "com/omnihud/mixin/SnowballAttackMixin",
  "com/omnihud/mixin/SnowballProjectileMixin",
  "com/omnihud/mixin/SnowballServerTickMixin",
  "assets/omnihud/textures/item/snowball_3d.png",
  "assets/omnihud/models/item/snowball_3d.json",
  "assets/minecraft/textures/item/snowball.png",
  "assets/minecraft/models/item/snowball.json",
  "assets/minecraft/items/snowball.json",
];

function buildStandaloneJar(target) {
  if (!fs.existsSync(target.src)) {
    throw new Error(`Missing compiled source JAR: ${target.src}`);
  }
  const srcEntries = readZipEntriesFromFile(target.src);
  const outEntries = [];
  const addedNames = new Set();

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
      addedNames.add(name);
      if (name.endsWith(".class")) copiedClasses++;
      if (name.startsWith("assets/")) copiedAssets++;
      if (name === "assets/minecraft/textures/item/snowball.png") {
        iconBuf = data;
      }
      if (isRefmap) hasRefmap = true;
    }
  }

  if (copiedClasses < 4) {
    throw new Error(`Expected >= 4 Snowball classes in ${target.src}, got ${copiedClasses}`);
  }

  if (iconBuf) {
    outEntries.push({ name: "assets/snowballweapon/icon.png", data: iconBuf });
  }

  const mixinsCfg = {
    required: true,
    minVersion: "0.8",
    package: "com.omnihud.mixin",
    compatibilityLevel: target.compat,
    mixins: [
      "SnowballAttackMixin",
      "SnowballProjectileMixin",
      "SnowballServerTickMixin",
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
    id: "snowballweapon",
    version: "5.0.0",
    name: "Snowball Weapon 3D",
    description:
      "Blender 3D voxel Snowball weapon that looks like a vanilla Snowball: 1 hit applies Slowness IV, 5s Fire, Lightning Bolt, and Death in 3.0s.",
    authors: ["OmniHUD Studio"],
    license: "MIT",
    icon: "assets/snowballweapon/icon.png",
    environment: "*",
    mixins: ["snowball.mixins.json"],
    depends: {
      fabricloader: ">=0.15.0",
      minecraft: target.mcRange,
      java: target.javaRange,
    },
  };

  outEntries.push({ name: "snowball.mixins.json", data: Buffer.from(JSON.stringify(mixinsCfg, null, 2), "utf8") });
  outEntries.push({ name: "fabric.mod.json", data: Buffer.from(JSON.stringify(fabricModJson, null, 2), "utf8") });
  outEntries.push({
    name: "META-INF/MANIFEST.MF",
    data: Buffer.from("Manifest-Version: 1.0\r\nImplementation-Title: Snowball Weapon 3D\r\nImplementation-Version: 5.0.0\r\n\r\n", "utf8"),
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
console.log("Standalone Snowball Java JARs built successfully.");
