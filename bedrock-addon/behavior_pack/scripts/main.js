import { world, system, ItemStack, ItemLockMode, BlockPermutation, DisplaySlotId, EquipmentSlot, GameMode, EnchantmentTypes } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";

const IS_PREBUILT_CREATIVE_WORLD = false;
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
  return `${c}${text}`;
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
      try { player.runCommand(`setblock ${hx + 6} ${hy + 1} ${hz + 6} bed ["direction"=0,"head_piece_bit"=false]`); } catch {}
      try { player.runCommand(`setblock ${hx + 6} ${hy + 1} ${hz + 7} bed ["direction"=0,"head_piece_bit"=true]`); } catch {}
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
          `§a[OmniHUD] สร้างบ้านพร้อมเตียง + กล่องเก็บของ + เสบียง + อาวุธครบ ที่ (${hx}, ${hy + 1}, ${hz}) แล้ว!`,
          `§a[OmniHUD] Built stocked house (Bed + Chests + Food + Weapons) at (${hx}, ${hy + 1}, ${hz})!`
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
  const clean = String(raw || "").trim().replace(/^\/+/, "");
  if (!clean) return;
  try {
    player.runCommand(clean);
    player.sendMessage(tr(player, `§a[OK] รันคำสั่ง: /${clean}`, `§a[OK] Ran: /${clean}`));
  } catch {
    try {
      const fallback = clean.replace(/@s\b/g, JSON.stringify(player.name));
      player.dimension.runCommand(fallback);
      player.sendMessage(tr(player, `§a[OK] รันคำสั่ง: /${clean}`, `§a[OK] Ran: /${clean}`));
    } catch (e2) {
      player.sendMessage(`§c[Error] /${clean} -> ${e2}`);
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
    .button(tr(player, `ล็อกห้ามทิ้งของ: ${lockKit ? "เปิด" : "ปิด"}`, `No-Drop Lock: ${lockKit ? "ON" : "OFF"}`));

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
    player.sendMessage(tr(player, `§e[OmniHUD] ล็อกห้ามทิ้ง: ${next ? "§aเปิด" : "§7ปิด"}`, `§e[OmniHUD] No-Drop Lock: ${next ? "§aON" : "§7OFF"}`));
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
  player.sendMessage(tr(player, `§b[OmniHUD] เปลี่ยนธีมเป็น ${THEME_NAMES[picked]} แล้ว!`, `§b[OmniHUD] Switched theme to ${THEME_NAMES[picked]}!`));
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
      runCmd(player, `summon ${entityId} ${coords}`);
    }
    return;
  }
  const picked = mobs[res.selection]?.[1];
  if (picked) runCmd(player, `summon ${picked} ~ ~ ~2`);
}

async function openGearMenu(player) {
  const autoKit = getBoolWorldProp(AUTO_KIT_WORLD_PROP, true);
  const lockKit = getBoolWorldProp(LOCK_ITEMS_WORLD_PROP, true);
  const form = new ActionFormData()
    .title(fmtTitle(player, tr(player, "ล็อกของห้ามทิ้ง & อาวุธ PvP", "No-Drop Lock & PvP Kit")))
    .body(tr(
      player,
      `ล็อกของในกระเป๋าห้ามทิ้ง: ${lockKit ? "เปิด (ห้ามทิ้งทุกชิ้น)" : "ปิด (ล็อกเฉพาะตัวตั้งค่า)"}\nแจกชุดอัตโนมัติ: ${autoKit ? "เปิด" : "ปิด"}`,
      `No-Drop Inventory Lock: ${lockKit ? "ON (All Kit Locked)" : "OFF (Menu Item Always Locked)"}\nAuto-Kit on Join: ${autoKit ? "ON" : "OFF"}`
    ))
    .button(tr(player, `ล็อกของในกระเป๋าห้ามทิ้ง: ${lockKit ? "เปิดอยู่ (กดปิด)" : "ปิดอยู่ (กดเปิด)"}`, `No-Drop Lock: ${lockKit ? "ON (Tap to Disable)" : "OFF (Tap to Enable)"}`))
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
      `§e[OmniHUD] ล็อกของในกระเป๋าห้ามทิ้ง: ${next ? "§aเปิด (ห้ามทิ้ง)" : "§7ปิด (ยังห้ามทิ้งไอเทมตั้งค่า)"}`,
      `§e[OmniHUD] No-Drop Lock: ${next ? "§aON" : "§7OFF (Menu item remains locked)"}`
    ));
  } else if (res.selection === 1) {
    giveCrystalPvpKit(player);
  } else if (res.selection === 2) {
    const next = !autoKit;
    world.setDynamicProperty(AUTO_KIT_WORLD_PROP, next);
    player.sendMessage(tr(player, `§e[OmniHUD] แจกชุด PvP ตอนเข้าเกม: ${next ? "§aเปิด" : "§7ปิด"}`, `§e[OmniHUD] Auto PvP Kit: ${next ? "§aON" : "§7OFF"}`));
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
    runCmd(player, `give @s ${finalItem} ${amt}`);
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
    catch { try { player.dimension.runCommand(c.replace(/@s\b/g, JSON.stringify(player.name))); } catch {} }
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
    .body(tr(player, `เพลงล่าสุด: ${curTitle}\nลิงก์: ${curUrl}`, `Last Track: ${curTitle}\nURL: ${curUrl}`))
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
    player.sendMessage(tr(player, `§a[OmniHUD Music] บันทึก & กำลังเล่นเพลง: ${title}`, `§a[OmniHUD Music] Saved & Playing: ${title}`));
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
