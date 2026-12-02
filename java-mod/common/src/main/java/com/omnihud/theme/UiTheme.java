package com.omnihud.theme;

public enum UiTheme {
    CYBER_NEON(
        "Midnight Slate", "Blue-Slate Dark Mode",
        0xFF1E222A, 0xFF181B22,
        0xFF38BDF8, 0xFF333A48,
        0xF014171D, 0xFF2D3442, 0x4438BDF8, 0xFF38BDF8,
        0xEE252A34, 0xF52F3746,
        0xFFECEFF4, 0xFF38BDF8,
        0.55f, 0.62f, 0.72f
    ),
    DARK_GLASS(
        "Obsidian Dark", "Minimal Charcoal Dark",
        0xFF242424, 0xFF1C1C1C,
        0xFFE2E8F0, 0xFF3A3A3A,
        0xF0181818, 0xFF323232, 0x38FFFFFF, 0xFFE2E8F0,
        0xEE2C2C2C, 0xF5383838,
        0xFFF1F5F9, 0xFFE2E8F0,
        0.48f, 0.50f, 0.52f
    ),
    CRIMSON_FIRE(
        "Crimson Velvet", "Matte Ruby Dark",
        0xFF26191D, 0xFF1D1316,
        0xFFFB7185, 0xFF402A31,
        0xF01A1014, 0xFF38242A, 0x44FB7185, 0xFFFB7185,
        0xEE301F24, 0xF53E282F,
        0xFFFFF1F2, 0xFFFB7185,
        0.72f, 0.42f, 0.46f
    ),
    ROYAL_GOLD(
        "Nordic Gold", "Warm Walnut & Amber",
        0xFF241F1A, 0xFF1B1713,
        0xFFFBBF24, 0xFF3D342B,
        0xF0191511, 0xFF362D24, 0x44FBBF24, 0xFFFBBF24,
        0xEE2E2720, 0xF53B3229,
        0xFFFEF3C7, 0xFFFBBF24,
        0.74f, 0.64f, 0.48f
    ),
    SAKURA_PASTEL(
        "Sakura Night", "Soft Plum & Rose",
        0xFF251D29, 0xFF1C151F,
        0xFFF472B6, 0xFF3D3044,
        0xF01A141D, 0xFF362A3C, 0x44F472B6, 0xFFF472B6,
        0xEE2F2434, 0xF53C2E43,
        0xFFFDF2F8, 0xFFF472B6,
        0.72f, 0.55f, 0.68f
    ),
    VANILLA_CLASSIC(
        "Vanilla Classic", "Default Minecraft",
        0xFFC6C6C6, 0xFFC6C6C6,
        0xFFFFFFFF, 0xFF555555,
        0xFF8B8B8B, 0xFF373737, 0x55FFFFFF, 0xFFFFFFFF,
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
