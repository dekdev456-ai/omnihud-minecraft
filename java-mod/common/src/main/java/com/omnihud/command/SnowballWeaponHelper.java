package com.omnihud.command;

import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.effect.MobEffects;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.LightningBolt;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.level.Level;

import java.util.Iterator;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 1-Hit Snowball Lethal Combo (1.21.1): Slowness IV + Fire + Lightning + Death in 3.0s (60 ticks).
 * Zero client imports so DedicatedServer & standalone mods remain safe.
 */
public final class SnowballWeaponHelper {
    public static volatile Runnable onClientAttackHook;

    private static final class PendingKill {
        final ResourceKey<Level> dimension;
        final UUID entityId;
        final long killAtGameTime;

        PendingKill(ResourceKey<Level> dimension, UUID entityId, long killAtGameTime) {
            this.dimension = dimension;
            this.entityId = entityId;
            this.killAtGameTime = killAtGameTime;
        }
    }

    private static final Map<UUID, Long> RECENT_HITS = new ConcurrentHashMap<>();
    private static final Map<UUID, PendingKill> PENDING_KILLS = new ConcurrentHashMap<>();

    private SnowballWeaponHelper() {}

    public static void applyLethalSnowball(ServerLevel level, Entity target) {
        if (level == null || target == null || !target.isAlive()) return;
        UUID id = target.getUUID();
        long now = level.getGameTime();
        Long prev = RECENT_HITS.get(id);
        if (prev != null && now - prev < 5L) {
            return;
        }
        RECENT_HITS.put(id, now);

        if (target instanceof LivingEntity living) {
            living.addEffect(new MobEffectInstance(MobEffects.MOVEMENT_SLOWDOWN, 80, 3, false, true));
        }
        target.igniteForSeconds(5.0f);

        LightningBolt bolt = new LightningBolt(EntityType.LIGHTNING_BOLT, level);
        bolt.setPos(target.getX(), target.getY(), target.getZ());
        level.addFreshEntity(bolt);

        PENDING_KILLS.put(id, new PendingKill(level.dimension(), id, now + 60L));
    }

    public static void tickServer(MinecraftServer server) {
        if (PENDING_KILLS.isEmpty() || server == null) return;
        Iterator<Map.Entry<UUID, PendingKill>> it = PENDING_KILLS.entrySet().iterator();
        while (it.hasNext()) {
            PendingKill pk = it.next().getValue();
            ServerLevel lvl = server.getLevel(pk.dimension);
            if (lvl == null) {
                it.remove();
                RECENT_HITS.remove(pk.entityId);
                continue;
            }
            if (lvl.getGameTime() >= pk.killAtGameTime) {
                it.remove();
                RECENT_HITS.remove(pk.entityId);
                Entity victim = lvl.getEntity(pk.entityId);
                if (victim == null) {
                    ServerPlayer sp = server.getPlayerList().getPlayer(pk.entityId);
                    if (sp != null && sp.level() == lvl) victim = sp;
                }
                if (victim != null && victim.isAlive()) {
                    victim.kill();
                }
            }
        }
    }
}
