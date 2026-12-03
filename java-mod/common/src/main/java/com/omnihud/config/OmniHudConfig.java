package com.omnihud.config;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.omnihud.OmniHudMod;
import com.omnihud.audio.YouTubeAudioPlayer;
import com.omnihud.command.PvpKitHelper;
import com.omnihud.theme.UiTheme;
import net.minecraft.client.Minecraft;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

public class OmniHudConfig {
    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
    private static OmniHudConfig INSTANCE;

    public static class SavedTrack {
        public String title;
        public String url;

        public SavedTrack() {}

        public SavedTrack(String title, String url) {
            this.title = title;
            this.url = url;
        }
    }

    public UiTheme theme = UiTheme.CYBER_NEON;
    public HudPreset activePreset = HudPreset.PC_STANDARD;
    public CrosshairStyle crosshairStyle = CrosshairStyle.VANILLA;
    public boolean themeContainers = true;
    public boolean themeHotbar = true;
    public boolean themeButtons = true;
    public boolean glowEffects = true;
    public boolean showContainerGearButton = true;
    public boolean autoGivePvpKit = true;
    public boolean lockInventoryItems = true;
    public boolean smoothMotionEffects = true;
    public boolean snapToGrid = true;
    public boolean englishUi = false;
    public float uiTextScale = 1.20f;
    public float panelOpacity = 0.92f;
    public float musicVolume = 0.85f;
    public boolean musicLoop = false;
    public List<SavedTrack> playlist = new ArrayList<>();
    public List<String> savedCommands = new ArrayList<>();
    public Map<HudElementId, ElementTransform> elements = new EnumMap<>(HudElementId.class);

    // O(1) array cache indexed by HudElementId.ordinal() to eliminate per-frame EnumMap lookups & validation
    private transient ElementTransform[] fastElements;

    public OmniHudConfig() {
        activePreset.applyTo(elements);
    }

    public static OmniHudConfig get() {
        if (INSTANCE == null) {
            INSTANCE = load();
        }
        return INSTANCE;
    }

    private static Path configPath() {
        return Minecraft.getInstance().gameDirectory.toPath().resolve("config").resolve("omnihud.json");
    }

    public static OmniHudConfig load() {
        Path path = configPath();
        OmniHudConfig cfg = new OmniHudConfig();
        if (Files.exists(path)) {
            try {
                String json = Files.readString(path, StandardCharsets.UTF_8);
                OmniHudConfig loaded = GSON.fromJson(json, OmniHudConfig.class);
                if (loaded != null) {
                    cfg = loaded;
                }
            } catch (Exception e) {
                OmniHudMod.LOG.warn("Failed to read omnihud.json, using defaults", e);
            }
        }
        cfg.ensureAllElements();
        YouTubeAudioPlayer.get().setVolume(cfg.musicVolume);
        YouTubeAudioPlayer.get().setLoop(cfg.musicLoop);
        return cfg;
    }

    public void ensureAllElements() {
        if (theme == null) theme = UiTheme.CYBER_NEON;
        if (activePreset == null) activePreset = HudPreset.PC_STANDARD;
        if (crosshairStyle == null) crosshairStyle = CrosshairStyle.VANILLA;
        if (elements == null) elements = new EnumMap<>(HudElementId.class);
        if (playlist == null) playlist = new ArrayList<>();
        if (playlist.isEmpty()) {
            playlist.add(new SavedTrack("Cartoon - On & On (NCS)", "https://www.youtube.com/watch?v=K4DyBUG242c"));
            playlist.add(new SavedTrack("Alan Walker - Fade (NCS)", "https://www.youtube.com/watch?v=bM7SZ5SBzyY"));
        }
        if (savedCommands == null) savedCommands = new ArrayList<>();
        if (savedCommands.isEmpty()) {
            savedCommands.add("/time set day");
            savedCommands.add("/gamerule keepInventory true");
            savedCommands.add("/gamemode creative @s");
            savedCommands.add("/summon minecraft:end_crystal ~ ~ ~2");
        }
        PvpKitHelper.autoGivePvpKit = this.autoGivePvpKit;
        PvpKitHelper.lockInventoryItems = this.lockInventoryItems;
        uiTextScale = Math.max(1.0f, Math.min(1.5f, uiTextScale));

        HudElementId[] vals = HudElementId.ALL;
        if (fastElements == null || fastElements.length != vals.length) {
            fastElements = new ElementTransform[vals.length];
        }

        boolean showTouch = activePreset != HudPreset.PC_STANDARD;
        for (HudElementId id : vals) {
            ElementTransform t = elements.get(id);
            if (t == null) {
                t = id.createDefaultTransform(showTouch);
                elements.put(id, t);
            } else {
                t.clamp(id.nativeBar);
            }
            fastElements[id.ordinal()] = t;
        }
        panelOpacity = Math.max(0.35f, Math.min(1.0f, panelOpacity));
        musicVolume = Math.max(0.0f, Math.min(1.5f, musicVolume));
    }

    public ElementTransform getTransform(HudElementId id) {
        if (fastElements == null) {
            ensureAllElements();
        }
        return fastElements[id.ordinal()];
    }

    public void applyPreset(HudPreset preset) {
        this.activePreset = preset;
        preset.applyTo(this.elements);
        save();
    }

    public void resetElement(HudElementId id) {
        ElementTransform def = id.createDefaultTransform(activePreset != HudPreset.PC_STANDARD);
        elements.put(id, def);
        if (fastElements != null) {
            fastElements[id.ordinal()] = def;
        }
    }

    public void save() {
        ensureAllElements();
        Path path = configPath();
        try {
            Files.createDirectories(path.getParent());
            Files.writeString(path, GSON.toJson(this), StandardCharsets.UTF_8);
        } catch (IOException e) {
            OmniHudMod.LOG.error("Failed to save omnihud.json", e);
        }
    }

    public String tr(String th, String en) {
        return englishUi ? en : th;
    }
}
