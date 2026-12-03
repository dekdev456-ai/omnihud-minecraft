package com.omnihud.command;

import net.minecraft.network.chat.Component;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.enchantment.Enchantments;

import java.util.Iterator;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Grants a complete, enchanted End-Crystal PvP Kit + OmniHUD Settings item (1.20.1).
 */
public final class PvpKitHelper {
    public static volatile boolean autoGivePvpKit = true;
    public static volatile boolean lockInventoryItems = true;

    private static final Map<UUID, Long> PENDING_JOINS = new ConcurrentHashMap<>();

    private PvpKitHelper() {}

    public static void scheduleJoinTasks(ServerPlayer player) {
        if (player == null || !(player.level() instanceof ServerLevel sl)) return;
        PENDING_JOINS.put(player.getUUID(), sl.getGameTime() + 30L);
    }

    public static void tickServer(MinecraftServer server) {
        if (PENDING_JOINS.isEmpty() || server == null) return;
        Iterator<Map.Entry<UUID, Long>> it = PENDING_JOINS.entrySet().iterator();
        while (it.hasNext()) {
            Map.Entry<UUID, Long> entry = it.next();
            ServerPlayer sp = server.getPlayerList().getPlayer(entry.getKey());
            if (sp == null) {
                it.remove();
                continue;
            }
            if (sp.level() instanceof ServerLevel sl && sl.getGameTime() >= entry.getValue()) {
                it.remove();
                if (autoGivePvpKit) {
                    giveFullCrystalPvpKit(sp);
                }
                StarterHouseHelper.ensureWorldHouseOnce(sl, sp);
            }
        }
    }

    public static ItemStack createSettingsItem(boolean english) {
        ItemStack stack = new ItemStack(Items.NETHER_STAR, 1);
        stack.setHoverName(Component.literal(
            english ? "§b§lOmniHUD Settings (Right-Click)" : "§b§lตั้งค่า OmniHUD (คลิกขวา)"
        ));
        return stack;
    }

    public static boolean isOmniHudMenuItem(ItemStack stack) {
        return stack != null && !stack.isEmpty() && stack.is(Items.NETHER_STAR)
            && stack.getHoverName().getString().contains("OmniHUD");
    }

    public static void giveFullCrystalPvpKit(ServerPlayer player) {
        if (player == null) return;

        ItemStack helmet = new ItemStack(Items.NETHERITE_HELMET);
        helmet.enchant(Enchantments.ALL_DAMAGE_PROTECTION, 4);
        helmet.enchant(Enchantments.UNBREAKING, 3);
        helmet.enchant(Enchantments.MENDING, 1);
        player.setItemSlot(EquipmentSlot.HEAD, helmet);

        ItemStack chest = new ItemStack(Items.NETHERITE_CHESTPLATE);
        chest.enchant(Enchantments.ALL_DAMAGE_PROTECTION, 4);
        chest.enchant(Enchantments.UNBREAKING, 3);
        chest.enchant(Enchantments.MENDING, 1);
        player.setItemSlot(EquipmentSlot.CHEST, chest);

        ItemStack legs = new ItemStack(Items.NETHERITE_LEGGINGS);
        legs.enchant(Enchantments.BLAST_PROTECTION, 4);
        legs.enchant(Enchantments.UNBREAKING, 3);
        legs.enchant(Enchantments.MENDING, 1);
        player.setItemSlot(EquipmentSlot.LEGS, legs);

        ItemStack boots = new ItemStack(Items.NETHERITE_BOOTS);
        boots.enchant(Enchantments.ALL_DAMAGE_PROTECTION, 4);
        boots.enchant(Enchantments.FALL_PROTECTION, 4);
        boots.enchant(Enchantments.UNBREAKING, 3);
        boots.enchant(Enchantments.MENDING, 1);
        player.setItemSlot(EquipmentSlot.FEET, boots);

        player.setItemSlot(EquipmentSlot.OFFHAND, new ItemStack(Items.TOTEM_OF_UNDYING));

        ItemStack sword = new ItemStack(Items.NETHERITE_SWORD);
        sword.enchant(Enchantments.SHARPNESS, 5);
        sword.enchant(Enchantments.UNBREAKING, 3);
        sword.enchant(Enchantments.MENDING, 1);
        sword.enchant(Enchantments.FIRE_ASPECT, 2);
        giveSlot(player, 0, sword);
        giveSlot(player, 1, BatWeaponHelper.createBatItem());
        giveSlot(player, 2, new ItemStack(Items.END_CRYSTAL, 64));
        giveSlot(player, 3, new ItemStack(Items.OBSIDIAN, 64));
        giveSlot(player, 4, new ItemStack(Items.RESPAWN_ANCHOR, 64));
        giveSlot(player, 5, new ItemStack(Items.GLOWSTONE, 64));
        giveSlot(player, 6, new ItemStack(Items.ENCHANTED_GOLDEN_APPLE, 64));
        giveSlot(player, 7, RadarWeaponHelper.createRadarItem(16));
        giveSlot(player, 8, createSettingsItem(false));
        player.getInventory().add(new ItemStack(Items.ENDER_PEARL, 16));

        ItemStack bow = new ItemStack(Items.BOW);
        bow.enchant(Enchantments.POWER_ARROWS, 5);
        bow.enchant(Enchantments.UNBREAKING, 3);
        bow.enchant(Enchantments.INFINITY_ARROWS, 1);
        player.getInventory().add(bow);

        ItemStack pick = new ItemStack(Items.NETHERITE_PICKAXE);
        pick.enchant(Enchantments.BLOCK_EFFICIENCY, 5);
        pick.enchant(Enchantments.UNBREAKING, 3);
        pick.enchant(Enchantments.MENDING, 1);
        player.getInventory().add(pick);

        player.getInventory().add(new ItemStack(Items.ARROW, 64));
        player.getInventory().add(new ItemStack(Items.TOTEM_OF_UNDYING, 2));
        player.inventoryMenu.broadcastChanges();
    }

    private static void giveSlot(ServerPlayer player, int slot, ItemStack item) {
        ItemStack existing = player.getInventory().getItem(slot);
        if (existing.isEmpty() || existing.is(item.getItem())) {
            player.getInventory().setItem(slot, item);
        } else {
            player.getInventory().add(item);
        }
    }
}
