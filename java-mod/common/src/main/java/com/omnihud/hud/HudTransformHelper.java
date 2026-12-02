package com.omnihud.hud;

import com.mojang.blaze3d.systems.RenderSystem;
import com.omnihud.audio.YouTubeAudioPlayer;
import com.omnihud.config.CrosshairStyle;
import com.omnihud.config.ElementTransform;
import com.omnihud.config.HudElementId;
import com.omnihud.config.OmniHudConfig;
import com.omnihud.input.VirtualButtonManager;
import com.omnihud.screen.FreeFireHudEditorScreen;
import com.omnihud.theme.ThemeRenderer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.world.entity.HumanoidArm;
import net.minecraft.world.entity.player.Player;

import java.util.EnumSet;

public final class HudTransformHelper {
    private static final ThreadLocal<EnumSet<HudElementId>> ACTIVE_ELEMENTS =
        ThreadLocal.withInitial(() -> EnumSet.noneOf(HudElementId.class));

    private HudTransformHelper() {}

    public static float[] getElementPivot(HudElementId id, int screenW, int screenH) {
        return switch (id) {
            case HOTBAR -> new float[]{screenW / 2f, screenH - 11f};
            case HEALTH -> new float[]{screenW / 2f - 50f, screenH - 39f};
            case ARMOR -> new float[]{screenW / 2f - 50f, screenH - 49f};
            case HUNGER -> new float[]{screenW / 2f + 50f, screenH - 39f};
            case XP_BAR -> new float[]{screenW / 2f, screenH - 29f};
            case CROSSHAIR -> new float[]{screenW / 2f, screenH / 2f};
            case EFFECTS -> new float[]{screenW - 28f, 16f};
            case HUD_MUSIC -> new float[]{84f, 18f};
            default -> {
                ElementTransform t = OmniHudConfig.get().getTransform(id);
                yield new float[]{t.offsetX * screenW, t.offsetY * screenH};
            }
        };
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
        ACTIVE_ELEMENTS.get().add(id);

        gg.pose().translate(t.offsetX * screenW, t.offsetY * screenH, 0.0f);
        if (Math.abs(t.scale - 1.0f) > 0.001f) {
            float[] pivot = getElementPivot(id, screenW, screenH);
            gg.pose().translate(pivot[0], pivot[1], 0.0f);
            gg.pose().scale(t.scale, t.scale, 1.0f);
            gg.pose().translate(-pivot[0], -pivot[1], 0.0f);
        }

        RenderSystem.enableBlend();
        if (id == HudElementId.HOTBAR && cfg.themeHotbar && cfg.theme.isCustom()) {
            RenderSystem.setShaderColor(cfg.theme.tintR, cfg.theme.tintG, cfg.theme.tintB, t.opacity);
        } else {
            RenderSystem.setShaderColor(1.0f, 1.0f, 1.0f, t.opacity);
        }
        return true;
    }

    public static void endIfActive(GuiGraphics gg, HudElementId id) {
        if (ACTIVE_ELEMENTS.get().remove(id)) {
            endElement(gg, id);
        }
    }

    public static void endElement(GuiGraphics gg, HudElementId id) {
        ACTIVE_ELEMENTS.get().remove(id);
        OmniHudConfig cfg = OmniHudConfig.get();
        ElementTransform t = cfg.getTransform(id);

        RenderSystem.setShaderColor(1.0f, 1.0f, 1.0f, 1.0f);

        if (id == HudElementId.HOTBAR && cfg.themeHotbar && cfg.theme.isCustom()) {
            Minecraft mc = Minecraft.getInstance();
            Player player = mc.player;
            if (player != null) {
                int centerX = gg.guiWidth() / 2;
                int bottomY = gg.guiHeight();
                int x = centerX - 91;
                int y = bottomY - 22;
                int selected = player.getInventory().selected;
                ThemeRenderer.drawRectOutline(gg, x - 1, y - 1, 184, 24, ThemeRenderer.withAlpha(cfg.theme.borderPrimary, t.opacity));
                int selX = x + selected * 20;
                ThemeRenderer.drawRectOutline(gg, selX - 1, y - 1, 24, 24, ThemeRenderer.withAlpha(cfg.theme.activeSlotGlow, t.opacity));

                if (!player.getOffhandItem().isEmpty()) {
                    boolean left = player.getMainArm() == HumanoidArm.RIGHT;
                    int ox = left ? (x - 29) : (x + 189);
                    ThemeRenderer.drawRectOutline(gg, ox, y, 22, 22, ThemeRenderer.withAlpha(cfg.theme.borderPrimary, t.opacity));
                }
            }
        } else if (id == HudElementId.CROSSHAIR && cfg.crosshairStyle != CrosshairStyle.VANILLA) {
            ThemeRenderer.drawCrosshair(gg, gg.guiWidth() / 2, gg.guiHeight() / 2, cfg.crosshairStyle, cfg.theme);
        }

        gg.pose().popPose();
    }

    public static void renderOverlayButtons(GuiGraphics gg) {
        Minecraft mc = Minecraft.getInstance();
        if (mc.options.hideGui || mc.screen instanceof FreeFireHudEditorScreen) {
            return;
        }
        if (mc.screen != null) {
            return;
        }

        OmniHudConfig cfg = OmniHudConfig.get();
        int screenW = gg.guiWidth();
        int screenH = gg.guiHeight();
        for (HudElementId id : HudElementId.values()) {
            if (id.nativeBar) continue;
            ElementTransform t = cfg.getTransform(id);
            if (!t.visible) continue;
            float cx = t.offsetX * screenW;
            float cy = t.offsetY * screenH;
            boolean active = VirtualButtonManager.isButtonActive(id);
            ThemeRenderer.drawVirtualHudButton(gg, mc.font, id, cx, cy, t.scale, t.opacity, active, false, cfg.theme);
        }

        // Render Now-Playing YouTube HUD Banner when music is active
        YouTubeAudioPlayer yt = YouTubeAudioPlayer.get();
        if (yt.getState() != YouTubeAudioPlayer.PlayState.IDLE) {
            ElementTransform mt = cfg.getTransform(HudElementId.HUD_MUSIC);
            if (mt.visible) {
                float[] pivot = getElementPivot(HudElementId.HUD_MUSIC, screenW, screenH);
                int w = Math.round(156 * mt.scale);
                int h = Math.round(20 * mt.scale);
                int x = Math.round(pivot[0] + mt.offsetX * screenW - w / 2f);
                int y = Math.round(pivot[1] + mt.offsetY * screenH - h / 2f);
                ThemeRenderer.drawThemedPanel(gg, x, y, w, h, cfg.theme, mt.opacity, cfg.glowEffects);
                String title = yt.getCurrentTitle();
                if (title.length() > 20) title = title.substring(0, 19) + "…";
                String prefix = yt.getState() == YouTubeAudioPlayer.PlayState.PAUSED ? "⏸ " : "🎵 ";
                gg.drawString(mc.font, prefix + title, x + 6, y + Math.max(3, (h - 8) / 2), cfg.theme.textAccent, false);
            }
        }
    }
}
