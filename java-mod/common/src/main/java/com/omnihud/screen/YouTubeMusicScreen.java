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
        this.panelH = Math.min(320, this.height - 20);
        this.panelX = (this.width - this.panelW) / 2;
        this.panelY = (this.height - this.panelH) / 2;

        int ix = panelX + 14;
        int iw = panelW - 28;
        int y = panelY + 34;

        String prevText = this.urlBox != null ? this.urlBox.getValue() : player.getCurrentUrl();
        this.urlBox = new EditBox(this.font, ix, y, iw - 122, 20, Component.literal("YouTube URL"));
        this.urlBox.setMaxLength(512);
        this.urlBox.setHint(Component.literal("วางลิงก์ YouTube เช่น https://youtu.be/..."));
        if (prevText != null && !prevText.isEmpty()) {
            this.urlBox.setValue(prevText);
        }
        this.addRenderableWidget(this.urlBox);

        this.addRenderableWidget(Button.builder(Component.literal("📋 วางลิงก์"), b -> {
            if (this.minecraft != null) {
                String clip = this.minecraft.keyboardHandler.getClipboard();
                if (clip != null && !clip.isBlank()) {
                    this.urlBox.setValue(clip.trim());
                }
            }
        }).bounds(ix + iw - 118, y, 64, 20).build());

        this.addRenderableWidget(Button.builder(Component.literal("➕ บันทึก"), b -> {
            String url = this.urlBox.getValue().trim();
            if (!url.isEmpty()) {
                cfg.playlist.add(0, new OmniHudConfig.SavedTrack("YouTube: " + shortenUrl(url), url));
                if (cfg.playlist.size() > 8) cfg.playlist.remove(cfg.playlist.size() - 1);
                cfg.save();
                this.init();
            }
        }).bounds(ix + iw - 50, y, 50, 20).build());

        // Playback controls row
        int ctrlY = y + 26;
        int btnW = (iw - 12) / 4;
        this.addRenderableWidget(Button.builder(Component.literal("▶ เล่นเต็มเพลง"), b -> {
            String url = this.urlBox.getValue().trim();
            if (url.isEmpty() && !cfg.playlist.isEmpty()) {
                url = cfg.playlist.get(0).url;
                this.urlBox.setValue(url);
            }
            if (!url.isEmpty()) {
                player.playUrl(url, null);
            }
        }).bounds(ix, ctrlY, btnW, 20).build());

        this.addRenderableWidget(Button.builder(Component.literal("⏸ พัก/ต่อ"), b -> player.togglePause())
            .bounds(ix + btnW + 4, ctrlY, btnW, 20).build());

        this.addRenderableWidget(Button.builder(Component.literal("⏹ หยุด"), b -> player.stop())
            .bounds(ix + (btnW + 4) * 2, ctrlY, btnW, 20).build());

        this.addRenderableWidget(Button.builder(
            Component.literal("🔁 ซ้ำ: " + (cfg.musicLoop ? "เปิด" : "ปิด")),
            b -> {
                cfg.musicLoop = !cfg.musicLoop;
                player.setLoop(cfg.musicLoop);
                cfg.save();
                b.setMessage(Component.literal("🔁 ซ้ำ: " + (cfg.musicLoop ? "เปิด" : "ปิด")));
            }
        ).bounds(ix + (btnW + 4) * 3, ctrlY, btnW, 20).build());

        // Volume slider
        this.addRenderableWidget(new VolumeSlider(ix, ctrlY + 24, iw, 18, cfg.musicVolume));

        // Saved playlist rows
        int listTop = ctrlY + 86;
        int maxRows = Math.max(2, Math.min(5, (panelY + panelH - 36 - listTop) / 22));
        List<OmniHudConfig.SavedTrack> tracks = cfg.playlist;
        for (int i = 0; i < Math.min(maxRows, tracks.size()); i++) {
            final int idx = i;
            OmniHudConfig.SavedTrack track = tracks.get(i);
            int rowY = listTop + i * 22;
            this.addRenderableWidget(Button.builder(
                Component.literal("▶ " + trimTitle(track.title, 34)),
                b -> {
                    this.urlBox.setValue(track.url);
                    player.playUrl(track.url, track.title);
                }
            ).bounds(ix, rowY, iw - 28, 19).build());

            this.addRenderableWidget(Button.builder(Component.literal("✕"), b -> {
                cfg.playlist.remove(idx);
                cfg.save();
                this.init();
            }).bounds(ix + iw - 24, rowY, 24, 19).build());
        }

        // Back button
        this.addRenderableWidget(Button.builder(Component.literal("← กลับหน้า OmniHUD"), b -> this.onClose())
            .bounds(panelX + panelW - 134, panelY + panelH - 28, 120, 20).build());
    }

    @Override
    public void render(GuiGraphics gg, int mouseX, int mouseY, float partialTick) {
        this.renderBackground(gg, mouseX, mouseY, partialTick);
        UiTheme t = cfg.theme;

        ThemeRenderer.drawThemedPanel(gg, panelX, panelY, panelW, panelH, t, cfg.panelOpacity, cfg.glowEffects);
        gg.drawString(this.font, "🎵 OmniHUD YouTube Player — เล่นเต็มเพลงในเกม (PC & มือถือ)", panelX + 14, panelY + 11, t.textAccent, true);

        // Status card
        int ix = panelX + 14;
        int iw = panelW - 28;
        int stY = panelY + 104;
        ThemeRenderer.drawThemedPanel(gg, ix, stY, iw, 34, t, 0.88f, false);

        String title = player.getCurrentTitle().isEmpty() ? "ยังไม่ได้เลือกเพลง" : trimTitle(player.getCurrentTitle(), 48);
        String timeStr = formatTime((int) player.getPlayedSeconds()) + " / " + formatTime(player.getDurationSeconds());
        gg.drawString(this.font, "🎵 " + title, ix + 8, stY + 5, t.textPrimary, false);
        gg.drawString(this.font, player.getStatusMessage() + "  [" + timeStr + "]", ix + 8, stY + 17, t.textAccent, false);

        // Progress bar inside status card
        int barX = ix + 8;
        int barY = stY + 28;
        int barW = iw - 16;
        gg.fill(barX, barY, barX + barW, barY + 3, ThemeRenderer.replaceAlpha(t.slotBorder, 180));
        if (player.getDurationSeconds() > 0) {
            float ratio = Math.max(0f, Math.min(1f, player.getPlayedSeconds() / (float) player.getDurationSeconds()));
            gg.fill(barX, barY, barX + Math.round(barW * ratio), barY + 3, t.borderPrimary);
        }

        gg.drawString(this.font, "เพลย์ลิสต์ที่บันทึกไว้:", ix, stY + 38, t.textPrimary, false);

        super.render(gg, mouseX, mouseY, partialTick);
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
        return s.length() > max ? s.substring(0, max - 1) + "…" : s;
    }

    private static String formatTime(int sec) {
        if (sec <= 0) return "00:00";
        int m = sec / 60;
        int s = sec % 60;
        return String.format("%02d:%02d", m, s);
    }

    private class VolumeSlider extends AbstractSliderButton {
        public VolumeSlider(int x, int y, int width, int height, float currentVol) {
            super(x, y, width, height, Component.empty(), currentVol / 1.5);
            this.updateMessage();
        }

        @Override
        protected void updateMessage() {
            int pct = Math.round((float) (this.value * 150.0));
            this.setMessage(Component.literal("🔊 ความดังเพลง: " + pct + "%"));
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
