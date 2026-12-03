package com.omnihud.command;

import net.minecraft.core.BlockPos;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.particles.ParticleTypes;
import net.minecraft.core.registries.Registries;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.sounds.SoundSource;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.HitResult;
import net.minecraft.world.phys.Vec3;

import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * radarplayyer: Tactical 3D Blender radar explosive device.
 * Pressing / right-clicking locks the target spot and detonates a small crater after 5.0s (100 ticks).
 */
public final class RadarWeaponHelper {
    private static final class PendingRadar {
        final ResourceKey<Level> dimension;
        final double x, y, z;
        final long detonateAt;
        long nextBeepTick;

        PendingRadar(ResourceKey<Level> dimension, double x, double y, double z, long detonateAt, long nextBeepTick) {
            this.dimension = dimension;
            this.x = x;
            this.y = y;
            this.z = z;
            this.detonateAt = detonateAt;
            this.nextBeepTick = nextBeepTick;
        }
    }

    private static final Map<UUID, Long> RECENT_USE = new ConcurrentHashMap<>();
    private static final List<PendingRadar> PENDING = new CopyOnWriteArrayList<>();

    private RadarWeaponHelper() {}

    public static ItemStack createRadarItem(int count) {
        ItemStack stack = new ItemStack(Items.RECOVERY_COMPASS, count);
        stack.set(DataComponents.CUSTOM_NAME, Component.literal("§eradarplayyer"));
        return stack;
    }

    public static boolean isRadarItem(ItemStack stack) {
        return stack != null && !stack.isEmpty() && stack.is(Items.RECOVERY_COMPASS);
    }

    public static void activateRadar(ServerLevel level, Player player, Vec3 clickedPos) {
        if (level == null || player == null) return;
        long now = level.getGameTime();
        Long prev = RECENT_USE.get(player.getUUID());
        if (prev != null && now - prev < 6L) return;
        RECENT_USE.put(player.getUUID(), now);

        Vec3 target = clickedPos;
        if (target == null) {
            HitResult hit = player.pick(32.0, 0.0f, false);
            if (hit != null && hit.getType() != HitResult.Type.MISS) {
                target = hit.getLocation();
            } else {
                target = player.position().add(player.getLookAngle().scale(3.5));
            }
        }

        level.playSound(null, BlockPos.containing(target), SoundEvents.EXPERIENCE_ORB_PICKUP, SoundSource.PLAYERS, 0.9f, 1.8f);
        level.sendParticles(ParticleTypes.FLAME, target.x, target.y + 0.25, target.z, 12, 0.25, 0.1, 0.25, 0.01);
        player.displayClientMessage(Component.literal("§e[radarplayyer] ล็อกพิกัด! ระเบิดใน 5 วินาที..."), true);

        PENDING.add(new PendingRadar(level.dimension(), target.x, target.y, target.z, now + 100L, now + 20L));
    }

    public static void tickServer(MinecraftServer server) {
        if (PENDING.isEmpty() || server == null) return;
        Iterator<PendingRadar> it = PENDING.iterator();
        while (it.hasNext()) {
            PendingRadar r = it.next();
            ServerLevel lvl = server.getLevel(r.dimension);
            if (lvl == null) {
                PENDING.remove(r);
                continue;
            }
            long now = lvl.getGameTime();
            if (now >= r.detonateAt) {
                PENDING.remove(r);
                lvl.explode(null, r.x, r.y, r.z, 2.0f, Level.ExplosionInteraction.BLOCK);
            } else if (now >= r.nextBeepTick) {
                r.nextBeepTick = now + 20L;
                float pitch = 1.2f + Math.max(0, 5 - (int) ((r.detonateAt - now) / 20L)) * 0.15f;
                lvl.playSound(null, BlockPos.containing(r.x, r.y, r.z), SoundEvents.EXPERIENCE_ORB_PICKUP, SoundSource.PLAYERS, 0.7f, pitch);
                lvl.sendParticles(ParticleTypes.FLAME, r.x, r.y + 0.25, r.z, 8, 0.2, 0.1, 0.2, 0.01);
                lvl.sendParticles(ParticleTypes.SMOKE, r.x, r.y + 0.3, r.z, 4, 0.15, 0.1, 0.15, 0.01);
            }
        }
    }
}
