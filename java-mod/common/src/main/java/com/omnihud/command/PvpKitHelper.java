package com.omnihud.command;

import net.minecraft.core.Registry;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.enchantment.Enchantment;
import net.minecraft.world.item.enchantment.Enchantments;

/**
 * Grants a complete, enchanted End-Crystal PvP Kit to any player joining the world.
 * Runs safely on both IntegratedServer and DedicatedServer (no client imports).
 */
public final class PvpKitHelper {
    public static volatile boolean autoGivePvpKit = true;

    private PvpKitHelper() {}

    public static void giveFullCrystalPvpKit(ServerPlayer player) {
        if (player == null) return;
        Registry<Enchantment> reg = player.registryAccess().registryOrThrow(Registries.ENCHANTMENT);

        ItemStack helmet = new ItemStack(Items.NETHERITE_HELMET);
        enchant(reg, helmet, Enchantments.PROTECTION, 4);
        enchant(reg, helmet, Enchantments.UNBREAKING, 3);
        enchant(reg, helmet, Enchantments.MENDING, 1);
        player.setItemSlot(EquipmentSlot.HEAD, helmet);

        ItemStack chest = new ItemStack(Items.NETHERITE_CHESTPLATE);
        enchant(reg, chest, Enchantments.PROTECTION, 4);
        enchant(reg, chest, Enchantments.UNBREAKING, 3);
        enchant(reg, chest, Enchantments.MENDING, 1);
        player.setItemSlot(EquipmentSlot.CHEST, chest);

        ItemStack legs = new ItemStack(Items.NETHERITE_LEGGINGS);
        enchant(reg, legs, Enchantments.BLAST_PROTECTION, 4);
        enchant(reg, legs, Enchantments.UNBREAKING, 3);
        enchant(reg, legs, Enchantments.MENDING, 1);
        player.setItemSlot(EquipmentSlot.LEGS, legs);

        ItemStack boots = new ItemStack(Items.NETHERITE_BOOTS);
        enchant(reg, boots, Enchantments.PROTECTION, 4);
        enchant(reg, boots, Enchantments.FEATHER_FALLING, 4);
        enchant(reg, boots, Enchantments.UNBREAKING, 3);
        enchant(reg, boots, Enchantments.MENDING, 1);
        player.setItemSlot(EquipmentSlot.FEET, boots);

        player.setItemSlot(EquipmentSlot.OFFHAND, new ItemStack(Items.TOTEM_OF_UNDYING));

        ItemStack sword = new ItemStack(Items.NETHERITE_SWORD);
        enchant(reg, sword, Enchantments.SHARPNESS, 5);
        enchant(reg, sword, Enchantments.UNBREAKING, 3);
        enchant(reg, sword, Enchantments.MENDING, 1);
        enchant(reg, sword, Enchantments.FIRE_ASPECT, 2);
        giveSlot(player, 0, sword);
        giveSlot(player, 1, new ItemStack(Items.SNOWBALL, 64));
        giveSlot(player, 2, new ItemStack(Items.END_CRYSTAL, 64));
        giveSlot(player, 3, new ItemStack(Items.OBSIDIAN, 64));
        giveSlot(player, 4, new ItemStack(Items.RESPAWN_ANCHOR, 64));
        giveSlot(player, 5, new ItemStack(Items.GLOWSTONE, 64));
        giveSlot(player, 6, new ItemStack(Items.ENCHANTED_GOLDEN_APPLE, 64));
        giveSlot(player, 7, new ItemStack(Items.ENDER_PEARL, 16));

        ItemStack bow = new ItemStack(Items.BOW);
        enchant(reg, bow, Enchantments.POWER, 5);
        enchant(reg, bow, Enchantments.UNBREAKING, 3);
        enchant(reg, bow, Enchantments.INFINITY, 1);
        giveSlot(player, 8, bow);

        ItemStack pick = new ItemStack(Items.NETHERITE_PICKAXE);
        enchant(reg, pick, Enchantments.EFFICIENCY, 5);
        enchant(reg, pick, Enchantments.UNBREAKING, 3);
        enchant(reg, pick, Enchantments.MENDING, 1);
        player.getInventory().add(pick);

        player.getInventory().add(new ItemStack(Items.ARROW, 64));
        player.getInventory().add(new ItemStack(Items.TOTEM_OF_UNDYING, 2));
        player.inventoryMenu.broadcastChanges();
    }

    private static void enchant(Registry<Enchantment> reg, ItemStack stack, ResourceKey<Enchantment> key, int level) {
        stack.enchant(reg.getHolderOrThrow(key), level);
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
