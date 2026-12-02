package com.omnihud.hud;

import com.mojang.blaze3d.systems.RenderSystem;
import com.omnihud.audio.YouTubeAudioPlayer;
import com.omnihud.config.CrosshairStyle;
import com.omnihud.config.ElementTransform;
import com.omnihud.config.HudElementId;
import com.omnihud.config.OmniHudConfig;
import com.omnihud.input.VirtualButtonManager;
import com.omnihud.screen.HudLayoutEditorScreen;
import com.omnihud.theme.ThemeRenderer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;

public final class HudTransformHelper {
    private static int activeMask = 0;

    private HudTransformHelper() {}

    public static float getElementPivotX(HudElementId id, int screenW) {
        return switch (id) {
            case HEALTH, ARMOR -> screenW / 2f - 50f;
            case HUNGER -> screenW / 2f + 50f;
            case EFFECTS -> screenW - 28f;
            case HUD_MUSIC -> 84f;
            case HOTBAR, XP_BAR, CROSSHAIR -> screenW / 2f;
            default -> OmniHudConfig.get().getTransform(id).offsetX * screenW;
        };
    }

    public static float getElementPivotY(HudElementId id, int screenH) {
        return switch (id) {
            case HOTBAR -> screenH - 11f;
            case HEALTH, HUNGER -> screenH - 39f;
            case ARMOR -> screenH - 49f;
            case XP_BAR -> screenH - 29f;
            case CROSSHAIR -> screenH / 2f;
            case EFFECTS -> 16f;
            case HUD_MUSIC -> 18f;
            default -> OmniHudConfig.get().getTransform(id).offsetY * screenH;
        };
    }

    // Kept for HUD Editor preview compatibility
    public static float[] getElementPivot(HudElementId id, int screenW, int screenH) {
        return new float[]{getElementPivotX(id, screenW), getElementPivotY(id, screenH)};
    }

    public static boolean shouldHideVanillaCrosshair() {
        OmniHudConfig cfg = OmniHudConfig.get();
        ElementTransform t = cfg.getTransform(HudElementId.CROSSHAIR);
        return !t.visible || cfg.crosshairStyle != CrosshairStyle.VANILLA;
    }

    public static boolean beginElement(GuiGraphics gg, HudElementId id) {
        OmniHudConfig cfg = OmniHudConfig.get();
        ElementTransform t = cfg.getTransform(id);
        if (!t.visible) {
            return false;
        }

        int screenW = gg.guiWidth();
        int screenH = gg.guiHeight();
        gg.pose().pushPose();
        activeMask |= (1 << id.ordinal());

        float tx = t.offsetX * screenW;
        float ty = t.offsetY * screenH;
        if (cfg.smoothMotionEffects && id != HudElementId.CROSSHAIR) {
            if (id == HudElementId.HOTBAR) MotionHudHelper.tickFrame(Minecraft.getInstance());
            tx += MotionHudHelper.getBobX();
            ty += MotionHudHelper.getBobY();
        }
        if (tx != 0.0f || ty != 0.0f) {
            gg.pose().translate(tx, ty, 0.0f);
        }
        if (Math.abs(t.scale - 1.0f) > 0.001f) {
            float px = getElementPivotX(id, screenW);
            float py = getElementPivotY(id, screenH);
            gg.pose().translate(px, py, 0.0f);
            gg.pose().scale(t.scale, t.scale, 1.0f);
            gg.pose().translate(-px, -py, 0.0f);
        }

        if (t.opacity < 0.995f) {
            RenderSystem.enableBlend();
            RenderSystem.setShaderColor(1.0f, 1.0f, 1.0f, t.opacity);
        }
        return true;
    }

    public static void endIfActive(GuiGraphics gg, HudElementId id) {
        int bit = 1 << id.ordinal();
        if ((activeMask & bit) != 0) {
            activeMask &= ~bit;
            endElement(gg, id);
        }
    }

    public static void endElement(GuiGraphics gg, HudElementId id) {
        activeMask &= ~(1 << id.ordinal());
        OmniHudConfig cfg = OmniHudConfig.get();
        ElementTransform t = cfg.getTransform(id);

        if (t.opacity < 0.995f) {
            RenderSystem.setShaderColor(1.0f, 1.0f, 1.0f, 1.0f);
        }

        if (id == HudElementId.CROSSHAIR) {
            if (cfg.crosshairStyle != CrosshairStyle.VANILLA) {
                ThemeRenderer.drawCrosshair(gg, gg.guiWidth() / 2, gg.guiHeight() / 2, cfg.crosshairStyle, cfg.theme);
            }
            if (cfg.smoothMotionEffects) {
                float hitAlpha = MotionHudHelper.getHitConfirmAlpha();
                if (hitAlpha > 0.02f) {
                    int cx = gg.guiWidth() / 2;
                    int cy = gg.guiHeight() / 2;
                    int col = ThemeRenderer.replaceAlpha(0x38BDF8, Math.round(230 * hitAlpha));
                    gg.fill(cx - 5, cy - 5, cx - 2, cy - 4, col);
                    gg.fill(cx + 3, cy - 5, cx + 6, cy - 4, col);
                    gg.fill(cx - 5, cy + 4, cx - 2, cy + 5, col);
                    gg.fill(cx + 3, cy + 4, cx + 6, cy + 5, col);
                }
            }
        }

        gg.pose().popPose();
    }

    public static void renderOverlayButtons(GuiGraphics gg) {
        Minecraft mc = Minecraft.getInstance();
        if (mc.options.hideGui || mc.screen instanceof HudLayoutEditorScreen || mc.screen != null) {
            return;
        }

        OmniHudConfig cfg = OmniHudConfig.get();
        int screenW = gg.guiWidth();
        int screenH = gg.guiHeight();
        for (HudElementId id : HudElementId.TOUCH_BUTTONS) {
            ElementTransform t = cfg.getTransform(id);
            if (!t.visible) continue;
            float cx = t.offsetX * screenW;
            float cy = t.offsetY * screenH;
            boolean active = VirtualButtonManager.isButtonActive(id);
            ThemeRenderer.drawVirtualHudButton(gg, mc.font, id, cx, cy, t.scale, t.opacity, active, false, cfg.theme);
        }

        YouTubeAudioPlayer yt = YouTubeAudioPlayer.get();
        if (yt.getState() != YouTubeAudioPlayer.PlayState.IDLE) {
            ElementTransform mt = cfg.getTransform(HudElementId.HUD_MUSIC);
            if (mt.visible) {
                float px = getElementPivotX(HudElementId.HUD_MUSIC, screenW);
                float py = getElementPivotY(HudElementId.HUD_MUSIC, screenH);
                int w = Math.round(156 * mt.scale);
                int h = Math.round(20 * mt.scale);
                int x = Math.round(px + mt.offsetX * screenW - w / 2f);
                int y = Math.round(py + mt.offsetY * screenH - h / 2f);
                ThemeRenderer.drawThemedPanel(gg, x, y, w, h, cfg.theme, mt.opacity, cfg.glowEffects);
                String title = yt.getCurrentTitle();
                if (title.length() > 20) title = title.substring(0, 19) + "…";
                String prefix = yt.getState() == YouTubeAudioPlayer.PlayState.PAUSED ? "[II] " : "[Music] ";
                gg.drawString(mc.font, prefix + title, x + 6, y + Math.max(3, (h - 8) / 2), cfg.theme.textAccent, true);
            }
        }
    }
}
