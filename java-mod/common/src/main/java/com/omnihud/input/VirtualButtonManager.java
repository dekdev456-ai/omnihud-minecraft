package com.omnihud.input;

import com.mojang.blaze3d.platform.InputConstants;
import com.omnihud.config.ElementTransform;
import com.omnihud.config.HudElementId;
import com.omnihud.config.OmniHudConfig;
import com.omnihud.hud.MotionHudHelper;
import com.omnihud.screen.OmniHudMainScreen;
import com.omnihud.screen.YouTubeMusicScreen;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;

import java.util.EnumSet;
import java.util.Set;

public final class VirtualButtonManager {
    private static final Set<HudElementId> PRESSED = EnumSet.noneOf(HudElementId.class);
    private static boolean sneakToggled = false;
    private static boolean sprintToggled = false;

    private VirtualButtonManager() {}

    public static boolean isButtonActive(HudElementId id) {
        if (id == HudElementId.BTN_SNEAK && sneakToggled) return true;
        if (id == HudElementId.BTN_SPRINT && sprintToggled) return true;
        return PRESSED.contains(id);
    }

    public static boolean handleMouseEvent(Minecraft mc, double guiMouseX, double guiMouseY, int mouseButton, int action) {
        if (mc == null || mc.player == null || mc.screen != null || mouseButton != 0) {
            return false;
        }
        // Only intercept virtual HUD buttons when cursor is visible (mobile touch-cursor or unlocked pointer)
        if (mc.mouseHandler.isMouseGrabbed()) {
            return false;
        }

        if (action == InputConstants.RELEASE) {
            if (PRESSED.isEmpty()) return false;
            for (HudElementId id : PRESSED) {
                applyHoldState(mc, id, false);
            }
            PRESSED.clear();
            return true;
        }

        if (action == InputConstants.PRESS) {
            HudElementId hit = hitTest(mc, guiMouseX, guiMouseY);
            if (hit == null) return false;
            triggerPress(mc, hit);
            return true;
        }
        return false;
    }

    public static HudElementId hitTest(Minecraft mc, double guiX, double guiY) {
        int w = mc.getWindow().getGuiScaledWidth();
        int h = mc.getWindow().getGuiScaledHeight();
        OmniHudConfig cfg = OmniHudConfig.get();
        for (HudElementId id : HudElementId.TOUCH_BUTTONS) {
            ElementTransform t = cfg.getTransform(id);
            if (!t.visible) continue;
            double cx = t.offsetX * w;
            double cy = t.offsetY * h;
            double radius = (Math.max(id.baseWidth, id.baseHeight) / 2.0) * t.scale + 3.0;
            double dx = guiX - cx;
            double dy = guiY - cy;
            if (dx * dx + dy * dy <= radius * radius) {
                return id;
            }
        }
        return null;
    }

    private static void triggerPress(Minecraft mc, HudElementId id) {
        OmniHudConfig cfg = OmniHudConfig.get();
        if (cfg.smoothMotionEffects) MotionHudHelper.triggerPressPulse();
        ElementTransform t = cfg.getTransform(id);

        switch (id) {
            case BTN_SETTINGS -> {
                releaseAll(mc);
                mc.setScreen(new OmniHudMainScreen(mc.screen));
            }
            case BTN_MUSIC -> {
                releaseAll(mc);
                mc.setScreen(new YouTubeMusicScreen(mc.screen));
            }
            case BTN_INVENTORY -> {
                releaseAll(mc);
                clickKey(mc.options.keyInventory);
            }
            case BTN_OFFHAND -> clickKey(mc.options.keySwapOffhand);
            case BTN_DROP -> {
                if (mc.player != null) {
                    mc.player.drop(false);
                }
            }
            case BTN_SNEAK -> {
                if (t.toggleMode) {
                    sneakToggled = !sneakToggled;
                    mc.options.keyShift.setDown(sneakToggled);
                } else {
                    PRESSED.add(id);
                    applyHoldState(mc, id, true);
                }
            }
            case BTN_SPRINT -> {
                if (t.toggleMode) {
                    sprintToggled = !sprintToggled;
                    mc.options.keySprint.setDown(sprintToggled);
                } else {
                    PRESSED.add(id);
                    applyHoldState(mc, id, true);
                }
            }
            default -> {
                PRESSED.add(id);
                applyHoldState(mc, id, true);
            }
        }
    }

    private static void applyHoldState(Minecraft mc, HudElementId id, boolean down) {
        switch (id) {
            case BTN_ATTACK -> {
                mc.options.keyAttack.setDown(down);
                if (down) clickKey(mc.options.keyAttack);
            }
            case BTN_USE -> {
                mc.options.keyUse.setDown(down);
                if (down) clickKey(mc.options.keyUse);
            }
            case BTN_JUMP -> mc.options.keyJump.setDown(down);
            case BTN_SNEAK -> mc.options.keyShift.setDown(down);
            case BTN_SPRINT -> mc.options.keySprint.setDown(down);
            case BTN_DPAD -> mc.options.keyUp.setDown(down);
            default -> {}
        }
    }

    private static void clickKey(KeyMapping mapping) {
        InputConstants.Key key = mapping.getDefaultKey();
        KeyMapping.click(key);
    }

    public static void releaseAll(Minecraft mc) {
        if (mc == null || mc.options == null) return;
        if (!PRESSED.isEmpty()) {
            for (HudElementId id : PRESSED) {
                applyHoldState(mc, id, false);
            }
            PRESSED.clear();
        }
        if (sneakToggled) {
            sneakToggled = false;
            mc.options.keyShift.setDown(false);
        }
        if (sprintToggled) {
            sprintToggled = false;
            mc.options.keySprint.setDown(false);
        }
    }
}
