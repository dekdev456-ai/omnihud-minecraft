package com.omnihud.config;

public enum HudElementId {
    // Native Minecraft HUD bars (offsetX/offsetY are relative shifts from vanilla screen center/position)
    HOTBAR("แถบช่องเก็บของ", "Hotbar", true, "HOTBAR", 182, 22, 0f, 0f),
    HEALTH("หลอดหัวใจ", "Health", true, "HP", 81, 9, 0f, 0f),
    ARMOR("หลอดเกราะ", "Armor", true, "ARM", 81, 9, 0f, 0f),
    HUNGER("หลอดอาหาร", "Hunger", true, "FOOD", 81, 9, 0f, 0f),
    XP_BAR("หลอด EXP", "XP Bar", true, "XP", 182, 5, 0f, 0f),
    CROSSHAIR("เป้าเล็ง", "Crosshair", true, "+", 16, 16, 0f, 0f),
    EFFECTS("สถานะยา", "Effects", true, "FX", 54, 24, 0f, 0f),
    HUD_MUSIC("แถบเพลง YouTube", "Music Bar", true, "MUS", 150, 20, 0f, 0f),

    // Virtual clickable / touchable HUD buttons (offsetX/offsetY are normalized 0.0..1.0 screen coordinates)
    BTN_SETTINGS("ปุ่มตั้งค่า", "Settings", false, "SET", 24, 24, 0.95f, 0.06f),
    BTN_MUSIC("ปุ่มเปิดเพลง", "Music", false, "MUS", 24, 24, 0.89f, 0.06f),
    BTN_ATTACK("ปุ่มโจมตี / ขุด", "Attack", false, "ATK", 46, 46, 0.87f, 0.62f),
    BTN_USE("ปุ่มวาง / ใช้", "Use/Place", false, "USE", 38, 38, 0.77f, 0.74f),
    BTN_JUMP("ปุ่มกระโดด", "Jump", false, "JMP", 36, 36, 0.90f, 0.80f),
    BTN_SNEAK("ปุ่มย่อง", "Sneak", false, "SNK", 30, 30, 0.79f, 0.86f),
    BTN_SPRINT("ปุ่มวิ่ง", "Sprint", false, "RUN", 30, 30, 0.14f, 0.56f),
    BTN_INVENTORY("ปุ่มกระเป๋า", "Inventory", false, "BAG", 28, 28, 0.93f, 0.24f),
    BTN_OFFHAND("ปุ่มสลับมือ", "Offhand", false, "OFF", 28, 28, 0.75f, 0.55f),
    BTN_DROP("ปุ่มทิ้งของ", "Drop", false, "DRP", 26, 26, 0.93f, 0.36f),
    BTN_DPAD("ปุ่มเดินหน้า", "Move", false, "MOV", 44, 44, 0.14f, 0.76f);

    public static final HudElementId[] ALL = values();
    public static final HudElementId[] TOUCH_BUTTONS;
    static {
        java.util.List<HudElementId> touch = new java.util.ArrayList<>();
        for (HudElementId id : ALL) {
            if (!id.nativeBar) touch.add(id);
        }
        TOUCH_BUTTONS = touch.toArray(new HudElementId[0]);
    }

    public final String displayName;
    public final String displayNameEn;
    public final boolean nativeBar;
    public final String icon;
    public final int baseWidth;
    public final int baseHeight;
    public final float defaultX;
    public final float defaultY;

    HudElementId(String displayName, String displayNameEn, boolean nativeBar, String icon, int baseWidth, int baseHeight, float defaultX, float defaultY) {
        this.displayName = displayName;
        this.displayNameEn = displayNameEn;
        this.nativeBar = nativeBar;
        this.icon = icon;
        this.baseWidth = baseWidth;
        this.baseHeight = baseHeight;
        this.defaultX = defaultX;
        this.defaultY = defaultY;
    }

    public String getLabel(boolean english) {
        return english ? displayNameEn : displayName;
    }

    public ElementTransform createDefaultTransform(boolean enableTouchButtons) {
        boolean visible = this.nativeBar || enableTouchButtons;
        return new ElementTransform(defaultX, defaultY, 1.0f, 0.88f, visible, this == BTN_SNEAK || this == BTN_SPRINT);
    }
}
