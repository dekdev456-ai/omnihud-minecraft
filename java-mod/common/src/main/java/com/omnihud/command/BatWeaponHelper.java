package com.omnihud.command;

import net.minecraft.core.component.DataComponents;
import net.minecraft.network.chat.Component;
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
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.Level;

import java.util.Iterator;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 1-Hit Bat Lethal Combo (1.21.1): Slowness IV + 5s Fire + Lightning Bolt + 1-Hit Death (20 ticks).
 * Zero client imports so DedicatedServer & standalone mods remain safe.
 */
public final class BatWeaponHelper {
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

    private BatWeaponHelper() {}

    public static ItemStack createBatItem() {
        ItemStack stack = new ItemStack(Items.WOODEN_SWORD, 1);
        stack.set(DataComponents.CUSTOM_NAME, Component.literal("§6bat"));
        return stack;
    }

    public static boolean isBatItem(ItemStack stack) {
        return stack != null && !stack.isEmpty() && stack.is(Items.WOODEN_SWORD);
    }

    public static void applyLethalBat(ServerLevel level, Entity target) {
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
            if (living.getHealth() > 1.0f) {
                living.setHealth(1.0f);
            }
        }
        target.igniteForSeconds(5.0f);

        LightningBolt bolt = new LightningBolt(EntityType.LIGHTNING_BOLT, level);
        bolt.setPos(target.getX(), target.getY(), target.getZ());
        level.addFreshEntity(bolt);

        PENDING_KILLS.put(id, new PendingKill(level.dimension(), id, now + 20L));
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
