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

        // Outer dark trim + primary border + subtle inner secondary frame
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
                // Free Fire angled esports corner brackets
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
                // Corner gems
                gg.fill(x - 1, y - 1, x + 3, y + 3, c2);
                gg.fill(x + w - 3, y - 1, x + w + 1, y + 3, c2);
                gg.fill(x - 1, y + h - 3, x + 3, y + h + 1, c2);
                gg.fill(x + w - 3, y + h - 3, x + w + 1, y + h + 1, c2);
            }
            case SAKURA_PASTEL -> {
                // Petal corner dots
                gg.fill(x + 1, y + 1, x + 4, y + 4, c2);
                gg.fill(x + w - 4, y + 1, x + w - 1, y + 4, c2);
                gg.fill(x + 1, y + h - 4, x + 4, y + h - 1, c2);
                gg.fill(x + w - 4, y + h - 4, x + w - 1, y + h - 1, c2);
            }
            default -> {
                // Minimal corner ticks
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

    public static void drawThemedHotbar(GuiGraphics gg, int centerX, int bottomY, int selectedSlot, boolean hasOffhand, boolean offhandLeft, UiTheme theme, float opacity) {
        if (!theme.isCustom()) return;
        int x = centerX - 91;
        int y = bottomY - 22;
        int w = 182;
        int h = 22;

        gg.fillGradient(x, y, x + w, y + h, withAlpha(theme.panelBg, opacity), withAlpha(theme.panelInner, opacity));
        drawRectOutline(gg, x - 1, y - 1, w + 2, h + 2, withAlpha(0xFF04070D, opacity));
        drawRectOutline(gg, x, y, w, h, withAlpha(theme.borderPrimary, opacity));

        // Slot dividers
        int divCol = replaceAlpha(theme.slotBorder, Math.round(180 * opacity));
        for (int i = 1; i < 9; i++) {
            int sx = x + 1 + i * 20;
            gg.fill(sx, y + 2, sx + 1, y + h - 2, divCol);
        }

        // Active selected slot frame
        int selX = x + selectedSlot * 20;
        int glowCol = withAlpha(theme.activeSlotGlow, opacity);
        gg.fill(selX - 1, y - 1, selX + 23, y + 23, replaceAlpha(theme.activeSlotGlow, Math.round(45 * opacity)));
        drawRectOutline(gg, selX - 1, y - 1, 24, 24, glowCol);
        drawRectOutline(gg, selX, y, 22, 22, withAlpha(theme.borderPrimary, opacity));

        // Offhand slot frame if visible
        if (hasOffhand) {
            int ox = offhandLeft ? (x - 29) : (x + 189);
            gg.fill(ox, y, ox + 22, y + 22, withAlpha(theme.panelBg, opacity));
            drawRectOutline(gg, ox, y, 22, 22, withAlpha(theme.borderPrimary, opacity));
        }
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

    public static void drawVirtualHudButton(
        GuiGraphics gg, Font font, HudElementId id,
        float centerX, float centerY, float scale, float opacity,
        boolean pressed, boolean selectedInEditor, UiTheme theme
    ) {
        int r = Math.max(10, Math.round((Math.max(id.baseWidth, id.baseHeight) / 2f) * scale));
        int cx = Math.round(centerX);
        int cy = Math.round(centerY);

        int bgCol = pressed ? theme.borderSecondary : theme.panelBg;
        int ringCol = selectedInEditor ? 0xFFFFEA00 : (pressed ? 0xFFFFFFFF : theme.borderPrimary);
        int fillAlpha = Math.round((pressed ? 235 : 195) * opacity);
        int ringAlpha = Math.round(250 * opacity);

        drawFilledCircle(gg, cx, cy, r, replaceAlpha(bgCol, fillAlpha));
        drawCircleRing(gg, cx, cy, r, Math.max(1, Math.round(1.5f * scale)), replaceAlpha(ringCol, ringAlpha));

        if (id == HudElementId.BTN_ATTACK) {
            drawCircleRing(gg, cx, cy, Math.max(4, r - 4), 1, replaceAlpha(theme.borderSecondary, ringAlpha));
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
                drawCircleRing(gg, cx, cy, 6, 1, accent);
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

    public static void drawFilledCircle(GuiGraphics gg, int cx, int cy, int r, int color) {
        int r2 = r * r;
        for (int dy = -r; dy <= r; dy++) {
            int dxMax = (int) Math.floor(Math.sqrt(r2 - dy * dy));
            gg.fill(cx - dxMax, cy + dy, cx + dxMax + 1, cy + dy + 1, color);
        }
    }

    public static void drawCircleRing(GuiGraphics gg, int cx, int cy, int r, int thickness, int color) {
        int outer2 = r * r;
        int inner = Math.max(0, r - thickness);
        int inner2 = inner * inner;
        for (int dy = -r; dy <= r; dy++) {
            int y = cy + dy;
            for (int dx = -r; dx <= r; dx++) {
                int d2 = dx * dx + dy * dy;
                if (d2 <= outer2 && d2 >= inner2) {
                    gg.fill(cx + dx, y, cx + dx + 1, y + 1, color);
                }
            }
        }
    }
}
