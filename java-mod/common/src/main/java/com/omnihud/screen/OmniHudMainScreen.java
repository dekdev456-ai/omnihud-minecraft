package com.omnihud.screen;

import com.omnihud.config.HudPreset;
import com.omnihud.config.OmniHudConfig;
import com.omnihud.theme.ThemeRenderer;
import com.omnihud.theme.UiTheme;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractSliderButton;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

import java.util.EnumMap;
import java.util.Map;

public class OmniHudMainScreen extends Screen {
    private final Screen parent;
    private final OmniHudConfig cfg = OmniHudConfig.get();
    private final Map<UiTheme, Button> themeButtons = new EnumMap<>(UiTheme.class);

    private int panelX, panelY, panelW, panelH;
    private int previewX, previewY, previewW, previewH;

    public OmniHudMainScreen(Screen parent) {
        super(Component.literal("OmniHUD Studio"));
        this.parent = parent;
    }

    @Override
    protected void init() {
        this.clearWidgets();
        this.themeButtons.clear();

        this.panelW = Math.min(540, this.width - 20);
        this.panelH = Math.min(340, this.height - 20);
        this.panelX = (this.width - this.panelW) / 2;
        this.panelY = (this.height - this.panelH) / 2;

        int leftX = this.panelX + 14;
        int leftW = Math.min(265, (this.panelW - 36) / 2 + 20);
        int rightX = leftX + leftW + 12;
        int rightW = (this.panelX + this.panelW - 14) - rightX;

        this.previewX = rightX;
        this.previewY = this.panelY + 34;
        this.previewW = rightW;
        this.previewH = Math.max(128, this.panelH - 138);

        // Theme cards (2 columns x 3 rows)
        int cardW = (leftW - 6) / 2;
        int cardH = 24;
        int startY = this.panelY + 46;
        UiTheme[] themes = UiTheme.values();
        for (int i = 0; i < themes.length; i++) {
            UiTheme t = themes[i];
            int col = i % 2;
            int row = i / 2;
            int bx = leftX + col * (cardW + 6);
            int by = startY + row * (cardH + 5);
            Button btn = Button.builder(Component.literal(formatThemeLabel(t)), b -> {
                cfg.theme = t;
                cfg.save();
                refreshLabels();
            }).bounds(bx, by, cardW, cardH).build();
            themeButtons.put(t, btn);
            this.addRenderableWidget(btn);
        }

        // Global styling toggles under theme grid
        int optY = startY + 3 * (cardH + 5) + 10;
        int halfW = (leftW - 6) / 2;

        this.addRenderableWidget(Button.builder(
            Component.literal("กล่อง/โต๊ะคราฟต์: " + onOff(cfg.themeContainers)),
            b -> {
                cfg.themeContainers = !cfg.themeContainers;
                cfg.save();
                b.setMessage(Component.literal("กล่อง/โต๊ะคราฟต์: " + onOff(cfg.themeContainers)));
            }
        ).bounds(leftX, optY, halfW, 20).build());

        this.addRenderableWidget(Button.builder(
            Component.literal("แถบ Hotbar: " + onOff(cfg.themeHotbar)),
            b -> {
                cfg.themeHotbar = !cfg.themeHotbar;
                cfg.save();
                b.setMessage(Component.literal("แถบ Hotbar: " + onOff(cfg.themeHotbar)));
            }
        ).bounds(leftX + halfW + 6, optY, halfW, 20).build());

        this.addRenderableWidget(Button.builder(
            Component.literal("ปุ่มทั้งเกม: " + onOff(cfg.themeButtons)),
            b -> {
                cfg.themeButtons = !cfg.themeButtons;
                cfg.save();
                b.setMessage(Component.literal("ปุ่มทั้งเกม: " + onOff(cfg.themeButtons)));
            }
        ).bounds(leftX, optY + 24, halfW, 20).build());

        this.addRenderableWidget(Button.builder(
            Component.literal("แสงขอบ/Glow: " + onOff(cfg.glowEffects)),
            b -> {
                cfg.glowEffects = !cfg.glowEffects;
                cfg.save();
                b.setMessage(Component.literal("แสงขอบ/Glow: " + onOff(cfg.glowEffects)));
            }
        ).bounds(leftX + halfW + 6, optY + 24, halfW, 20).build());

        this.addRenderableWidget(Button.builder(
            Component.literal("เป้าเล็ง: " + cfg.crosshairStyle.label),
            b -> {
                cfg.crosshairStyle = cfg.crosshairStyle.next();
                cfg.save();
                b.setMessage(Component.literal("เป้าเล็ง: " + cfg.crosshairStyle.label));
            }
        ).bounds(leftX, optY + 48, leftW, 20).build());

        this.addRenderableWidget(Button.builder(
            Component.literal("ปุ่ม ⚙ บนกระเป๋า: " + onOff(cfg.showContainerGearButton)),
            b -> {
                cfg.showContainerGearButton = !cfg.showContainerGearButton;
                cfg.save();
                b.setMessage(Component.literal("ปุ่ม ⚙ บนกระเป๋า: " + onOff(cfg.showContainerGearButton)));
            }
        ).bounds(leftX, optY + 72, leftW, 20).build());

        this.addRenderableWidget(new OpacitySlider(leftX, optY + 96, leftW, 20, cfg.panelOpacity));

        // Right column: HUD Editor CTA + YouTube Music + Quick Preset + Save/Reset
        int ctaY = this.previewY + this.previewH + 6;
        this.addRenderableWidget(Button.builder(
            Component.literal("🎯 ปรับตำแหน่งปุ่ม & HUD แบบ Free Fire"),
            b -> this.minecraft.setScreen(new FreeFireHudEditorScreen(this))
        ).bounds(rightX, ctaY, rightW, 20).build());

        this.addRenderableWidget(Button.builder(
            Component.literal("🎵 เปิดเพลง YouTube (เต็มเพลง)"),
            b -> this.minecraft.setScreen(new YouTubeMusicScreen(this))
        ).bounds(rightX, ctaY + 23, rightW, 20).build());

        this.addRenderableWidget(Button.builder(
            Component.literal("โหมด: " + cfg.activePreset.label),
            b -> {
                HudPreset[] presets = HudPreset.values();
                HudPreset next = presets[(cfg.activePreset.ordinal() + 1) % presets.length];
                cfg.applyPreset(next);
                b.setMessage(Component.literal("โหมด: " + cfg.activePreset.label));
            }
        ).bounds(rightX, ctaY + 46, rightW, 18).build());

        int btnBottomW = (rightW - 6) / 2;
        this.addRenderableWidget(Button.builder(
            Component.literal("↺ รีเซ็ตทั้งหมด"),
            b -> {
                cfg.theme = UiTheme.CYBER_NEON;
                cfg.panelOpacity = 0.92f;
                cfg.themeContainers = true;
                cfg.themeHotbar = true;
                cfg.themeButtons = true;
                cfg.glowEffects = true;
                cfg.applyPreset(HudPreset.PC_ESPORTS);
                this.init();
            }
        ).bounds(rightX, ctaY + 67, btnBottomW, 18).build());

        this.addRenderableWidget(Button.builder(
            Component.literal("💾 บันทึก & ปิด"),
            b -> {
                cfg.save();
                this.onClose();
            }
        ).bounds(rightX + btnBottomW + 6, ctaY + 67, btnBottomW, 18).build());
    }

    private String formatThemeLabel(UiTheme t) {
        return (cfg.theme == t ? "★ " : "") + t.title;
    }

    private void refreshLabels() {
        for (Map.Entry<UiTheme, Button> e : themeButtons.entrySet()) {
            e.getValue().setMessage(Component.literal(formatThemeLabel(e.getKey())));
        }
    }

    private static String onOff(boolean v) {
        return v ? "เปิด" : "ปิด";
    }

    @Override
    public void render(GuiGraphics gg, int mouseX, int mouseY, float partialTick) {
        this.renderBackground(gg, mouseX, mouseY, partialTick);
        UiTheme t = cfg.theme;

        ThemeRenderer.drawThemedPanel(gg, panelX, panelY, panelW, panelH, t, cfg.panelOpacity, cfg.glowEffects);

        // Header bar
        gg.drawString(this.font, "⚙ OmniHUD Studio — ปรับแต่งธีมทั้งเกม & HUD แบบ Free Fire", panelX + 14, panelY + 11, t.textAccent, true);
        gg.drawString(this.font, "เลือกธีม (มีผลกับ Hotbar, กระเป๋า, โต๊ะคราฟต์, กล่อง, ปุ่ม):", panelX + 14, panelY + 32, t.textPrimary, false);

        // Live Preview Panel
        ThemeRenderer.drawThemedPanel(gg, previewX, previewY, previewW, previewH, t, cfg.panelOpacity, false);
        gg.drawCenteredString(this.font, "ตัวอย่าง Live Preview: " + t.title, previewX + previewW / 2, previewY + 7, t.textAccent);

        // Miniature 3x3 Crafting Table preview
        int craftX = previewX + 16;
        int craftY = previewY + 24;
        for (int r = 0; r < 3; r++) {
            for (int c = 0; c < 3; c++) {
                ThemeRenderer.drawThemedSlot(gg, craftX + c * 18, craftY + r * 18, t);
            }
        }
        // Arrow + Output slot
        int arrowX = craftX + 60;
        int arrowY = craftY + 23;
        gg.fill(arrowX, arrowY, arrowX + 16, arrowY + 3, t.borderPrimary);
        gg.fill(arrowX + 12, arrowY - 3, arrowX + 15, arrowY + 6, t.borderPrimary);
        ThemeRenderer.drawThemedSlot(gg, arrowX + 24, craftY + 18, t);
        ThemeRenderer.drawSlotHover(gg, arrowX + 24, craftY + 18, t);

        // Miniature Hotbar preview inside preview panel
        int hbW = 9 * 16 + 4;
        int hbX = previewX + (previewW - hbW) / 2;
        int hbY = previewY + previewH - 28;
        gg.fill(hbX, hbY, hbX + hbW, hbY + 20, ThemeRenderer.withAlpha(t.panelBg, cfg.panelOpacity));
        ThemeRenderer.drawRectOutline(gg, hbX, hbY, hbW, 20, t.borderPrimary);
        for (int s = 0; s < 9; s++) {
            int sx = hbX + 2 + s * 16;
            ThemeRenderer.drawRectOutline(gg, sx, hbY + 2, 16, 16, s == 2 ? t.activeSlotGlow : t.slotBorder);
        }

        // Theme palette swatches next to crafting preview
        int swX = arrowX + 54;
        if (swX + 36 < previewX + previewW) {
            gg.drawString(this.font, "สีหลัก", swX, craftY + 2, t.textPrimary, false);
            gg.fill(swX, craftY + 13, swX + 16, craftY + 25, t.borderPrimary);
            gg.fill(swX + 20, craftY + 13, swX + 36, craftY + 25, t.borderSecondary);
            gg.fill(swX, craftY + 29, swX + 36, craftY + 41, t.panelInner);
            ThemeRenderer.drawRectOutline(gg, swX, craftY + 29, 36, 12, t.slotBorder);
        }

        super.render(gg, mouseX, mouseY, partialTick);
    }

    @Override
    public void onClose() {
        cfg.save();
        this.minecraft.setScreen(parent);
    }

    private class OpacitySlider extends AbstractSliderButton {
        public OpacitySlider(int x, int y, int width, int height, float currentOpacity) {
            super(x, y, width, height, Component.empty(), (currentOpacity - 0.35) / 0.65);
            this.updateMessage();
        }

        @Override
        protected void updateMessage() {
            int pct = Math.round((0.35f + (float) this.value * 0.65f) * 100f);
            this.setMessage(Component.literal("ความเข้มพื้นหลัง UI: " + pct + "%"));
        }

        @Override
        protected void applyValue() {
            cfg.panelOpacity = 0.35f + (float) this.value * 0.65f;
            cfg.save();
        }
    }
}
