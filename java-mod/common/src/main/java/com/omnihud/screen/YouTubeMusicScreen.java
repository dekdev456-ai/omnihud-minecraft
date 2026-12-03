package com.omnihud.screen;

import com.omnihud.audio.YouTubeAudioPlayer;
import com.omnihud.config.OmniHudConfig;
import com.omnihud.theme.ThemeRenderer;
import com.omnihud.theme.UiTheme;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractSliderButton;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import org.lwjgl.glfw.GLFW;

import java.util.List;

public class YouTubeMusicScreen extends Screen {
    private final Screen parent;
    private final OmniHudConfig cfg = OmniHudConfig.get();
    private final YouTubeAudioPlayer player = YouTubeAudioPlayer.get();

    private EditBox urlBox;
    private int panelX, panelY, panelW, panelH;

    public YouTubeMusicScreen(Screen parent) {
        super(Component.literal("YouTube Full-Song Music Player"));
        this.parent = parent;
    }

    @Override
    protected void init() {
        this.clearWidgets();

        this.panelW = Math.min(480, this.width - 20);
        this.panelH = Math.min(310, this.height - 20);
        this.panelX = (this.width - this.panelW) / 2;
        this.panelY = (this.height - this.panelH) / 2;

        int ix = panelX + 14;
        int iw = panelW - 28;
        int y = panelY + 38;

        String prevText = this.urlBox != null ? this.urlBox.getValue() : player.getCurrentUrl();
        this.urlBox = new EditBox(this.font, ix, y, iw - 166, 20, Component.literal("YouTube URL"));
        this.urlBox.setMaxLength(512);
        this.urlBox.setBordered(true);
        this.urlBox.setTextColor(0xFFFFFFFF);
        this.urlBox.setHint(Component.literal("https://youtu.be/..."));
        if (prevText != null && !prevText.isEmpty()) {
            this.urlBox.setValue(prevText);
        }
        this.addRenderableWidget(this.urlBox);
        this.setInitialFocus(this.urlBox);

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("> เล่น", "> Play")), b -> {
            String url = this.urlBox.getValue().trim();
            if (url.isEmpty() && !cfg.playlist.isEmpty()) {
                url = cfg.playlist.get(0).url;
                this.urlBox.setValue(url);
            }
            if (!url.isEmpty()) {
                player.playUrl(url, null);
            }
        }).bounds(ix + iw - 162, y, 52, 20).build());

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("วางลิงก์", "Paste")), b -> {
            if (this.minecraft != null) {
                String clip = this.minecraft.keyboardHandler.getClipboard();
                if (clip != null && !clip.isBlank()) {
                    this.urlBox.setValue(clip.trim());
                }
            }
        }).bounds(ix + iw - 108, y, 56, 20).build());

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("บันทึก", "Save")), b -> {
            String url = this.urlBox.getValue().trim();
            if (!url.isEmpty()) {
                cfg.playlist.add(0, new OmniHudConfig.SavedTrack("YT: " + shortenUrl(url), url));
                if (cfg.playlist.size() > 8) cfg.playlist.remove(cfg.playlist.size() - 1);
                cfg.save();
                this.init();
            }
        }).bounds(ix + iw - 50, y, 50, 20).build());

        int ctrlY = y + 26;
        int btnW = (iw - 12) / 4;
        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("> เล่นเพลง", "> Play")), b -> {
            String url = this.urlBox.getValue().trim();
            if (url.isEmpty() && !cfg.playlist.isEmpty()) {
                url = cfg.playlist.get(0).url;
                this.urlBox.setValue(url);
            }
            if (!url.isEmpty()) {
                player.playUrl(url, null);
            }
        }).bounds(ix, ctrlY, btnW, 20).build());

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("|| พัก/ต่อ", "|| Pause")), b -> player.togglePause())
            .bounds(ix + btnW + 4, ctrlY, btnW, 20).build());

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("หยุด", "Stop")), b -> player.stop())
            .bounds(ix + (btnW + 4) * 2, ctrlY, btnW, 20).build());

        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("ซ้ำ: ", "Loop: ") + (cfg.musicLoop ? cfg.tr("เปิด", "ON") : cfg.tr("ปิด", "OFF"))),
            b -> {
                cfg.musicLoop = !cfg.musicLoop;
                player.setLoop(cfg.musicLoop);
                cfg.save();
                b.setMessage(Component.literal(cfg.tr("ซ้ำ: ", "Loop: ") + (cfg.musicLoop ? cfg.tr("เปิด", "ON") : cfg.tr("ปิด", "OFF"))));
            }
        ).bounds(ix + (btnW + 4) * 3, ctrlY, btnW, 20).build());

        this.addRenderableWidget(new VolumeSlider(ix, ctrlY + 24, iw, 18, cfg.musicVolume));

        int listTop = ctrlY + 86;
        int maxRows = Math.max(1, Math.min(5, (panelY + panelH - 36 - listTop) / 22));
        List<OmniHudConfig.SavedTrack> tracks = cfg.playlist;
        for (int i = 0; i < Math.min(maxRows, tracks.size()); i++) {
            final int idx = i;
            OmniHudConfig.SavedTrack track = tracks.get(i);
            int rowY = listTop + i * 22;
            this.addRenderableWidget(Button.builder(
                Component.literal("> " + trimTitle(track.title, 34)),
                b -> {
                    this.urlBox.setValue(track.url);
                    player.playUrl(track.url, track.title);
                }
            ).bounds(ix, rowY, iw - 28, 19).build());

            this.addRenderableWidget(Button.builder(Component.literal("X"), b -> {
                cfg.playlist.remove(idx);
                cfg.save();
                this.init();
            }).bounds(ix + iw - 24, rowY, 24, 19).build());
        }

        this.addRenderableWidget(Button.builder(Component.literal("X"), b -> this.onClose())
            .bounds(panelX + panelW - 26, panelY + 6, 18, 18).build());

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("< กลับ", "< Back")), b -> this.onClose())
            .bounds(panelX + panelW - 84, panelY + panelH - 28, 70, 20).build());
    }

    @Override
    public void renderBackground(GuiGraphics gg, int mouseX, int mouseY, float partialTick) {}

    @Override
    public void render(GuiGraphics gg, int mouseX, int mouseY, float partialTick) {
        gg.fill(0, 0, this.width, this.height, 0xCC0D1017);
        UiTheme t = cfg.theme;

        ThemeRenderer.drawThemedPanel(gg, panelX, panelY, panelW, panelH, t, cfg.panelOpacity, cfg.glowEffects);
        gg.drawString(this.font, cfg.tr("OmniHUD YouTube Player - เล่นเต็มเพลงในเกม", "OmniHUD YouTube Player"), panelX + 14, panelY + 10, t.textAccent, true);

        int ix = panelX + 14;
        int iw = panelW - 28;
        gg.drawString(this.font, cfg.tr("ช่องวางลิงก์ YouTube (คลิกแล้ว Ctrl+V หรือกด 'วางลิงก์'):", "Paste YouTube URL:"), ix, panelY + 26, 0xFF38BDF8, true);
        ThemeRenderer.drawRectOutline(gg, ix - 1, panelY + 37, iw - 164, 22, 0xFF38BDF8);

        int stY = panelY + 108;
        ThemeRenderer.drawThemedPanel(gg, ix, stY, iw, 34, t, 0.88f, false);

        String title = player.getCurrentTitle().isEmpty() ? cfg.tr("ยังไม่ได้เลือกเพลง", "No track playing") : trimTitle(player.getCurrentTitle(), 48);
        String timeStr = formatTime((int) player.getPlayedSeconds()) + " / " + formatTime(player.getDurationSeconds());
        gg.drawString(this.font, title, ix + 8, stY + 5, 0xFFF4F8FF, true);
        gg.drawString(this.font, player.getStatusMessage() + " [" + timeStr + "]", ix + 8, stY + 17, t.textAccent, true);

        int barX = ix + 8;
        int barY = stY + 28;
        int barW = iw - 16;
        gg.fill(barX, barY, barX + barW, barY + 3, ThemeRenderer.replaceAlpha(t.slotBorder, 180));
        if (player.getDurationSeconds() > 0) {
            float ratio = Math.max(0f, Math.min(1f, player.getPlayedSeconds() / (float) player.getDurationSeconds()));
            gg.fill(barX, barY, barX + Math.round(barW * ratio), barY + 3, t.borderPrimary);
        }

        gg.drawString(this.font, cfg.tr("เพลย์ลิสต์ที่บันทึกไว้:", "Saved Playlist:"), ix, stY + 38, 0xFFF4F8FF, true);
        super.render(gg, mouseX, mouseY, partialTick);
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
            this.minecraft.setScreen(parent);
        }
    }

    private static String shortenUrl(String url) {
        return url.length() > 26 ? url.substring(url.length() - 18) : url;
    }

    private static String trimTitle(String s, int max) {
        if (s == null) return "";
        return s.length() > max ? s.substring(0, max - 1) + "..." : s;
    }

    private static String formatTime(int sec) {
        if (sec <= 0) return "00:00";
        return String.format("%02d:%02d", sec / 60, sec % 60);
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
