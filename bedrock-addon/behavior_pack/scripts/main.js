import { world, system, ItemStack, EquipmentSlot, GameMode, EnchantmentTypes } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";

const IS_PREBUILT_CREATIVE_WORLD = false;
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
  const clean = String(raw || "").trim().replace(/^\/+/, "");
  if (!clean) return;
  try {
    player.runCommand(clean);
    player.sendMessage(`§a[OK] รันคำสั่ง: /${clean}`);
  } catch (e) {
    player.sendMessage(`§c[Error] /${clean} -> ${e}`);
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
    .body(nowPlaying ? `เพลงที่เลือก: ${nowPlaying}` : "เลือกหมวดเมนูที่ต้องการใช้งาน:")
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
      runCmd(player, `summon ${entityId} ${coords}`);
    }
    return;
  }
  const picked = mobs[res.selection]?.[1];
  if (picked) runCmd(player, `summon ${picked} ~ ~ ~2`);
}

async function openGearMenu(player) {
  const autoKit = getBoolWorldProp(AUTO_KIT_WORLD_PROP, true);
  const form = new ActionFormData()
    .title("อาวุธ PvP / เสกของ / Enchant")
    .body(`แจกชุด PvP อัตโนมัติตอนเข้าเกม: ${autoKit ? "เปิดอยู่" : "ปิดอยู่"}`)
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
    player.sendMessage(`§e[OmniHUD] แจกชุด PvP ตอนเข้าเกม: ${next ? "§aเปิด" : "§7ปิด"}`);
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
    runCmd(player, `give @s ${finalItem} ${amt}`);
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
    player.sendMessage(`§b[OmniHUD Music] บันทึกลิงก์เพลงแล้ว: ${title}`);
  }
  if (mode === 1 || mode === 2) {
    try {
      player.runCommand("stopsound @s");
      player.playSound(`omnihud.music.track${mode}`, { volume: 1.0, pitch: 1.0 });
      player.sendMessage(`§a[OmniHUD Music] กำลังเล่น Track ${mode}`);
    } catch {}
  } else if (mode === 3) {
    try { player.runCommand("stopsound @s"); } catch {}
    player.setDynamicProperty(NOW_PLAYING_PROP, "");
  }
}

async function openThemeGuide(player) {
  const form = new ActionFormData()
    .title("สลับธีม UI (6 แบบ) & ปุ่มมือถือ")
    .body("1) สลับ 6 ธีมทั้งเกม: ออกไปหน้า Settings -> Global Resources -> กด OmniHUD Studio v4.0 -> กดรูปฟันเฟือง\n2) ย้าย/ปรับขนาดปุ่มมือถือ: Settings -> Touch -> Customize Controls");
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
