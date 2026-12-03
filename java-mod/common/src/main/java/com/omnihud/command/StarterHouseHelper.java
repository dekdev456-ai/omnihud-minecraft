package com.omnihud.command;

import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.Registries;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.Container;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.enchantment.Enchantment;
import net.minecraft.world.item.enchantment.Enchantments;
import net.minecraft.world.level.block.BedBlock;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BedPart;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Builds a complete Oak & Stone Brick starter/PvP base (9x9x6) with Bed, Storage Chests,
 * Food & Supplies Chest, Weapons Chest (including bat & radarplayyer), and Workstations (1.21.1).
 */
public final class StarterHouseHelper {
    private static final Set<String> BUILT_WORLDS = ConcurrentHashMap.newKeySet();

    private StarterHouseHelper() {}

    public static void ensureWorldHouseOnce(ServerLevel level, ServerPlayer player) {
        if (level == null || player == null) return;
        String key = level.dimension().location() + "@" + level.getSeed();
        if (!BUILT_WORLDS.add(key)) return;
        BlockPos origin = player.blockPosition();
        for (int dx = -16; dx <= 16; dx += 4) {
            for (int dz = -16; dz <= 16; dz += 4) {
                for (int dy = -6; dy <= 6; dy += 2) {
                    BlockPos probe = origin.offset(dx, dy, dz);
                    if (!level.hasChunkAt(probe)) continue;
                    if (level.getBlockState(probe).is(Blocks.CHISELED_STONE_BRICKS)) {
                        return;
                    }
                }
            }
        }
        buildStockedHouse(level, new BlockPos(origin.getX() + 4, origin.getY() - 1, origin.getZ() - 4), player);
    }

    public static void buildStockedHouse(ServerLevel level, BlockPos base, ServerPlayer player) {
        if (level == null || base == null) return;
        int hx = base.getX(), hy = base.getY(), hz = base.getZ();

        for (int x = hx; x <= hx + 8; x++) {
            for (int z = hz; z <= hz + 8; z++) {
                for (int y = hy + 1; y <= hy + 5; y++) {
                    level.setBlock(new BlockPos(x, y, z), Blocks.AIR.defaultBlockState(), 3);
                }
                boolean isCenter = (x == hx + 4 && z == hz + 4);
                level.setBlock(new BlockPos(x, hy, z),
                    (isCenter ? Blocks.CHISELED_STONE_BRICKS : Blocks.STONE_BRICKS).defaultBlockState(), 3);
            }
        }
        level.setBlock(new BlockPos(hx - 1, hy, hz + 4), Blocks.STONE_BRICKS.defaultBlockState(), 3);
        level.setBlock(new BlockPos(hx - 1, hy + 1, hz + 4), Blocks.AIR.defaultBlockState(), 3);
        level.setBlock(new BlockPos(hx - 1, hy + 2, hz + 4), Blocks.AIR.defaultBlockState(), 3);

        for (int y = hy + 1; y <= hy + 4; y++) {
            for (int x = hx; x <= hx + 8; x++) {
                for (int z = hz; z <= hz + 8; z++) {
                    boolean edgeX = (x == hx || x == hx + 8);
                    boolean edgeZ = (z == hz || z == hz + 8);
                    if (!edgeX && !edgeZ) continue;
                    BlockPos p = new BlockPos(x, y, z);
                    if (edgeX && edgeZ) {
                        level.setBlock(p, Blocks.OAK_LOG.defaultBlockState(), 3);
                    } else if (x == hx && z == hz + 4 && (y == hy + 1 || y == hy + 2)) {
                        level.setBlock(p, Blocks.AIR.defaultBlockState(), 3);
                    } else if ((y == hy + 2 || y == hy + 3) && (z == hz + 3 || z == hz + 4 || z == hz + 5 || x == hx + 3 || x == hx + 4 || x == hx + 5) && x != hx) {
                        level.setBlock(p, Blocks.GLASS.defaultBlockState(), 3);
                    } else {
                        level.setBlock(p, Blocks.OAK_PLANKS.defaultBlockState(), 3);
                    }
                }
            }
        }

        for (int x = hx; x <= hx + 8; x++) {
            for (int z = hz; z <= hz + 8; z++) {
                boolean isEdge = (x == hx || x == hx + 8 || z == hz || z == hz + 8);
                boolean isLamp = (x == hx + 2 || x == hx + 6) && (z == hz + 2 || z == hz + 6);
                level.setBlock(new BlockPos(x, hy + 5, z),
                    (isLamp ? Blocks.GLOWSTONE : (isEdge ? Blocks.STONE_BRICKS : Blocks.OAK_PLANKS)).defaultBlockState(), 3);
            }
        }

        // Complete 2-block Bed
        BlockPos bedFoot = new BlockPos(hx + 6, hy + 1, hz + 6);
        BlockPos bedHead = bedFoot.relative(Direction.SOUTH);
        BlockState footState = Blocks.RED_BED.defaultBlockState().setValue(BedBlock.FACING, Direction.SOUTH).setValue(BedBlock.PART, BedPart.FOOT);
        BlockState headState = Blocks.RED_BED.defaultBlockState().setValue(BedBlock.FACING, Direction.SOUTH).setValue(BedBlock.PART, BedPart.HEAD);
        level.setBlock(bedFoot, footState, 18);
        level.setBlock(bedHead, headState, 18);

        // Workstations + Extra Empty Storage
        level.setBlock(new BlockPos(hx + 3, hy + 1, hz + 7), Blocks.CRAFTING_TABLE.defaultBlockState(), 3);
        BlockPos furnacePos = new BlockPos(hx + 4, hy + 1, hz + 7);
        level.setBlock(furnacePos, Blocks.FURNACE.defaultBlockState(), 3);
        if (level.getBlockEntity(furnacePos) instanceof Container fcFuel) {
            fcFuel.setItem(1, new ItemStack(Items.COAL, 64));
        }
        level.setBlock(new BlockPos(hx + 5, hy + 1, hz + 7), Blocks.ANVIL.defaultBlockState(), 3);
        level.setBlock(new BlockPos(hx + 7, hy + 1, hz + 4), Blocks.ENCHANTING_TABLE.defaultBlockState(), 3);
        level.setBlock(new BlockPos(hx + 7, hy + 1, hz + 5), Blocks.ENDER_CHEST.defaultBlockState(), 3);
        level.setBlock(new BlockPos(hx + 2, hy + 1, hz + 1), Blocks.CHEST.defaultBlockState(), 3);
        level.setBlock(new BlockPos(hx + 2, hy + 1, hz + 7), Blocks.BARREL.defaultBlockState(), 3);

        // Weapons Chest (hx+6, hy+1, hz+1)
        BlockPos wPos = new BlockPos(hx + 6, hy + 1, hz + 1);
        level.setBlock(wPos, Blocks.CHEST.defaultBlockState(), 3);
        if (level.getBlockEntity(wPos) instanceof Container wc) {
            Registry<Enchantment> reg = level.registryAccess().registryOrThrow(Registries.ENCHANTMENT);
            ItemStack sword = new ItemStack(Items.NETHERITE_SWORD);
            ench(reg, sword, Enchantments.SHARPNESS, 5);
            ench(reg, sword, Enchantments.UNBREAKING, 3);
            ench(reg, sword, Enchantments.MENDING, 1);
            ench(reg, sword, Enchantments.FIRE_ASPECT, 2);
            wc.setItem(0, sword);
            wc.setItem(1, BatWeaponHelper.createBatItem());
            wc.setItem(2, RadarWeaponHelper.createRadarItem(16));
            ItemStack bow = new ItemStack(Items.BOW);
            ench(reg, bow, Enchantments.POWER, 5);
            ench(reg, bow, Enchantments.UNBREAKING, 3);
            ench(reg, bow, Enchantments.INFINITY, 1);
            wc.setItem(3, bow);
            wc.setItem(4, new ItemStack(Items.ARROW, 64));
            wc.setItem(5, new ItemStack(Items.END_CRYSTAL, 64));
            wc.setItem(6, new ItemStack(Items.OBSIDIAN, 64));
            wc.setItem(7, new ItemStack(Items.RESPAWN_ANCHOR, 64));
            wc.setItem(8, new ItemStack(Items.GLOWSTONE, 64));

            ItemStack helm = new ItemStack(Items.NETHERITE_HELMET);
            ench(reg, helm, Enchantments.PROTECTION, 4); ench(reg, helm, Enchantments.UNBREAKING, 3); ench(reg, helm, Enchantments.MENDING, 1);
            ItemStack chest = new ItemStack(Items.NETHERITE_CHESTPLATE);
            ench(reg, chest, Enchantments.PROTECTION, 4); ench(reg, chest, Enchantments.UNBREAKING, 3); ench(reg, chest, Enchantments.MENDING, 1);
            ItemStack legs = new ItemStack(Items.NETHERITE_LEGGINGS);
            ench(reg, legs, Enchantments.BLAST_PROTECTION, 4); ench(reg, legs, Enchantments.UNBREAKING, 3); ench(reg, legs, Enchantments.MENDING, 1);
            ItemStack boots = new ItemStack(Items.NETHERITE_BOOTS);
            ench(reg, boots, Enchantments.PROTECTION, 4); ench(reg, boots, Enchantments.FEATHER_FALLING, 4); ench(reg, boots, Enchantments.MENDING, 1);
            wc.setItem(9, helm);
            wc.setItem(10, chest);
            wc.setItem(11, legs);
            wc.setItem(12, boots);
            wc.setItem(13, new ItemStack(Items.TOTEM_OF_UNDYING, 3));
            wc.setItem(14, new ItemStack(Items.ENDER_PEARL, 16));
            wc.setChanged();
        }

        // Food & Supplies Chest (hx+6, hy+1, hz+2)
        BlockPos fPos = new BlockPos(hx + 6, hy + 1, hz + 2);
        level.setBlock(fPos, Blocks.CHEST.defaultBlockState(), 3);
        if (level.getBlockEntity(fPos) instanceof Container sc) {
            sc.setItem(0, new ItemStack(Items.ENCHANTED_GOLDEN_APPLE, 64));
            sc.setItem(1, new ItemStack(Items.GOLDEN_APPLE, 64));
            sc.setItem(2, new ItemStack(Items.GOLDEN_CARROT, 64));
            sc.setItem(3, new ItemStack(Items.COOKED_BEEF, 64));
            sc.setItem(4, new ItemStack(Items.COOKED_PORKCHOP, 64));
            sc.setItem(5, new ItemStack(Items.BREAD, 64));
            sc.setItem(6, new ItemStack(Items.BAKED_POTATO, 64));
            sc.setItem(7, new ItemStack(Items.EXPERIENCE_BOTTLE, 64));
            sc.setItem(8, new ItemStack(Items.FIREWORK_ROCKET, 64));
            sc.setItem(9, new ItemStack(Items.ELYTRA, 1));
            sc.setItem(10, new ItemStack(Items.SHIELD, 1));
            sc.setItem(11, new ItemStack(Items.OAK_LOG, 64));
            sc.setItem(12, new ItemStack(Items.TORCH, 64));
            sc.setItem(13, new ItemStack(Items.WATER_BUCKET, 1));
            sc.setChanged();
        }

        if (player != null) {
            player.sendSystemMessage(Component.literal("§a[OmniHUD] สร้างบ้านพร้อมเตียง + ที่เก็บของ + เสบียง + อาวุธครบ ที่ (" + hx + ", " + (hy + 1) + ", " + hz + ") แล้ว!"));
        }
    }

    private static void ench(Registry<Enchantment> reg, ItemStack stack, ResourceKey<Enchantment> key, int level) {
        stack.enchant(reg.getHolderOrThrow(key), level);
    }
}
