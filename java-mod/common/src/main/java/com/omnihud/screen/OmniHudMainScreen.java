package com.omnihud.screen;

import com.omnihud.audio.YouTubeAudioPlayer;
import com.omnihud.config.HudPreset;
import com.omnihud.config.OmniHudConfig;
import com.omnihud.theme.ThemeRenderer;
import com.omnihud.theme.UiTheme;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractSliderButton;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.PauseScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import org.lwjgl.glfw.GLFW;

import java.util.List;

/**
 * Iris Shaders / Sodium style tabbed configuration portal.
 */
public class OmniHudMainScreen extends Screen {
    private static final int TAB_THEMES = 0;
    private static final int TAB_DISPLAY = 1;
    private static final int TAB_HUD = 2;
    private static final int TAB_MUSIC = 3;

    private final Screen parent;
    private final OmniHudConfig cfg = OmniHudConfig.get();
    private final YouTubeAudioPlayer player = YouTubeAudioPlayer.get();

    private int activeTab = TAB_THEMES;
    private EditBox musicUrlBox;
    private String savedUrlText = "";

    private int bodyTop, bodyBottom, bodyH;
    private int leftX, leftW, previewX, previewW;

    public OmniHudMainScreen(Screen parent) {
        super(Component.literal("OmniHUD Studio"));
        this.parent = parent;
    }

    @Override
    protected void init() {
        this.clearWidgets();

        // Top Iris/Sodium Header Bar (height = 28)
        int langW = 54;
        boolean showBrand = this.width >= 470;
        int brandSpace = showBrand ? 114 : 8;
        int availTabsW = this.width - brandSpace - langW - 20;
        int tabGap = 4;
        int tabW = Math.max(54, Math.min(104, (availTabsW - tabGap * 3) / 4));
        int totalTabsW = tabW * 4 + tabGap * 3;
        int tabStartX = showBrand ? brandSpace + Math.max(0, (availTabsW - totalTabsW) / 2) : 8;

        String[] tabNames = {
            cfg.tr("ธีม UI", "Themes"),
            cfg.tr("การแสดงผล", "Display"),
            cfg.tr("ปุ่ม & HUD", "HUD Layout"),
            cfg.tr("เพลง YouTube", "Music")
        };
        for (int i = 0; i < 4; i++) {
            final int tabIdx = i;
            String label = (activeTab == i ? "> " : "") + tabNames[i];
            this.addRenderableWidget(Button.builder(Component.literal(label), b -> {
                if (this.musicUrlBox != null) {
                    this.savedUrlText = this.musicUrlBox.getValue();
                }
                this.activeTab = tabIdx;
                this.init();
            }).bounds(tabStartX + i * (tabW + tabGap), 4, tabW, 20).build());
        }

        // Top-right Thai / EN instant toggle
        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.englishUi ? "Lang: EN" : "ภาษา: ไทย"),
            b -> {
                cfg.englishUi = !cfg.englishUi;
                cfg.save();
                this.init();
            }
        ).bounds(this.width - langW - 8, 4, langW, 20).build());

        // Body geometry (fits even compact 240px height)
        this.bodyTop = 34;
        this.bodyBottom = this.height - 32;
        this.bodyH = Math.max(120, this.bodyBottom - this.bodyTop);

        if (activeTab == TAB_THEMES) {
            initThemesTab();
        } else if (activeTab == TAB_DISPLAY) {
            initDisplayTab();
        } else if (activeTab == TAB_HUD) {
            initHudTab();
        } else {
            initMusicTab();
        }

        // Bottom Iris Footer Bar: [ Reset ] [ Apply ] [ Done ]
        int footBtnW = Math.min(108, (this.width - 36) / 3);
        int footTotalW = footBtnW * 3 + 12;
        int footX = (this.width - footTotalW) / 2;
        int footY = this.height - 24;

        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("รีเซ็ตค่า", "Reset")),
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
        ).bounds(footX, footY, footBtnW, 20).build());

        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("ใช้ค่าทันที", "Apply")),
            b -> cfg.save()
        ).bounds(footX + footBtnW + 6, footY, footBtnW, 20).build());

        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("เสร็จสิ้น (ESC)", "Done (ESC)")),
            b -> this.onClose()
        ).bounds(footX + (footBtnW + 6) * 2, footY, footBtnW, 20).build());
    }

    private void initThemesTab() {
        int margin = 12;
        this.leftX = margin;
        this.leftW = Math.min(235, Math.max(145, (this.width - margin * 3) / 2 - 10));
        this.previewX = this.leftX + this.leftW + 10;
        this.previewW = Math.max(120, this.width - this.previewX - margin);

        UiTheme[] themes = UiTheme.values();
        int rowH = Math.min(24, Math.max(18, (this.bodyH - 22) / themes.length - 3));
        int listY = this.bodyTop + 18;
        int swatchReserve = 24;

        for (int i = 0; i < themes.length; i++) {
            final UiTheme t = themes[i];
            int ry = listY + i * (rowH + 3);
            String label = (cfg.theme == t ? "* " : "  ") + t.title;
            this.addRenderableWidget(Button.builder(Component.literal(label), b -> {
                cfg.theme = t;
                cfg.save();
                this.init();
            }).bounds(this.leftX + swatchReserve, ry, this.leftW - swatchReserve - 4, rowH).build());
        }
    }

    private void initDisplayTab() {
        int colW = Math.min(360, this.width - 24);
        int cx = (this.width - colW) / 2;
        int rowH = this.bodyH >= 168 ? 20 : 18;
        int gap = this.bodyH >= 168 ? 3 : 2;
        int y = this.bodyTop + 4;

        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("ธีมกล่อง / โต๊ะคราฟต์ / กระเป๋า: ", "Container / Crafting Theme: ") + onOffColor(cfg.themeContainers)),
            b -> { cfg.themeContainers = !cfg.themeContainers; cfg.save(); this.init(); }
        ).bounds(cx, y, colW, rowH).build());

        y += rowH + gap;
        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("ธีมแถบช่องเก็บของ (Hotbar): ", "Hotbar Theme: ") + onOffColor(cfg.themeHotbar)),
            b -> { cfg.themeHotbar = !cfg.themeHotbar; cfg.save(); this.init(); }
        ).bounds(cx, y, colW, rowH).build());

        y += rowH + gap;
        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("ธีมปุ่มกดทั้งเกม: ", "Game Buttons Theme: ") + onOffColor(cfg.themeButtons)),
            b -> { cfg.themeButtons = !cfg.themeButtons; cfg.save(); this.init(); }
        ).bounds(cx, y, colW, rowH).build());

        y += rowH + gap;
        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("แสงขอบเมนู (Border Glow): ", "Border Glow Effect: ") + onOffColor(cfg.glowEffects)),
            b -> { cfg.glowEffects = !cfg.glowEffects; cfg.save(); this.init(); }
        ).bounds(cx, y, colW, rowH).build());

        y += rowH + gap;
        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("เป้าเล็ง (Crosshair): ", "Crosshair Style: ") + "§b" + cfg.crosshairStyle.getLabel(cfg.englishUi)),
            b -> { cfg.crosshairStyle = cfg.crosshairStyle.next(); cfg.save(); this.init(); }
        ).bounds(cx, y, colW, rowH).build());

        y += rowH + gap;
        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("ปุ่ม [HUD] มุมบนกระเป๋า: ", "Inventory Top [HUD] Button: ") + onOffColor(cfg.showContainerGearButton)),
            b -> { cfg.showContainerGearButton = !cfg.showContainerGearButton; cfg.save(); this.init(); }
        ).bounds(cx, y, colW, rowH).build());

        y += rowH + gap;
        this.addRenderableWidget(new OpacitySlider(cx, y, colW, rowH, cfg.panelOpacity));
    }

    private void initHudTab() {
        int colW = Math.min(390, this.width - 24);
        int cx = (this.width - colW) / 2;
        int y = this.bodyTop + 22;

        HudPreset[] presets = HudPreset.values();
        int cardW = (colW - 8) / 2;
        int cardH = 26;
        for (int i = 0; i < presets.length; i++) {
            final HudPreset p = presets[i];
            int col = i % 2;
            int row = i / 2;
            String label = (cfg.activePreset == p ? "* " : "") + p.getLabel(cfg.englishUi);
            this.addRenderableWidget(Button.builder(Component.literal(label), b -> {
                cfg.applyPreset(p);
                this.init();
            }).bounds(cx + col * (cardW + 8), y + row * (cardH + 6), cardW, cardH).build());
        }

        int ctaY = y + 2 * (cardH + 6) + 22;
        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr(">> เปิดหน้าลากย้ายปุ่ม & HUD แบบอิสระ <<", ">> Open Interactive HUD Drag Editor <<")),
            b -> {
                if (this.minecraft != null) {
                    this.minecraft.setScreen(new FreeFireHudEditorScreen(this));
                }
            }
        ).bounds(cx, ctaY, colW, 26).build());
    }

    private void initMusicTab() {
        int colW = Math.min(440, this.width - 24);
        int cx = (this.width - colW) / 2;
        int y = this.bodyTop + 4;

        String initText = !savedUrlText.isEmpty() ? savedUrlText : player.getCurrentUrl();
        this.musicUrlBox = new EditBox(this.font, cx, y, colW - 110, 20, Component.literal("YouTube URL"));
        this.musicUrlBox.setMaxLength(512);
        this.musicUrlBox.setHint(Component.literal("https://www.youtube.com/watch?v=..."));
        if (initText != null && !initText.isEmpty()) {
            this.musicUrlBox.setValue(initText);
        }
        this.addRenderableWidget(this.musicUrlBox);

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("วางลิงก์", "Paste")), b -> {
            if (this.minecraft != null) {
                String clip = this.minecraft.keyboardHandler.getClipboard();
                if (clip != null && !clip.isBlank()) {
                    this.musicUrlBox.setValue(clip.trim());
                    this.savedUrlText = clip.trim();
                }
            }
        }).bounds(cx + colW - 106, y, 52, 20).build());

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("บันทึก", "Save")), b -> {
            String url = this.musicUrlBox.getValue().trim();
            if (!url.isEmpty()) {
                this.savedUrlText = url;
                cfg.playlist.add(0, new OmniHudConfig.SavedTrack("YT: " + shortenUrl(url), url));
                if (cfg.playlist.size() > 8) cfg.playlist.remove(cfg.playlist.size() - 1);
                cfg.save();
                this.init();
            }
        }).bounds(cx + colW - 50, y, 50, 20).build());

        int ctrlY = y + 23;
        int bw = (colW - 12) / 4;
        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("> เล่นเพลง", "> Play")), b -> {
            String url = this.musicUrlBox.getValue().trim();
            if (url.isEmpty() && !cfg.playlist.isEmpty()) {
                url = cfg.playlist.get(0).url;
                this.musicUrlBox.setValue(url);
            }
            if (!url.isEmpty()) {
                this.savedUrlText = url;
                player.playUrl(url, null);
            }
        }).bounds(cx, ctrlY, bw, 20).build());

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("|| พัก/ต่อ", "|| Pause")), b -> player.togglePause())
            .bounds(cx + bw + 4, ctrlY, bw, 20).build());

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("[ ] หยุด", "Stop")), b -> player.stop())
            .bounds(cx + (bw + 4) * 2, ctrlY, bw, 20).build());

        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("ซ้ำ: ", "Loop: ") + onOffPlain(cfg.musicLoop)),
            b -> {
                cfg.musicLoop = !cfg.musicLoop;
                player.setLoop(cfg.musicLoop);
                cfg.save();
                b.setMessage(Component.literal(cfg.tr("ซ้ำ: ", "Loop: ") + onOffPlain(cfg.musicLoop)));
            }
        ).bounds(cx + (bw + 4) * 3, ctrlY, bw, 20).build());

        this.addRenderableWidget(new VolumeSlider(cx, ctrlY + 23, colW, 18, cfg.musicVolume));

        int listTop = ctrlY + 80;
        int maxRows = Math.max(1, Math.min(4, (this.bodyBottom - listTop) / 21));
        List<OmniHudConfig.SavedTrack> tracks = cfg.playlist;
        for (int i = 0; i < Math.min(maxRows, tracks.size()); i++) {
            final int idx = i;
            OmniHudConfig.SavedTrack track = tracks.get(i);
            int rowY = listTop + i * 21;
            this.addRenderableWidget(Button.builder(
                Component.literal("> " + trimText(track.title, 36)),
                b -> {
                    this.musicUrlBox.setValue(track.url);
                    this.savedUrlText = track.url;
                    player.playUrl(track.url, track.title);
                }
            ).bounds(cx, rowY, colW - 26, 19).build());

            this.addRenderableWidget(Button.builder(Component.literal("X"), b -> {
                cfg.playlist.remove(idx);
                cfg.save();
                this.init();
            }).bounds(cx + colW - 22, rowY, 22, 19).build());
        }
    }

    @Override
    public void render(GuiGraphics gg, int mouseX, int mouseY, float partialTick) {
        UiTheme t = cfg.theme;

        // Iris Shaders style dark translucent backdrop + crisp header/footer separator bars
        gg.fill(0, 0, this.width, this.height, 0xD6080C14);
        gg.fill(0, 0, this.width, 28, 0xEE0B101C);
        gg.fill(0, 28, this.width, 29, t.isCustom() ? t.borderPrimary : 0xFF557799);
        gg.fill(0, this.height - 29, this.width, this.height, 0xEE0B101C);
        gg.fill(0, this.height - 30, this.width, this.height - 29, t.isCustom() ? t.borderPrimary : 0xFF557799);

        if (this.width >= 470) {
            gg.drawString(this.font, "OmniHUD Studio", 10, 10, t.textAccent, true);
        }

        if (activeTab == TAB_THEMES) {
            renderThemesTab(gg, t);
        } else if (activeTab == TAB_HUD) {
            int colW = Math.min(390, this.width - 24);
            int cx = (this.width - colW) / 2;
            gg.drawString(this.font, cfg.tr("เลือกรูปแบบการจัดวางปุ่มสำเร็จรูป (Presets):", "Choose HUD Preset Layout:"), cx, this.bodyTop + 6, t.textAccent, true);
            gg.drawCenteredString(this.font, cfg.tr("คุณสามารถลากย้าย ขยาย และซ่อน/แสดงทุกปุ่มได้ในตัวแก้ไข", "Drag, resize, and toggle every button freely inside the editor"), this.width / 2, this.bodyTop + 86, 0xFFD0D8E8);
        } else if (activeTab == TAB_MUSIC) {
            renderMusicStatus(gg, t);
        }

        super.render(gg, mouseX, mouseY, partialTick);
    }

    private void renderThemesTab(GuiGraphics gg, UiTheme t) {
        // Left list container
        gg.fill(this.leftX, this.bodyTop, this.leftX + this.leftW, this.bodyBottom, 0xB00B111E);
        ThemeRenderer.drawRectOutline(gg, this.leftX, this.bodyTop, this.leftW, this.bodyH, 0xFF2D4263);
        gg.drawString(this.font, cfg.tr("เลือกธีม (6 แบบในตัว):", "UI Theme Packs (6 Built-In):"), this.leftX + 6, this.bodyTop + 5, t.textAccent, true);

        UiTheme[] themes = UiTheme.values();
        int rowH = Math.min(24, Math.max(18, (this.bodyH - 22) / themes.length - 3));
        int listY = this.bodyTop + 18;
        for (int i = 0; i < themes.length; i++) {
            UiTheme item = themes[i];
            int ry = listY + i * (rowH + 3);
            gg.fill(this.leftX + 4, ry + 2, this.leftX + 12, ry + rowH - 2, item.panelBg);
            gg.fill(this.leftX + 12, ry + 2, this.leftX + 20, ry + rowH - 2, item.borderPrimary);
            ThemeRenderer.drawRectOutline(gg, this.leftX + 4, ry + 2, 16, rowH - 4, item.borderSecondary);
        }

        // Right Iris-style Live Preview Panel
        ThemeRenderer.drawThemedPanel(gg, this.previewX, this.bodyTop, this.previewW, this.bodyH, t, cfg.panelOpacity, cfg.glowEffects);
        int pcx = this.previewX + this.previewW / 2;
        gg.drawCenteredString(this.font, t.title, pcx, this.bodyTop + 8, t.textAccent);
        gg.drawCenteredString(this.font, t.subtitle, pcx, this.bodyTop + 20, 0xFFD8E4F8);

        // Mini Crafting Table 3x3 + Arrow + Output
        int craftW = 3 * 18 + 46;
        int craftX = this.previewX + Math.max(8, (this.previewW - craftW) / 2);
        int craftY = this.bodyTop + 36;
        if (craftY + 86 <= this.bodyBottom) {
            for (int r = 0; r < 3; r++) {
                for (int c = 0; c < 3; c++) {
                    ThemeRenderer.drawThemedSlot(gg, craftX + c * 18, craftY + r * 18, t);
                }
            }
            int ax = craftX + 58;
            int ay = craftY + 23;
            gg.fill(ax, ay, ax + 14, ay + 3, t.borderPrimary);
            gg.fill(ax + 10, ay - 3, ax + 13, ay + 6, t.borderPrimary);
            ThemeRenderer.drawThemedSlot(gg, ax + 22, craftY + 18, t);
            ThemeRenderer.drawSlotHover(gg, ax + 22, craftY + 18, t);
        }

        // Mini Hotbar at bottom of preview
        int slots = this.previewW >= 180 ? 9 : 7;
        int hbW = slots * 16 + 4;
        int hbX = this.previewX + (this.previewW - hbW) / 2;
        int hbY = this.bodyBottom - 26;
        gg.fill(hbX, hbY, hbX + hbW, hbY + 20, ThemeRenderer.withAlpha(t.panelBg, cfg.panelOpacity));
        ThemeRenderer.drawRectOutline(gg, hbX, hbY, hbW, 20, t.borderPrimary);
        for (int s = 0; s < slots; s++) {
            int sx = hbX + 2 + s * 16;
            ThemeRenderer.drawRectOutline(gg, sx, hbY + 2, 16, 16, s == 2 ? t.activeSlotGlow : t.slotBorder);
        }
    }

    private void renderMusicStatus(GuiGraphics gg, UiTheme t) {
        int colW = Math.min(440, this.width - 24);
        int cx = (this.width - colW) / 2;
        int stY = this.bodyTop + 70;

        ThemeRenderer.drawThemedPanel(gg, cx, stY, colW, 30, t, 0.9f, false);
        String title = player.getCurrentTitle().isEmpty() ? cfg.tr("ยังไม่ได้เลือกเพลง", "No track playing") : trimText(player.getCurrentTitle(), 42);
        String timeStr = formatTime((int) player.getPlayedSeconds()) + " / " + formatTime(player.getDurationSeconds());
        gg.drawString(this.font, title, cx + 8, stY + 5, 0xFFF4F8FF, true);
        gg.drawString(this.font, player.getStatusMessage() + " [" + timeStr + "]", cx + 8, stY + 16, t.textAccent, true);

        int barX = cx + 8;
        int barY = stY + 26;
        int barW = colW - 16;
        gg.fill(barX, barY, barX + barW, barY + 2, ThemeRenderer.replaceAlpha(t.slotBorder, 180));
        if (player.getDurationSeconds() > 0) {
            float ratio = Math.max(0f, Math.min(1f, player.getPlayedSeconds() / (float) player.getDurationSeconds()));
            gg.fill(barX, barY, barX + Math.round(barW * ratio), barY + 2, t.borderPrimary);
        }
    }

    private String onOffColor(boolean v) {
        return v ? cfg.tr("§aเปิด (ON)", "§aON") : cfg.tr("§cปิด (OFF)", "§cOFF");
    }

    private String onOffPlain(boolean v) {
        return v ? cfg.tr("เปิด", "ON") : cfg.tr("ปิด", "OFF");
    }

    private static String shortenUrl(String url) {
        return url.length() > 26 ? url.substring(url.length() - 18) : url;
    }

    private static String trimText(String s, int max) {
        if (s == null) return "";
        return s.length() > max ? s.substring(0, max - 1) + "..." : s;
    }

    private static String formatTime(int sec) {
        if (sec <= 0) return "00:00";
        return String.format("%02d:%02d", sec / 60, sec % 60);
    }

    @Override
    public boolean keyPressed(int keyCode, int scanCode, int modifiers) {
        if (keyCode == GLFW.GLFW_KEY_ESCAPE) {
            this.onClose();
            return true;
        }
        return super.keyPressed(keyCode, scanCode, modifiers);
    }

    @Override
    public void onClose() {
        cfg.save();
        if (this.minecraft != null) {
            if (this.minecraft.level != null && (parent == null || parent instanceof PauseScreen)) {
                this.minecraft.setScreen(null);
            } else {
                this.minecraft.setScreen(parent);
            }
        }
    }

    private class OpacitySlider extends AbstractSliderButton {
        public OpacitySlider(int x, int y, int width, int height, float currentOpacity) {
            super(x, y, width, height, Component.empty(), (currentOpacity - 0.35) / 0.65);
            this.updateMessage();
        }

        @Override
        protected void updateMessage() {
            int pct = Math.round((0.35f + (float) this.value * 0.65f) * 100f);
            this.setMessage(Component.literal(cfg.tr("ความเข้มพื้นหลัง UI: ", "Panel Opacity: ") + pct + "%"));
        }

        @Override
        protected void applyValue() {
            cfg.panelOpacity = 0.35f + (float) this.value * 0.65f;
            cfg.save();
        }
    }

    private class VolumeSlider extends AbstractSliderButton {
        public VolumeSlider(int x, int y, int width, int height, float currentVol) {
            super(x, y, width, height, Component.empty(), currentVol / 1.5);
            this.updateMessage();
        }

        @Override
        protected void updateMessage() {
            int pct = Math.round((float) (this.value * 150.0));
            this.setMessage(Component.literal(cfg.tr("ความดังเพลง: ", "Music Volume: ") + pct + "%"));
        }

        @Override
        protected void applyValue() {
            float vol = (float) (this.value * 1.5);
            cfg.musicVolume = vol;
            player.setVolume(vol);
            cfg.save();
        }
    }
}
