import { world, system, ItemStack } from "@minecraft/server";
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
    player.onScreenDisplay.setTitle(`OMNIHUD:${theme.label} §7| ${preset.label}`, {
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
      `§fธีมปัจจุบัน: ${theme.label}\n` +
      `§fรูปแบบ HUD: §e${preset.label}\n` +
      `§fHotbar Y: §a${cfg.hotbarOffsetY}px §7| §fScale: §a${cfg.hudScale}%\n` +
      `§7เลือกเมนูที่ต้องการปรับแต่งด้านล่าง:`
    )
    .button("🎯 ปรับแต่ง HUD แบบ Free Fire\n§7(ตำแหน่ง Hotbar, ขนาด, Crosshair, Preset)")
    .button("🎨 เลือกธีม UI ทั้งเกม (6 ธีม)\n§7(เปลี่ยนสีสัน Live HUD & วิธีตั้ง Subpack)")
    .button("🎵 เปิดเพลง YouTube & เพลงเต็มในเกม\n§7(บันทึกเพลย์ลิสต์ + เล่น Track เต็มเพลง)")
    .button("📱 คู่มือลากปุ่มสัมผัสบนมือถือ\n§7(Touch Drag Controls + แถบสถานะ)");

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
  const nowStr = cfg.nowPlaying ? `§a${cfg.nowPlaying}` : "§7ยังไม่ได้เลือกเพลง";

  const form = new ActionFormData()
    .title("🎵 OmniHUD YouTube & Full-Song Music")
    .body(
      `§fเพลงปัจจุบัน: ${nowStr}\n` +
      "§7• สำหรับลิงก์ YouTube: วางลิงก์เก็บในเพลย์ลิสต์ด้านล่าง แล้วเปิดฟังเต็มเพลงผ่านหน้าเว็บ OmniHUD Companion บนมือถือ/คอม\n" +
      "§7• สำหรับเล่นเสียงในเกมโดยตรง: สร้างแพ็กเพลง .mcpack จากหน้าเว็บแล้วกดปุ่ม Track 1-5 ด้านล่างได้เลย!"
    )
    .button("➕ ใส่ลิงก์ YouTube ใหม่เข้าเพลย์ลิสต์")
    .button("▶ เล่นเพลงในเกม Track 1 (omnihud.music.track1)")
    .button("▶ เล่นเพลงในเกม Track 2 (omnihud.music.track2)")
    .button("⏹ หยุดเพลงทั้งหมด");

  for (const item of list.slice(0, 5)) {
    form.button(`🎵 ${item.name}\n§7${item.url}`);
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
        player.sendMessage(`§b[OmniHUD] §aบันทึกเพลง §f${name} §aแล้ว! เปิดฟังเต็มเพลงได้ที่ §eOmniHUD Web Player §a(พร้อมขึ้นแถบ HUD)`);
      }
    }
    return;
  }

  if (res.selection === 1 || res.selection === 2) {
    const trackNo = res.selection;
    try {
      player.runCommand("stopsound @s");
      player.playSound(`omnihud.music.track${trackNo}`, { volume: 1.0, pitch: 1.0 });
      cfg.nowPlaying = `In-Game Full Track #${trackNo}`;
      saveConfig(player, cfg);
      player.sendMessage(`§b[OmniHUD] §aกำลังเล่นเสียงเต็มเพลง §fomnihud.music.track${trackNo}`);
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
    player.sendMessage(`§b[OmniHUD] §aตั้งเพลงบน HUD: §f${picked.name} §7(${picked.url})`);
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
  player.sendMessage(`§b[OmniHUD] §aบันทึก Layout: §f${PRESETS[cfg.presetIndex].label} §7(Crosshair: ${CROSSHAIRS[cfg.crosshairIndex]})`);
}

async function openThemeSelector(player) {
  const cfg = loadConfig(player);
  const form = new ActionFormData()
    .title("🎨 เลือกธีม UI (OmniHUD Themes)")
    .body(
      "§fเลือกธีมที่ต้องการให้แสดงบน Live HUD:\n" +
      "§7หมายเหตุ: สำหรับเปลี่ยนกรอบกล่อง/โต๊ะคราฟต์/Hotbar ใน Bedrock ให้ตั้งค่าที่ §eGlobal Resources -> OmniHUD -> ปุ่มฟันเฟือง ⚙ §7ด้วยนะครับ"
    );
  for (const t of THEMES) {
    form.button(t.label);
  }

  const res = await form.show(player);
  if (res.canceled) return;

  cfg.themeIndex = res.selection;
  saveConfig(player, cfg);
  player.sendMessage(`§b[OmniHUD] §aเปลี่ยนธีม Live HUD เป็น §f${THEMES[cfg.themeIndex].label} §aแล้ว!`);
}

async function openTouchGuide(player) {
  const form = new ActionFormData()
    .title("📱 คู่มือปรับตำแหน่งปุ่มบนมือถือ")
    .body(
      "§b1. ลากปุ่มโจมตี / กระโดด / ย่อง / เดิน (D-Pad):\n" +
      "§f   ไปที่ §eSettings -> Touch -> Customize Controls §fเพื่อลากปุ่มแต่ละปุ่มบนหน้าจอได้อิสระเหมือน Free Fire\n\n" +
      "§b2. เปลี่ยนธีมทั้งเกม (Inventory, Crafting Table, Chest):\n" +
      "§f   ไปที่ §eSettings -> Global Resources -> OmniHUD Studio -> ปุ่ม ⚙ §fแล้วเลือก Subpack ธีม + ความสูง Hotbar ที่ต้องการ\n\n" +
      "§b3. เปิดเมนูนี้ได้ทุกเวลา:\n" +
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
      parts.push(`§7XYZ: §f${Math.floor(loc.x)} ${Math.floor(loc.y)} ${Math.floor(loc.z)}`);
    }
    if (cfg.showSpeed) {
      const vel = player.getVelocity();
      const bps = Math.hypot(vel.x, vel.z) * 20;
      parts.push(`§7SPD: §b${bps.toFixed(1)}`);
    }
    const ch = CROSSHAIRS[cfg.crosshairIndex];
    if (ch && ch !== "Default") {
      parts.push(`§e[${ch}]`);
    }
    if (cfg.nowPlaying) {
      parts.push(`§d🎵 ${cfg.nowPlaying}`);
    }
    player.onScreenDisplay.setActionBar(parts.join(" §8| "));
  }
}, 10);
