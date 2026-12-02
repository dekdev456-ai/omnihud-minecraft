package com.omnihud.theme;

public enum UiTheme {
    CYBER_NEON(
        "Neon Strike", "Free Fire Esports",
        0xFF0E1528, 0xFF141F38,
        0xFF00F0FF, 0xFFFFB800,
        0xE8111A30, 0xFF2D4F7A, 0x6600F0FF, 0xFFFFB800,
        0xEB152342, 0xF51D3663,
        0xFFEBF6FF, 0xFF00F0FF,
        0.58f, 0.72f, 0.96f
    ),
    DARK_GLASS(
        "Obsidian Glass", "เรียบหรูโปร่งแสง",
        0xFF12151C, 0xFF1A1F2B,
        0xFFD8E2F0, 0xFF7A8CA8,
        0xDC0F1219, 0xFF4A566B, 0x55B5D8FF, 0xFFE6F0FF,
        0xE61B202B, 0xF2283042,
        0xFFEEF2F8, 0xFFB5D8FF,
        0.48f, 0.52f, 0.60f
    ),
    CRIMSON_FIRE(
        "Booyah Crimson", "แดง-ส้มดุดัน",
        0xFF1C0C10, 0xFF291117,
        0xFFFF3B30, 0xFFFF9500,
        0xE816090D, 0xFF7D232A, 0x66FF6A33, 0xFFFF9500,
        0xEB2E1218, 0xF54D1B24,
        0xFFFFEFEA, 0xFFFF9500,
        0.92f, 0.45f, 0.48f
    ),
    ROYAL_GOLD(
        "Royal Fantasy", "ทองหรูหรา RPG",
        0xFF1E1610, 0xFF2B1F16,
        0xFFF5C542, 0xFFA87825,
        0xE817100B, 0xFF805C24, 0x55F5C542, 0xFFFFE066,
        0xEB2E2116, 0xF5453220,
        0xFFFAF0D8, 0xFFF5C542,
        0.92f, 0.78f, 0.50f
    ),
    SAKURA_PASTEL(
        "Sakura Blossom", "ซากุระพาสเทล",
        0xFF2A1826, 0xFF382133,
        0xFFFF85B3, 0xFFFFF0F6,
        0xE822121F, 0xFF964E75, 0x66FF9EC4, 0xFFFFB8D5,
        0xEB3D2237, 0xF557304F,
        0xFFFFF0F6, 0xFFFF85B3,
        0.95f, 0.68f, 0.84f
    ),
    VANILLA_CLASSIC(
        "Vanilla Default", "ธีมดั้งเดิมเกม",
        0xFFC6C6C6, 0xFFC6C6C6,
        0xFFFFFFFF, 0xFF555555,
        0xFF8B8B8B, 0xFF373737, 0x66FFFFFF, 0xFFFFFFFF,
        0xFF7E7E7E, 0xFF959EE3,
        0xFFFFFFFF, 0xFFFFFFA0,
        1.0f, 1.0f, 1.0f
    );

    public final String title;
    public final String subtitle;
    public final int panelBg;
    public final int panelInner;
    public final int borderPrimary;
    public final int borderSecondary;
    public final int slotBg;
    public final int slotBorder;
    public final int slotHover;
    public final int activeSlotGlow;
    public final int buttonBg;
    public final int buttonHover;
    public final int textPrimary;
    public final int textAccent;
    public final float tintR;
    public final float tintG;
    public final float tintB;

    UiTheme(
        String title, String subtitle,
        int panelBg, int panelInner,
        int borderPrimary, int borderSecondary,
        int slotBg, int slotBorder, int slotHover, int activeSlotGlow,
        int buttonBg, int buttonHover,
        int textPrimary, int textAccent,
        float tintR, float tintG, float tintB
    ) {
        this.title = title;
        this.subtitle = subtitle;
        this.panelBg = panelBg;
        this.panelInner = panelInner;
        this.borderPrimary = borderPrimary;
        this.borderSecondary = borderSecondary;
        this.slotBg = slotBg;
        this.slotBorder = slotBorder;
        this.slotHover = slotHover;
        this.activeSlotGlow = activeSlotGlow;
        this.buttonBg = buttonBg;
        this.buttonHover = buttonHover;
        this.textPrimary = textPrimary;
        this.textAccent = textAccent;
        this.tintR = tintR;
        this.tintG = tintG;
        this.tintB = tintB;
    }

    public boolean isCustom() {
        return this != VANILLA_CLASSIC;
    }
}
