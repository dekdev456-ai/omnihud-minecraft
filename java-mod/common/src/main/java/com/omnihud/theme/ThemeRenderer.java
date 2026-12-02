package com.omnihud.theme;

import com.omnihud.config.CrosshairStyle;
import com.omnihud.config.HudElementId;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.network.chat.Component;

public final class ThemeRenderer {
    private ThemeRenderer() {}

    public static int withAlpha(int argb, float alpha) {
        int a = Math.max(0, Math.min(255, Math.round(((argb >>> 24) & 0xFF) * alpha)));
        return (a << 24) | (argb & 0x00FFFFFF);
    }

    public static int replaceAlpha(int rgbOrArgb, int alphaByte) {
        return ((alphaByte & 0xFF) << 24) | (rgbOrArgb & 0x00FFFFFF);
    }

    /**
     * Clean Sodium / Lunar matte card with subtle 1px bevel frame (no loud neon boxes).
     */
    public static void drawThemedPanel(GuiGraphics gg, int x, int y, int w, int h, UiTheme theme, float alpha, boolean glow) {
        if (!theme.isCustom()) {
            gg.fill(x, y, x + w, y + h, withAlpha(0xFFC6C6C6, alpha));
            drawRectOutline(gg, x, y, w, h, withAlpha(0xFF222222, alpha));
            return;
        }

        gg.fill(x, y, x + w, y + h, withAlpha(theme.panelBg, alpha));
        drawRectOutline(gg, x, y, w, h, withAlpha(0xFF0C0E13, alpha));
        if (w > 4 && h > 4) {
            drawRectOutline(gg, x + 1, y + 1, w - 2, h - 2, withAlpha(theme.borderSecondary, alpha));
        }
        if (glow) {
            gg.fill(x + 2, y + 1, x + w - 2, y + 2, replaceAlpha(theme.borderPrimary, Math.round(95 * alpha)));
        }
    }

    public static void drawThemedSlot(GuiGraphics gg, int x, int y, UiTheme theme) {
        if (!theme.isCustom()) return;
        gg.fill(x - 1, y - 1, x + 17, y + 17, theme.slotBg);
        gg.fill(x - 1, y - 1, x + 16, y, 0xFF0B0D12);
        gg.fill(x - 1, y - 1, x, y + 16, 0xFF0B0D12);
        gg.fill(x, y + 16, x + 17, y + 17, theme.slotBorder);
        gg.fill(x + 16, y, x + 17, y + 17, theme.slotBorder);
    }

    public static void drawSlotHover(GuiGraphics gg, int x, int y, UiTheme theme) {
        if (!theme.isCustom()) return;
        gg.fill(x, y, x + 16, y + 16, theme.slotHover);
        drawRectOutline(gg, x, y, 16, 16, theme.borderPrimary);
    }

    public static void drawThemedButton(GuiGraphics gg, Font font, int x, int y, int w, int h, Component text, boolean hovered, boolean active, UiTheme theme) {
        int bg = !active ? replaceAlpha(theme.panelInner, 150) : (hovered ? theme.buttonHover : theme.buttonBg);
        int border = !active ? replaceAlpha(theme.borderSecondary, 110) : (hovered ? theme.borderPrimary : theme.borderSecondary);

        gg.fill(x, y, x + w, y + h, bg);
        drawRectOutline(gg, x, y, w, h, 0xFF0B0D12);
        if (w > 4 && h > 4) {
            drawRectOutline(gg, x + 1, y + 1, w - 2, h - 2, border);
        }

        int textCol = !active ? 0xFF8892A0 : (hovered ? 0xFFFFFFFF : theme.textPrimary);
        gg.drawCenteredString(font, text, x + w / 2, y + (h - 8) / 2, textCol);
    }

    /**
     * Clean, subtle Lunar-style translucent glass pad (0 FPS impact).
     */
    public static void drawVirtualHudButton(
        GuiGraphics gg, Font font, HudElementId id,
        float centerX, float centerY, float scale, float opacity,
        boolean pressed, boolean selectedInEditor, UiTheme theme
    ) {
        int r = Math.max(10, Math.round((Math.max(id.baseWidth, id.baseHeight) / 2f) * scale));
        int cx = Math.round(centerX);
        int cy = Math.round(centerY);

        int bgCol = replaceAlpha(pressed ? theme.borderPrimary : 0xFF10131A, Math.round((pressed ? 170 : 120) * opacity));
        int rimCol = replaceAlpha(selectedInEditor ? 0xFF38BDF8 : (pressed ? 0xFFFFFFFF : 0xFFE2E8F0), Math.round((selectedInEditor ? 240 : 115) * opacity));

        gg.fill(cx - r, cy - r, cx + r, cy + r, bgCol);
        drawRectOutline(gg, cx - r, cy - r, r * 2, r * 2, rimCol);

        if (selectedInEditor) {
            drawRectOutline(gg, cx - r - 2, cy - r - 2, (r + 2) * 2, (r + 2) * 2, 0xFFFBBF24);
        }

        int textCol = replaceAlpha(pressed ? 0xFFFFFFFF : 0xFFF1F5F9, Math.round(255 * Math.min(1.0f, opacity + 0.1f)));
        gg.drawCenteredString(font, id.icon, cx, cy - 4, textCol);
    }

    public static void drawCrosshair(GuiGraphics gg, int cx, int cy, CrosshairStyle style, UiTheme theme) {
        if (style == CrosshairStyle.VANILLA) return;
        int accent = theme.isCustom() ? theme.borderPrimary : 0xFF38BDF8;
        switch (style) {
            case CLASSIC_PLUS -> {
                gg.fill(cx, cy - 6, cx + 1, cy + 7, 0xE8FFFFFF);
                gg.fill(cx - 6, cy, cx + 7, cy + 1, 0xE8FFFFFF);
            }
            case SMALL_CROSS -> {
                gg.fill(cx, cy - 5, cx + 1, cy - 1, accent);
                gg.fill(cx, cy + 2, cx + 1, cy + 6, accent);
                gg.fill(cx - 5, cy, cx - 1, cy + 1, accent);
                gg.fill(cx + 2, cy, cx + 6, cy + 1, accent);
                gg.fill(cx, cy, cx + 1, cy + 1, 0xFFFFFFFF);
            }
            case SQUARE_FRAME -> {
                gg.fill(cx - 4, cy - 6, cx + 5, cy - 5, accent);
                gg.fill(cx - 4, cy + 5, cx + 5, cy + 6, accent);
                gg.fill(cx - 6, cy - 4, cx - 5, cy + 5, accent);
                gg.fill(cx + 5, cy - 4, cx + 6, cy + 5, accent);
                gg.fill(cx, cy, cx + 1, cy + 1, 0xFFFFFFFF);
            }
            default -> {}
        }
    }

    public static void drawRectOutline(GuiGraphics gg, int x, int y, int w, int h, int color) {
        gg.fill(x, y, x + w, y + 1, color);
        gg.fill(x, y + h - 1, x + w, y + h, color);
        gg.fill(x, y, x + 1, y + h, color);
        gg.fill(x + w - 1, y, x + w, y + h, color);
    }
}
