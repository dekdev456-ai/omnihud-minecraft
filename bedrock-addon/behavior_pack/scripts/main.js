import { world, system, ItemStack } from "@minecraft/server";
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
    .body(`§fTheme: ${theme.label} §7| §fHUD: §e${preset.label}`)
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
  const nowStr = cfg.nowPlaying ? `§a${cfg.nowPlaying}` : "§7ไม่มีเพลง";

  const form = new ActionFormData()
    .title("§d[OmniHUD Music] YouTube & Track")
    .body(`§fกำลังเล่น: ${nowStr}`)
    .button("+ เพิ่มลิงก์ YouTube (Add URL)")
    .button("> เล่น Track 1 (Play)")
    .button("> เล่น Track 2 (Play)")
    .button("■ หยุดเพลง (Stop)");

  for (const item of list.slice(0, 5)) {
    form.button(`[♪] ${item.name}`);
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
      player.playSound(`omnihud.music.track${trackNo}`, { volume: 1.0, pitch: 1.0 });
      cfg.nowPlaying = `Track #${trackNo}`;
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
      parts.push(`§7XYZ: §f${Math.floor(loc.x)} ${Math.floor(loc.y)} ${Math.floor(loc.z)}`);
    }
    if (cfg.showSpeed) {
      const vel = player.getVelocity();
      const bps = Math.hypot(vel.x, vel.z) * 20;
      parts.push(`§7SPD: §b${bps.toFixed(1)}`);
    }
    if (cfg.nowPlaying) {
      parts.push(`§d[♪] ${cfg.nowPlaying}`);
    }
    player.onScreenDisplay.setActionBar(parts.join(" §8| "));
  }
}, 20);
