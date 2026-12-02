package com.omnihud.command;

import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.enchantment.Enchantments;

/**
 * Grants a complete, enchanted End-Crystal PvP Kit to any player joining the world (1.20.1).
 */
public final class PvpKitHelper {
    public static volatile boolean autoGivePvpKit = true;

    private PvpKitHelper() {}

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
        giveSlot(player, 1, new ItemStack(Items.SNOWBALL, 64));
        giveSlot(player, 2, new ItemStack(Items.END_CRYSTAL, 64));
        giveSlot(player, 3, new ItemStack(Items.OBSIDIAN, 64));
        giveSlot(player, 4, new ItemStack(Items.RESPAWN_ANCHOR, 64));
        giveSlot(player, 5, new ItemStack(Items.GLOWSTONE, 64));
        giveSlot(player, 6, new ItemStack(Items.ENCHANTED_GOLDEN_APPLE, 64));
        giveSlot(player, 7, new ItemStack(Items.ENDER_PEARL, 16));

        ItemStack bow = new ItemStack(Items.BOW);
        bow.enchant(Enchantments.POWER_ARROWS, 5);
        bow.enchant(Enchantments.UNBREAKING, 3);
        bow.enchant(Enchantments.INFINITY_ARROWS, 1);
        giveSlot(player, 8, bow);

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
