package com.omnihud.hud;

import net.minecraft.client.Minecraft;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.world.phys.Vec3;

/**
 * Zero-allocation Horizon smooth motion sway, landing bounce, press spring, and hit-confirm pulse (1.20.1).
 */
public final class MotionHudHelper {
    private static float bobX = 0.0f;
    private static float bobY = 0.0f;
    private static long lastFrameNs = 0L;
    private static long hitConfirmUntilNs = 0L;
    private static long pressPulseUntilNs = 0L;

    private MotionHudHelper() {}

    public static void tickFrame(Minecraft mc) {
        long now = System.nanoTime();
        float dt = lastFrameNs == 0L ? 0.016f : Math.min(0.05f, Math.max(0.001f, (now - lastFrameNs) * 1e-9f));
        lastFrameNs = now;

        float targetX = 0.0f;
        float targetY = 0.0f;
        if (mc != null && mc.player != null) {
            LocalPlayer p = mc.player;
            Vec3 vel = p.getDeltaMovement();
            float yawRad = p.getYRot() * 0.017453292f;
            float cos = (float) Math.cos(yawRad);
            float sin = (float) Math.sin(yawRad);
            float strafe = (float) (vel.x * cos + vel.z * sin);
            targetX = clamp(-strafe * 7.5f, -3.5f, 3.5f);
            targetY = clamp((float) (vel.y * 5.0f), -4.0f, 4.0f);
        }
        float alpha = Math.min(1.0f, dt * 14.0f);
        bobX += (targetX - bobX) * alpha;
        bobY += (targetY - bobY) * alpha;
    }

    public static float getBobX() {
        return bobX;
    }

    public static float getBobY() {
        return bobY;
    }

    public static void triggerHitConfirm() {
        hitConfirmUntilNs = System.nanoTime() + 140_000_000L;
    }

    public static float getHitConfirmAlpha() {
        long rem = hitConfirmUntilNs - System.nanoTime();
        return rem > 0L ? Math.min(1.0f, rem / 140_000_000.0f) : 0.0f;
    }

    public static void triggerPressPulse() {
        pressPulseUntilNs = System.nanoTime() + 110_000_000L;
    }

    public static float getPressPulseScale() {
        long rem = pressPulseUntilNs - System.nanoTime();
        if (rem <= 0L) return 1.0f;
        float t = rem / 110_000_000.0f;
        return 1.0f + 0.06f * (float) Math.sin(t * Math.PI);
    }

    private static float clamp(float v, float min, float max) {
        return v < min ? min : (v > max ? max : v);
    }
}
