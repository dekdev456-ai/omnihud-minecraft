package com.omnihud.screen;

import com.omnihud.audio.YouTubeAudioPlayer;
import com.omnihud.command.CommandExecutor;
import com.omnihud.command.PvpKitHelper;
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
 * Reese's Sodium Options / Lunar Client style Left Sidebar + Flat Card Layout + All-Commands Center.
 */
public class OmniHudMainScreen extends Screen {
    public static final int TAB_THEMES = 0;
    public static final int TAB_COMMANDS = 1;
    public static final int TAB_DISPLAY = 2;
    public static final int TAB_HUD = 3;
    public static final int TAB_MUSIC = 4;

    private final Screen parent;
    private final OmniHudConfig cfg = OmniHudConfig.get();
    private final YouTubeAudioPlayer player = YouTubeAudioPlayer.get();

    private int activeTab;
    private int cmdCategory = 0;
    private EditBox musicUrlBox;
    private EditBox cmdInputBox;
    private String savedUrlText = "";
    private String savedCmdText = "/time set day";
    private String cmdStatus = "";

    private int sideW, contentX, contentW;

    public OmniHudMainScreen(Screen parent) {
        this(parent, TAB_THEMES);
    }

    public OmniHudMainScreen(Screen parent, int initialTab) {
        super(Component.literal("OmniHUD Studio"));
        this.parent = parent;
        this.activeTab = Math.max(0, Math.min(4, initialTab));
    }

    @Override
    protected void init() {
        this.clearWidgets();

        this.sideW = this.width >= 430 ? 128 : 104;
        this.contentX = this.sideW + 14;
        this.contentW = Math.max(185, this.width - this.contentX - 14);

        int btnW = this.sideW - 14;
        String[] navLabels = {
            cfg.tr("ธีม UI", "Themes"),
            cfg.tr("คำสั่งเกม", "Commands"),
            cfg.tr("การแสดงผล", "Display"),
            cfg.tr("ปุ่ม & HUD", "HUD Layout"),
            cfg.tr("เพลง YouTube", "Music")
        };
        for (int i = 0; i < navLabels.length; i++) {
            final int tabIdx = i;
            String label = (activeTab == i ? "> " : "  ") + navLabels[i];
            this.addRenderableWidget(Button.builder(Component.literal(label), b -> {
                if (this.musicUrlBox != null) this.savedUrlText = this.musicUrlBox.getValue();
                if (this.cmdInputBox != null) this.savedCmdText = this.cmdInputBox.getValue();
                this.activeTab = tabIdx;
                this.init();
            }).bounds(7, 36 + i * 23, btnW, 20).build());
        }

        String scaleTag = cfg.uiTextScale >= 1.30f ? cfg.tr("ใหญ่มาก", "XL") : (cfg.uiTextScale >= 1.15f ? cfg.tr("ใหญ่", "Large") : cfg.tr("ปกติ", "Normal"));
        int footY = this.height - 90;
        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.englishUi ? "Language: EN" : "ภาษา: ไทย"),
            b -> {
                cfg.englishUi = !cfg.englishUi;
                cfg.save();
                this.init();
            }
        ).bounds(7, footY, btnW, 20).build());

        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("อักษร: ", "Text: ") + scaleTag),
            b -> {
                cfg.uiTextScale = cfg.uiTextScale < 1.15f ? 1.20f : (cfg.uiTextScale < 1.30f ? 1.35f : 1.00f);
                cfg.save();
                this.init();
            }
        ).bounds(7, footY + 22, btnW, 19).build());

        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("รีเซ็ตค่า", "Reset")),
            b -> {
                cfg.theme = UiTheme.CYBER_NEON;
                cfg.panelOpacity = 0.92f;
                cfg.uiTextScale = 1.20f;
                cfg.themeContainers = true;
                cfg.themeHotbar = true;
                cfg.themeButtons = true;
                cfg.glowEffects = true;
                cfg.autoGivePvpKit = true;
                cfg.lockInventoryItems = true;
                PvpKitHelper.autoGivePvpKit = true;
                PvpKitHelper.lockInventoryItems = true;
                cfg.applyPreset(HudPreset.PC_STANDARD);
                this.init();
            }
        ).bounds(7, footY + 43, btnW, 19).build());

        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("เสร็จสิ้น", "Done")),
            b -> this.onClose()
        ).bounds(7, footY + 64, btnW, 20).build());

        if (activeTab == TAB_THEMES) {
            initThemesTab();
        } else if (activeTab == TAB_COMMANDS) {
            initCommandsTab();
        } else if (activeTab == TAB_DISPLAY) {
            initDisplayTab();
        } else if (activeTab == TAB_HUD) {
            initHudTab();
        } else {
            initMusicTab();
        }
    }

    private void initThemesTab() {
        UiTheme[] themes = UiTheme.values();
        int cols = 2, gap = 8;
        int cardW = (this.contentW - gap) / cols;
        int cardH = 22;
        int startY = 34;

        for (int i = 0; i < themes.length; i++) {
            final UiTheme t = themes[i];
            int col = i % cols;
            int row = i / cols;
            int x = this.contentX + col * (cardW + gap) + 20;
            int y = startY + row * (cardH + 5);
            String label = (cfg.theme == t ? "* " : "") + t.title;
            this.addRenderableWidget(Button.builder(Component.literal(label), b -> {
                cfg.theme = t;
                cfg.save();
                this.init();
            }).bounds(x, y, cardW - 20, cardH).build());
        }
    }

    private void initCommandsTab() {
        int y = 34;
        this.cmdInputBox = new EditBox(this.font, this.contentX, y, this.contentW - 102, 20, Component.literal("Command"));
        this.cmdInputBox.setMaxLength(512);
        this.cmdInputBox.setBordered(true);
        this.cmdInputBox.setTextColor(0xFFFFFFFF);
        this.cmdInputBox.setHint(Component.literal("/summon, /time, /give, /tp ..."));
        if (savedCmdText != null && !savedCmdText.isEmpty()) {
            this.cmdInputBox.setValue(savedCmdText);
        }
        this.addRenderableWidget(this.cmdInputBox);
        this.setInitialFocus(this.cmdInputBox);

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("วาง", "Paste")), b -> {
            if (this.minecraft != null) {
                String clip = this.minecraft.keyboardHandler.getClipboard();
                if (clip != null && !clip.isBlank()) {
                    this.cmdInputBox.setValue(clip.trim());
                    this.savedCmdText = clip.trim();
                }
            }
        }).bounds(this.contentX + this.contentW - 98, y, 42, 20).build());

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("§bรัน!", "§bRun")), b -> {
            this.savedCmdText = this.cmdInputBox.getValue().trim();
            this.cmdStatus = CommandExecutor.execute(this.savedCmdText);
        }).bounds(this.contentX + this.contentW - 52, y, 52, 20).build());

        int kitY = y + 23;
        int w3 = (this.contentW - 8) / 3;
        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("§6รับชุด PvP + อาวุธ", "§6Claim PvP Kit")),
            b -> this.cmdStatus = CommandExecutor.givePvpKitNow()
        ).bounds(this.contentX, kitY, w3, 18).build());

        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("§aสร้างบ้านพร้อมของ", "§aBuild House")),
            b -> this.cmdStatus = CommandExecutor.buildHouseNow()
        ).bounds(this.contentX + w3 + 4, kitY, w3, 18).build());

        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("แจกPvP: ", "Kit: ") + (cfg.autoGivePvpKit ? cfg.tr("§aเปิด", "§aON") : cfg.tr("§7ปิด", "§7OFF"))),
            b -> {
                cfg.autoGivePvpKit = !cfg.autoGivePvpKit;
                PvpKitHelper.autoGivePvpKit = cfg.autoGivePvpKit;
                cfg.save();
                this.init();
            }
        ).bounds(this.contentX + (w3 + 4) * 2, kitY, this.contentW - (w3 + 4) * 2, 18).build());

        String[] cats = {
            cfg.tr("เวลา/อากาศ", "Time/Wth"),
            cfg.tr("โหมด/กฎ", "Mode/Rule"),
            cfg.tr("เสกม็อบ", "Summon"),
            cfg.tr("ของ/Ench", "Gear/Ench"),
            cfg.tr("บัฟ/โลก", "Buff/World")
        };
        int catY = kitY + 21;
        int cw = (this.contentW - 12) / 5;
        for (int i = 0; i < cats.length; i++) {
            final int ci = i;
            String lbl = (cmdCategory == i ? "* " : "") + cats[i];
            this.addRenderableWidget(Button.builder(Component.literal(lbl), b -> {
                this.savedCmdText = this.cmdInputBox.getValue();
                this.cmdCategory = ci;
                this.init();
            }).bounds(this.contentX + i * (cw + 3), catY, cw, 17).build());
        }

        String[][] presets = switch (cmdCategory) {
            case 0 -> new String[][]{
                {"เช้า Sunrise", "/time set sunrise"},
                {"กลางวัน Day", "/time set day"},
                {"เที่ยง Noon", "/time set noon"},
                {"เย็น Sunset", "/time set sunset"},
                {"กลางคืน Night", "/time set night"},
                {"เที่ยงคืน", "/time set midnight"},
                {"AlwaysDay ON", "/gamerule doDaylightCycle false"},
                {"เวลาเดินปกติ", "/gamerule doDaylightCycle true"},
                {"ฟ้าใส Clear", "/weather clear"},
                {"ฝนตก Rain", "/weather rain"},
                {"พายุ Thunder", "/weather thunder"},
                {"Peaceful", "/difficulty peaceful"}
            };
            case 1 -> new String[][]{
                {"Creative", "/gamemode creative @s"},
                {"Survival", "/gamemode survival @s"},
                {"Adventure", "/gamemode adventure @s"},
                {"Spectator", "/gamemode spectator @s"},
                {"KeepInv ON", "/gamerule keepInventory true"},
                {"KeepInv OFF", "/gamerule keepInventory false"},
                {"MobGrief OFF", "/gamerule mobGriefing false"},
                {"MobGrief ON", "/gamerule mobGriefing true"},
                {"FastRespawn", "/gamerule doImmediateRespawn true"},
                {"FallDmg OFF", "/gamerule fallDamage false"},
                {"FallDmg ON", "/gamerule fallDamage true"},
                {"SetWorldSpawn", "/setworldspawn ~ ~ ~"}
            };
            case 2 -> new String[][]{
                {"End Crystal", "/summon minecraft:end_crystal ~ ~ ~2"},
                {"Lightning", "/summon minecraft:lightning_bolt ~ ~ ~3"},
                {"Iron Golem", "/summon minecraft:iron_golem ~ ~ ~2"},
                {"Villager", "/summon minecraft:villager ~ ~ ~2"},
                {"Warden", "/summon minecraft:warden ~ ~ ~4"},
                {"Wither", "/summon minecraft:wither ~ ~ ~6"},
                {"Ender Dragon", "/summon minecraft:ender_dragon ~ ~5 ~8"},
                {"Zombie", "/summon minecraft:zombie ~ ~ ~2"},
                {"Skeleton", "/summon minecraft:skeleton ~ ~ ~2"},
                {"Creeper", "/summon minecraft:creeper ~ ~ ~2"},
                {"Blaze", "/summon minecraft:blaze ~ ~ ~2"},
                {"Allay", "/summon minecraft:allay ~ ~ ~2"},
                {"Horse", "/summon minecraft:horse ~ ~ ~2"},
                {"Wolf", "/summon minecraft:wolf ~ ~ ~2"},
                {"Armor Stand", "/summon minecraft:armor_stand ~ ~ ~2"},
                {"TNT", "/summon minecraft:tnt ~ ~ ~2"}
            };
            case 3 -> new String[][]{
                {"Crystal x64", "/give @s minecraft:end_crystal 64"},
                {"Obsidian x64", "/give @s minecraft:obsidian 64"},
                {"GAppleทองx64", "/give @s minecraft:enchanted_golden_apple 64"},
                {"Totem", "/give @s minecraft:totem_of_undying 1"},
                {"CommandBlock", "/give @s minecraft:command_block 1"},
                {"Barrier x64", "/give @s minecraft:barrier 64"},
                {"Elytra", "/give @s minecraft:elytra 1"},
                {"Firework x64", "/give @s minecraft:firework_rocket 64"},
                {"Sharpness 5", "/enchant @s minecraft:sharpness 5"},
                {"Protection 4", "/enchant @s minecraft:protection 4"},
                {"BlastProt 4", "/enchant @s minecraft:blast_protection 4"},
                {"Unbreaking 3", "/enchant @s minecraft:unbreaking 3"},
                {"Mending 1", "/enchant @s minecraft:mending 1"},
                {"Efficiency 5", "/enchant @s minecraft:efficiency 5"},
                {"Power 5", "/enchant @s minecraft:power 5"},
                {"FireAspect 2", "/enchant @s minecraft:fire_aspect 2"}
            };
            default -> new String[][]{
                {"Speed II", "/effect give @s minecraft:speed 300 1"},
                {"Strength II", "/effect give @s minecraft:strength 300 1"},
                {"Regen III", "/effect give @s minecraft:regeneration 120 2"},
                {"Resist IV", "/effect give @s minecraft:resistance 300 3"},
                {"NightVision", "/effect give @s minecraft:night_vision 600 0"},
                {"FireResist", "/effect give @s minecraft:fire_resistance 600 0"},
                {"ล้างบัฟ Clear", "/effect clear @s"},
                {"XP +100 Lv", "/xp add @s 100 levels"},
                {"Kill Mobs", "/kill @e[type=!minecraft:player,distance=..80]"},
                {"Clear Inv", "/clear @s"},
                {"Locate Village", "/locate structure #minecraft:village"},
                {"พื้น Obsidian", "/fill ~-5 ~-1 ~-5 ~5 ~-1 ~5 minecraft:obsidian"}
            };
        };

        int gridY = catY + 21;
        int cols = this.contentW >= 320 ? 4 : 3;
        int gap = 4;
        int cellW = (this.contentW - (cols - 1) * gap) / cols;
        int cellH = 18;
        int maxRows = Math.max(2, (this.height - 20 - gridY) / (cellH + 3));
        int maxItems = Math.min(presets.length, cols * maxRows);

        for (int i = 0; i < maxItems; i++) {
            final String cmd = presets[i][1];
            int col = i % cols;
            int row = i / cols;
            this.addRenderableWidget(Button.builder(Component.literal(presets[i][0]), b -> {
                this.cmdInputBox.setValue(cmd);
                this.savedCmdText = cmd;
                this.cmdStatus = CommandExecutor.execute(cmd);
            }).bounds(this.contentX + col * (cellW + gap), gridY + row * (cellH + 3), cellW, cellH).build());
        }
    }

    private void initDisplayTab() {
        int rowH = this.height >= 260 ? 21 : 18;
        int gap = this.height >= 260 ? 3 : 2;
        int y = 32;
        int toggleW = 72;
        int toggleX = this.contentX + this.contentW - toggleW - 6;

        addToggleBtn(toggleX, y + 1, toggleW, rowH - 2, cfg.themeContainers, () -> { cfg.themeContainers = !cfg.themeContainers; cfg.save(); this.init(); });
        y += rowH + gap;
        addToggleBtn(toggleX, y + 1, toggleW, rowH - 2, cfg.themeHotbar, () -> { cfg.themeHotbar = !cfg.themeHotbar; cfg.save(); this.init(); });
        y += rowH + gap;
        addToggleBtn(toggleX, y + 1, toggleW, rowH - 2, cfg.themeButtons, () -> { cfg.themeButtons = !cfg.themeButtons; cfg.save(); this.init(); });
        y += rowH + gap;
        addToggleBtn(toggleX, y + 1, toggleW, rowH - 2, cfg.glowEffects, () -> { cfg.glowEffects = !cfg.glowEffects; cfg.save(); this.init(); });
        y += rowH + gap;
        addToggleBtn(toggleX, y + 1, toggleW, rowH - 2, cfg.showContainerGearButton, () -> { cfg.showContainerGearButton = !cfg.showContainerGearButton; cfg.save(); this.init(); });
        y += rowH + gap;
        addToggleBtn(toggleX, y + 1, toggleW, rowH - 2, cfg.lockInventoryItems, () -> { cfg.lockInventoryItems = !cfg.lockInventoryItems; cfg.save(); this.init(); });
        y += rowH + gap;

        int chBtnW = Math.min(130, this.contentW / 2);
        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.crosshairStyle.getLabel(cfg.englishUi)),
            b -> { cfg.crosshairStyle = cfg.crosshairStyle.next(); cfg.save(); this.init(); }
        ).bounds(this.contentX + this.contentW - chBtnW - 6, y + 1, chBtnW, rowH - 2).build());

        y += rowH + gap;
        this.addRenderableWidget(new OpacitySlider(this.contentX, y, this.contentW, rowH, cfg.panelOpacity));
    }

    private void addToggleBtn(int x, int y, int w, int h, boolean state, Runnable action) {
        String txt = state ? cfg.tr("§aเปิด", "§aON") : cfg.tr("§7ปิด", "§7OFF");
        this.addRenderableWidget(Button.builder(Component.literal(txt), b -> action.run()).bounds(x, y, w, h).build());
    }

    private void initHudTab() {
        int gap = 8;
        int cardW = (this.contentW - gap) / 2;
        int cardH = 26;
        int y = 48;

        HudPreset[] presets = HudPreset.values();
        for (int i = 0; i < presets.length; i++) {
            final HudPreset p = presets[i];
            int col = i % 2;
            int row = i / 2;
            String label = (cfg.activePreset == p ? "* " : "") + p.getLabel(cfg.englishUi);
            this.addRenderableWidget(Button.builder(Component.literal(label), b -> {
                cfg.applyPreset(p);
                this.init();
            }).bounds(this.contentX + col * (cardW + gap), y + row * (cardH + 6), cardW, cardH).build());
        }

        int ctaY = y + 2 * (cardH + 6) + 18;
        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("เปิดหน้าลากจัดตำแหน่งปุ่ม & HUD ...", "Open Interactive HUD Editor ...")),
            b -> {
                if (this.minecraft != null) {
                    this.minecraft.setScreen(new HudLayoutEditorScreen(this));
                }
            }
        ).bounds(this.contentX, ctaY, this.contentW, 24).build());
    }

    private void initMusicTab() {
        int y = 40;
        String initText = !savedUrlText.isEmpty() ? savedUrlText : player.getCurrentUrl();
        this.musicUrlBox = new EditBox(this.font, this.contentX, y, this.contentW - 156, 20, Component.literal("YouTube URL"));
        this.musicUrlBox.setMaxLength(512);
        this.musicUrlBox.setBordered(true);
        this.musicUrlBox.setTextColor(0xFFFFFFFF);
        this.musicUrlBox.setHint(Component.literal("https://www.youtube.com/watch?v=..."));
        if (initText != null && !initText.isEmpty()) {
            this.musicUrlBox.setValue(initText);
        }
        this.addRenderableWidget(this.musicUrlBox);
        this.setInitialFocus(this.musicUrlBox);

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("> เล่น", "> Play")), b -> {
            String url = this.musicUrlBox.getValue().trim();
            if (url.isEmpty() && this.minecraft != null) {
                String clip = this.minecraft.keyboardHandler.getClipboard();
                if (clip != null && !clip.isBlank()) {
                    url = clip.trim();
                    this.musicUrlBox.setValue(url);
                }
            }
            if (url.isEmpty() && !cfg.playlist.isEmpty()) {
                url = cfg.playlist.get(0).url;
                this.musicUrlBox.setValue(url);
            }
            if (!url.isEmpty()) {
                this.savedUrlText = url;
                player.playUrl(url, null);
            }
        }).bounds(this.contentX + this.contentW - 152, y, 52, 20).build());

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("วาง", "Paste")), b -> {
            if (this.minecraft != null) {
                String clip = this.minecraft.keyboardHandler.getClipboard();
                if (clip != null && !clip.isBlank()) {
                    this.musicUrlBox.setValue(clip.trim());
                    this.savedUrlText = clip.trim();
                }
            }
        }).bounds(this.contentX + this.contentW - 98, y, 48, 20).build());

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("บันทึก", "Save")), b -> {
            String url = this.musicUrlBox.getValue().trim();
            if (!url.isEmpty()) {
                this.savedUrlText = url;
                cfg.playlist.add(0, new OmniHudConfig.SavedTrack("YT: " + shortenUrl(url), url));
                if (cfg.playlist.size() > 8) cfg.playlist.remove(cfg.playlist.size() - 1);
                cfg.save();
                this.init();
            }
        }).bounds(this.contentX + this.contentW - 48, y, 48, 20).build());

        int ctrlY = y + 25;
        int bw = (this.contentW - 12) / 4;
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
        }).bounds(this.contentX, ctrlY, bw, 20).build());

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("|| พัก/ต่อ", "|| Pause")), b -> player.togglePause())
            .bounds(this.contentX + bw + 4, ctrlY, bw, 20).build());

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("หยุด", "Stop")), b -> player.stop())
            .bounds(this.contentX + (bw + 4) * 2, ctrlY, bw, 20).build());

        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("ซ้ำ: ", "Loop: ") + (cfg.musicLoop ? cfg.tr("เปิด", "ON") : cfg.tr("ปิด", "OFF"))),
            b -> {
                cfg.musicLoop = !cfg.musicLoop;
                player.setLoop(cfg.musicLoop);
                cfg.save();
                b.setMessage(Component.literal(cfg.tr("ซ้ำ: ", "Loop: ") + (cfg.musicLoop ? cfg.tr("เปิด", "ON") : cfg.tr("ปิด", "OFF"))));
            }
        ).bounds(this.contentX + (bw + 4) * 3, ctrlY, bw, 20).build());

        this.addRenderableWidget(new VolumeSlider(this.contentX, ctrlY + 23, this.contentW, 18, cfg.musicVolume));

        int listTop = ctrlY + 78;
        int maxRows = Math.max(1, Math.min(4, (this.height - 12 - listTop) / 21));
        List<OmniHudConfig.SavedTrack> tracks = cfg.playlist;
        for (int i = 0; i < Math.min(maxRows, tracks.size()); i++) {
            final int idx = i;
            OmniHudConfig.SavedTrack track = tracks.get(i);
            int rowY = listTop + i * 21;
            this.addRenderableWidget(Button.builder(
                Component.literal("> " + trimText(track.title, 34)),
                b -> {
                    this.musicUrlBox.setValue(track.url);
                    this.savedUrlText = track.url;
                    player.playUrl(track.url, track.title);
                }
            ).bounds(this.contentX, rowY, this.contentW - 26, 19).build());

            this.addRenderableWidget(Button.builder(Component.literal("X"), b -> {
                cfg.playlist.remove(idx);
                cfg.save();
                this.init();
            }).bounds(this.contentX + this.contentW - 22, rowY, 22, 19).build());
        }
    }

    @Override
    public void renderBackground(GuiGraphics gg, int mouseX, int mouseY, float partialTick) {}

    @Override
    public void render(GuiGraphics gg, int mouseX, int mouseY, float partialTick) {
        UiTheme t = cfg.theme;

        gg.fill(0, 0, this.width, this.height, 0xCC0D1017);
        gg.fill(0, 0, this.sideW, this.height, 0xEE121620);
        gg.fill(this.sideW, 0, this.sideW + 1, this.height, 0xFF283040);

        drawScaledText(gg, "OmniHUD", 10, 9, 0xFFF1F5F9);
        gg.drawString(this.font, "v5.4 Horizon", 10, 22, t.isCustom() ? t.textAccent : 0xFF94A3B8, true);

        if (activeTab == TAB_THEMES) {
            renderThemesTab(gg, t);
        } else if (activeTab == TAB_COMMANDS) {
            renderCommandsTab(gg);
        } else if (activeTab == TAB_DISPLAY) {
            renderDisplayTab(gg);
        } else if (activeTab == TAB_HUD) {
            drawScaledText(gg, cfg.tr("การจัดวางปุ่ม & แถบ HUD", "HUD Presets & Layout Editor"), this.contentX, 12, 0xFFF1F5F9);
            gg.drawString(this.font, cfg.tr("เลือก Preset สำหรับคอมหรือมือถือ หรือกดปุ่มด้านล่างเพื่อลากวางเอง:", "Pick a layout preset or open the drag editor below:"), this.contentX, 32, 0xFF94A3B8, true);
        } else {
            renderMusicTab(gg, t);
        }

        super.render(gg, mouseX, mouseY, partialTick);
    }

    private void drawScaledText(GuiGraphics gg, String text, int x, int y, int color) {
        float s = Math.max(1.0f, Math.min(1.5f, cfg.uiTextScale));
        if (Math.abs(s - 1.0f) < 0.02f) {
            gg.drawString(this.font, text, x, y, color, true);
            return;
        }
        gg.pose().pushPose();
        gg.pose().translate(x, y, 0.0f);
        gg.pose().scale(s, s, 1.0f);
        gg.drawString(this.font, text, 0, 0, color, true);
        gg.pose().popPose();
    }

    private void renderCommandsTab(GuiGraphics gg) {
        drawScaledText(gg, cfg.tr("ศูนย์รวมคำสั่ง Minecraft & ชุด Crystal PvP", "All-Commands Center & Crystal PvP Kit"), this.contentX, 10, 0xFFF1F5F9);
        gg.drawString(this.font, cfg.tr("พิมพ์คำสั่งอิสระ (/time, /summon, /give, /tp) หรือกดปุ่มด่วนด้านล่าง:", "Type any /command or tap a quick action:"), this.contentX, 23, 0xFF94A3B8, true);
        ThemeRenderer.drawRectOutline(gg, this.contentX - 1, 33, this.contentW - 100, 22, 0xFF38BDF8);
        if (!cmdStatus.isEmpty()) {
            gg.drawString(this.font, trimText(cmdStatus, 58), this.contentX, this.height - 15, 0xFF38BDF8, true);
        }
    }

    private void renderThemesTab(GuiGraphics gg, UiTheme t) {
        drawScaledText(gg, cfg.tr("เลือกธีม UI ทั้งเกม (6 แบบ)", "Full-Game UI Themes (6 Presets)"), this.contentX, 12, 0xFFF1F5F9);

        UiTheme[] themes = UiTheme.values();
        int cols = 2, gap = 8;
        int cardW = (this.contentW - gap) / cols;
        int cardH = 22;
        int startY = 34;

        for (int i = 0; i < themes.length; i++) {
            UiTheme item = themes[i];
            int x = this.contentX + (i % cols) * (cardW + gap);
            int y = startY + (i / cols) * (cardH + 5);
            gg.fill(x, y, x + 18, y + cardH, item.panelBg);
            gg.fill(x + 12, y + 4, x + 16, y + cardH - 4, item.borderPrimary);
            ThemeRenderer.drawRectOutline(gg, x, y, 18, cardH, 0xFF0B0D12);
        }

        int prevY = startY + 3 * (cardH + 5) + 8;
        int prevH = this.height - prevY - 12;
        if (prevH >= 74) {
            ThemeRenderer.drawThemedPanel(gg, this.contentX, prevY, this.contentW, prevH, t, cfg.panelOpacity, cfg.glowEffects);
            gg.drawString(this.font, t.title + " - " + t.subtitle, this.contentX + 10, prevY + 7, t.isCustom() ? t.textAccent : 0xFF222222, t.isCustom());

            int craftX = this.contentX + 14;
            int craftY = prevY + 22;
            if (craftY + 54 <= prevY + prevH) {
                for (int r = 0; r < 3; r++) {
                    for (int c = 0; c < 3; c++) {
                        ThemeRenderer.drawThemedSlot(gg, craftX + c * 18, craftY + r * 18, t);
                    }
                }
                int ax = craftX + 60;
                int ay = craftY + 24;
                gg.fill(ax, ay, ax + 14, ay + 2, t.isCustom() ? 0xFF94A3B8 : 0xFF555555);
                ThemeRenderer.drawThemedSlot(gg, ax + 20, craftY + 18, t);
                ThemeRenderer.drawSlotHover(gg, ax + 20, craftY + 18, t);
            }

            int slots = this.contentW >= 290 ? 7 : 5;
            int hbW = slots * 16 + 4;
            int hbX = this.contentX + this.contentW - hbW - 14;
            int hbY = prevY + (prevH - 20) / 2;
            if (hbX > craftX + 106) {
                gg.fill(hbX, hbY, hbX + hbW, hbY + 20, ThemeRenderer.withAlpha(t.panelBg, 0.92f));
                ThemeRenderer.drawRectOutline(gg, hbX, hbY, hbW, 20, 0xFF0B0D12);
                for (int s = 0; s < slots; s++) {
                    int sx = hbX + 2 + s * 16;
                    ThemeRenderer.drawRectOutline(gg, sx, hbY + 2, 16, 16, s == 1 ? t.activeSlotGlow : t.slotBorder);
                }
            }
        }
    }

    private void renderDisplayTab(GuiGraphics gg) {
        drawScaledText(gg, cfg.tr("ตั้งค่าการแสดงผล & ล็อกของห้ามทิ้ง", "Display & No-Drop Lock Options"), this.contentX, 12, 0xFFF1F5F9);

        int rowH = this.height >= 260 ? 21 : 18;
        int gap = this.height >= 260 ? 3 : 2;
        int y = 32;

        String[] labels = {
            cfg.tr("ธีมกล่อง / โต๊ะคราฟต์ / กระเป๋า", "Container / Crafting Theme"),
            cfg.tr("ธีมแถบช่องเก็บของ (Hotbar)", "Hotbar Theme"),
            cfg.tr("ธีมปุ่มกดทั้งเกม", "Menu Buttons Theme"),
            cfg.tr("เส้นเน้นกรอบบนเมนู", "Subtle Header Accent"),
            cfg.tr("ปุ่มตั้งค่ามุมบนกระเป๋า", "Inventory Settings Button"),
            cfg.tr("ล็อกของในกระเป๋าห้ามทิ้ง (No-Drop)", "Lock Inventory Items (No-Drop)"),
            cfg.tr("รูปแบบเป้าเล็ง (Crosshair)", "Crosshair Style")
        };

        for (String lbl : labels) {
            gg.fill(this.contentX, y, this.contentX + this.contentW, y + rowH, 0xB8181C24);
            ThemeRenderer.drawRectOutline(gg, this.contentX, y, this.contentW, rowH, 0xFF283040);
            gg.drawString(this.font, lbl, this.contentX + 8, y + (rowH - 8) / 2, 0xFFE2E8F0, true);
            y += rowH + gap;
        }
    }

    private void renderMusicTab(GuiGraphics gg, UiTheme t) {
        drawScaledText(gg, cfg.tr("เครื่องเล่นเพลง YouTube เต็มเพลง", "YouTube Full-Song Audio Player"), this.contentX, 11, 0xFFF1F5F9);
        gg.drawString(this.font, cfg.tr("ช่องวางลิงก์ YouTube (คลิกช่องล่างแล้วกด Ctrl+V หรือ 'วางลิงก์'):", "Paste YouTube link below (Ctrl+V or 'Paste'):"), this.contentX, 28, 0xFF38BDF8, true);
        ThemeRenderer.drawRectOutline(gg, this.contentX - 1, 39, this.contentW - 154, 22, 0xFF38BDF8);

        int stY = 110;
        gg.fill(this.contentX, stY, this.contentX + this.contentW, stY + 28, 0xC8161A22);
        ThemeRenderer.drawRectOutline(gg, this.contentX, stY, this.contentW, 28, 0xFF2A3140);

        String title = player.getCurrentTitle().isEmpty() ? cfg.tr("ยังไม่ได้เลือกเพลง", "No track playing") : trimText(player.getCurrentTitle(), 40);
        String timeStr = formatTime((int) player.getPlayedSeconds()) + " / " + formatTime(player.getDurationSeconds());
        gg.drawString(this.font, title, this.contentX + 8, stY + 4, 0xFFF1F5F9, true);
        gg.drawString(this.font, player.getStatusMessage() + " [" + timeStr + "]", this.contentX + 8, stY + 15, t.isCustom() ? t.textAccent : 0xFF38BDF8, true);

        int barX = this.contentX + 8;
        int barY = stY + 25;
        int barW = this.contentW - 16;
        gg.fill(barX, barY, barX + barW, barY + 2, 0xFF2A3140);
        if (player.getDurationSeconds() > 0) {
            float ratio = Math.max(0f, Math.min(1f, player.getPlayedSeconds() / (float) player.getDurationSeconds()));
            gg.fill(barX, barY, barX + Math.round(barW * ratio), barY + 2, 0xFF38BDF8);
        }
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
