package com.omnihud.command;

import net.minecraft.core.BlockPos;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.particles.ParticleTypes;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.sounds.SoundSource;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.effect.MobEffects;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.LightningBolt;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.HitResult;
import net.minecraft.world.phys.Vec3;

import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * radarplayyer: Tactical 3D radar explosive device (1.21.1).
 * Pulls and lifts nearby targets upward into the air, then strikes with lightning and detonates in 2.0s (40 ticks).
 */
public final class RadarWeaponHelper {
    private static final class PendingRadar {
        final ResourceKey<Level> dimension;
        final UUID casterId;
        final double x, y, z;
        final long detonateAt;
        long nextPulseTick;

        PendingRadar(ResourceKey<Level> dimension, UUID casterId, double x, double y, double z, long detonateAt, long nextPulseTick) {
            this.dimension = dimension;
            this.casterId = casterId;
            this.x = x;
            this.y = y;
            this.z = z;
            this.detonateAt = detonateAt;
            this.nextPulseTick = nextPulseTick;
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

        level.playSound(null, BlockPos.containing(target), SoundEvents.EXPERIENCE_ORB_PICKUP, SoundSource.PLAYERS, 0.9f, 1.5f);
        level.sendParticles(ParticleTypes.FLAME, target.x, target.y + 0.25, target.z, 14, 0.3, 0.15, 0.3, 0.02);
        level.sendParticles(ParticleTypes.PORTAL, target.x, target.y + 0.5, target.z, 24, 1.5, 0.6, 1.5, 0.15);
        player.displayClientMessage(Component.literal("§e[radarplayyer] ดูดขึ้นฟ้า + ฟ้าผ่า & ระเบิดใน 2 วินาที!"), true);

        pullAndLift(level, target.x, target.y, target.z, player.getUUID(), 0.52);
        PENDING.add(new PendingRadar(level.dimension(), player.getUUID(), target.x, target.y, target.z, now + 40L, now + 10L));
    }

    private static void pullAndLift(ServerLevel lvl, double cx, double cy, double cz, UUID casterId, double liftY) {
        AABB box = new AABB(cx - 7.5, cy - 4.0, cz - 7.5, cx + 7.5, cy + 7.5, cz + 7.5);
        List<Entity> targets = lvl.getEntitiesOfClass(Entity.class, box);
        for (Entity e : targets) {
            if (!e.isAlive() || e.isSpectator() || e instanceof LightningBolt) continue;
            if (casterId != null && casterId.equals(e.getUUID())) continue;
            double dx = (cx - e.getX()) * 0.26;
            double dz = (cz - e.getZ()) * 0.26;
            e.setDeltaMovement(dx, liftY, dz);
            e.hurtMarked = true;
            e.hasImpulse = true;
            if (e instanceof LivingEntity living) {
                living.addEffect(new MobEffectInstance(MobEffects.LEVITATION, 25, 6, false, true));
            }
        }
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
                pullAndLift(lvl, r.x, r.y, r.z, r.casterId, 0.85);
                LightningBolt bolt = new LightningBolt(EntityType.LIGHTNING_BOLT, lvl);
                bolt.setPos(r.x, r.y, r.z);
                lvl.addFreshEntity(bolt);
                lvl.explode(null, r.x, r.y, r.z, 2.2f, Level.ExplosionInteraction.BLOCK);
            } else if (now >= r.nextPulseTick) {
                r.nextPulseTick = now + 10L;
                float pitch = 1.45f + Math.max(0, 4 - (int) ((r.detonateAt - now) / 10L)) * 0.15f;
                lvl.playSound(null, BlockPos.containing(r.x, r.y, r.z), SoundEvents.EXPERIENCE_ORB_PICKUP, SoundSource.PLAYERS, 0.75f, pitch);
                lvl.sendParticles(ParticleTypes.FLAME, r.x, r.y + 0.25, r.z, 10, 0.25, 0.15, 0.25, 0.02);
                lvl.sendParticles(ParticleTypes.PORTAL, r.x, r.y + 0.5, r.z, 20, 1.5, 0.6, 1.5, 0.15);
                pullAndLift(lvl, r.x, r.y, r.z, r.casterId, 0.58);
            }
        }
    }
}
