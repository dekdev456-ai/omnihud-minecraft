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

    public static void drawThemedPanel(GuiGraphics gg, int x, int y, int w, int h, UiTheme theme, float alpha, boolean glow) {
        if (!theme.isCustom()) {
            gg.fill(x, y, x + w, y + h, withAlpha(0xFFC6C6C6, alpha));
            drawRectOutline(gg, x, y, w, h, withAlpha(0xFF222222, alpha));
            return;
        }

        if (glow) {
            gg.fill(x - 2, y - 2, x + w + 2, y + h + 2, replaceAlpha(theme.borderPrimary, Math.round(45 * alpha)));
        }

        int bgTop = withAlpha(theme.panelBg, alpha);
        int bgBot = withAlpha(theme.panelInner, alpha);
        gg.fillGradient(x, y, x + w, y + h, bgTop, bgBot);

        drawRectOutline(gg, x - 1, y - 1, w + 2, h + 2, withAlpha(0xFF04070D, alpha));
        drawRectOutline(gg, x, y, w, h, withAlpha(theme.borderPrimary, alpha));
        if (w > 8 && h > 8) {
            drawRectOutline(gg, x + 2, y + 2, w - 4, h - 4, replaceAlpha(theme.borderSecondary, Math.round(115 * alpha)));
        }

        drawCornerOrnaments(gg, x, y, w, h, theme, alpha);
    }

    private static void drawCornerOrnaments(GuiGraphics gg, int x, int y, int w, int h, UiTheme theme, float alpha) {
        int c2 = withAlpha(theme.borderSecondary, alpha);
        int len = Math.min(10, Math.min(w, h) / 4);
        if (len < 3) return;

        switch (theme) {
            case CYBER_NEON, CRIMSON_FIRE -> {
                gg.fill(x - 1, y - 1, x + len, y + 1, c2);
                gg.fill(x - 1, y - 1, x + 1, y + len, c2);
                gg.fill(x + w - len, y - 1, x + w + 1, y + 1, c2);
                gg.fill(x + w - 1, y - 1, x + w + 1, y + len, c2);
                gg.fill(x - 1, y + h - 1, x + len, y + h + 1, c2);
                gg.fill(x - 1, y + h - len, x + 1, y + h + 1, c2);
                gg.fill(x + w - len, y + h - 1, x + w + 1, y + h + 1, c2);
                gg.fill(x + w - 1, y + h - len, x + w + 1, y + h + 1, c2);
            }
            case ROYAL_GOLD -> {
                gg.fill(x - 1, y - 1, x + 3, y + 3, c2);
                gg.fill(x + w - 3, y - 1, x + w + 1, y + 3, c2);
                gg.fill(x - 1, y + h - 3, x + 3, y + h + 1, c2);
                gg.fill(x + w - 3, y + h - 3, x + w + 1, y + h + 1, c2);
            }
            case SAKURA_PASTEL -> {
                gg.fill(x + 1, y + 1, x + 4, y + 4, c2);
                gg.fill(x + w - 4, y + 1, x + w - 1, y + 4, c2);
                gg.fill(x + 1, y + h - 4, x + 4, y + h - 1, c2);
                gg.fill(x + w - 4, y + h - 4, x + w - 1, y + h - 1, c2);
            }
            default -> {
                gg.fill(x, y, x + 4, y + 1, c2);
                gg.fill(x + w - 4, y, x + w, y + 1, c2);
            }
        }
    }

    public static void drawThemedSlot(GuiGraphics gg, int x, int y, UiTheme theme) {
        if (!theme.isCustom()) return;
        gg.fill(x - 1, y - 1, x + 17, y + 17, theme.slotBg);
        drawRectOutline(gg, x - 1, y - 1, 18, 18, theme.slotBorder);
    }

    public static void drawSlotHover(GuiGraphics gg, int x, int y, UiTheme theme) {
        if (!theme.isCustom()) return;
        gg.fill(x, y, x + 16, y + 16, theme.slotHover);
        drawRectOutline(gg, x, y, 16, 16, theme.borderPrimary);
    }

    public static void drawThemedButton(GuiGraphics gg, Font font, int x, int y, int w, int h, Component text, boolean hovered, boolean active, UiTheme theme) {
        int bg = !active ? replaceAlpha(theme.panelBg, 150) : (hovered ? theme.buttonHover : theme.buttonBg);
        int border = !active ? replaceAlpha(theme.slotBorder, 160) : (hovered ? theme.borderSecondary : theme.borderPrimary);

        gg.fillGradient(x, y, x + w, y + h, bg, theme.panelBg);
        drawRectOutline(gg, x, y, w, h, border);
        if (hovered && active && theme.isCustom()) {
            gg.fill(x + 2, y + 2, x + w - 2, y + 3, replaceAlpha(0xFFFFFF, 70));
        }

        int textCol = !active ? 0xFFA0A0A0 : (hovered ? theme.textAccent : theme.textPrimary);
        gg.drawCenteredString(font, text, x + w / 2, y + (h - 8) / 2, textCol);
    }

    /**
     * Zero-lag chamfered tactical button rendered with just ~7 rectangular fills (no pixel loops).
     */
    public static void drawVirtualHudButton(
        GuiGraphics gg, Font font, HudElementId id,
        float centerX, float centerY, float scale, float opacity,
        boolean pressed, boolean selectedInEditor, UiTheme theme
    ) {
        int r = Math.max(10, Math.round((Math.max(id.baseWidth, id.baseHeight) / 2f) * scale));
        int cx = Math.round(centerX);
        int cy = Math.round(centerY);
        int cut = Math.max(2, r / 4);

        int bgCol = replaceAlpha(pressed ? theme.borderSecondary : theme.panelBg, Math.round((pressed ? 235 : 190) * opacity));
        int ringCol = replaceAlpha(selectedInEditor ? 0xFFFFEA00 : (pressed ? 0xFFFFFFFF : theme.borderPrimary), Math.round(250 * opacity));

        // 3-rect octagonal fill
        gg.fill(cx - r + cut, cy - r, cx + r - cut, cy + r, bgCol);
        gg.fill(cx - r, cy - r + cut, cx - r + cut, cy + r - cut, bgCol);
        gg.fill(cx + r - cut, cy - r + cut, cx + r, cy + r - cut, bgCol);

        // Clean border frame
        gg.fill(cx - r + cut, cy - r, cx + r - cut, cy - r + 1, ringCol);
        gg.fill(cx - r + cut, cy + r - 1, cx + r - cut, cy + r, ringCol);
        gg.fill(cx - r, cy - r + cut, cx - r + 1, cy + r - cut, ringCol);
        gg.fill(cx + r - 1, cy - r + cut, cx + r, cy + r - cut, ringCol);

        if (id == HudElementId.BTN_ATTACK && r > 8) {
            drawRectOutline(gg, cx - r + 4, cy - r + 4, (r - 4) * 2, (r - 4) * 2, replaceAlpha(theme.borderSecondary, Math.round(230 * opacity)));
        }
        if (selectedInEditor) {
            drawRectOutline(gg, cx - r - 3, cy - r - 3, (r + 3) * 2, (r + 3) * 2, 0xFFFFEA00);
        }

        int textCol = replaceAlpha(pressed ? 0xFFFFFFFF : theme.textAccent, Math.round(255 * Math.min(1.0f, opacity + 0.1f)));
        gg.drawCenteredString(font, id.icon, cx, cy - 4, textCol);
    }

    public static void drawCrosshair(GuiGraphics gg, int cx, int cy, CrosshairStyle style, UiTheme theme) {
        if (style == CrosshairStyle.VANILLA) return;
        int accent = theme.isCustom() ? theme.borderPrimary : 0xFF00F0FF;
        switch (style) {
            case FF_RED_DOT -> {
                gg.fill(cx - 1, cy - 1, cx + 2, cy + 2, 0xFFFF2E3A);
                gg.fill(cx, cy - 6, cx + 1, cy - 3, 0xE6FFFFFF);
                gg.fill(cx, cy + 4, cx + 1, cy + 7, 0xE6FFFFFF);
                gg.fill(cx - 6, cy, cx - 3, cy + 1, 0xE6FFFFFF);
                gg.fill(cx + 4, cy, cx + 7, cy + 1, 0xE6FFFFFF);
            }
            case CYBER_CIRCLE -> {
                // Fast 4-segment bracket reticle
                gg.fill(cx - 4, cy - 6, cx + 5, cy - 5, accent);
                gg.fill(cx - 4, cy + 5, cx + 5, cy + 6, accent);
                gg.fill(cx - 6, cy - 4, cx - 5, cy + 5, accent);
                gg.fill(cx + 5, cy - 4, cx + 6, cy + 5, accent);
                gg.fill(cx - 1, cy - 1, cx + 2, cy + 2, theme.borderSecondary);
            }
            case PRO_CROSS -> {
                gg.fill(cx, cy - 7, cx + 1, cy - 2, accent);
                gg.fill(cx, cy + 3, cx + 1, cy + 8, accent);
                gg.fill(cx - 7, cy, cx - 2, cy + 1, accent);
                gg.fill(cx + 3, cy, cx + 8, cy + 1, accent);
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
