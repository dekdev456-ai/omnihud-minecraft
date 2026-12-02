package com.omnihud.config;

import java.util.Map;

public enum HudPreset {
    PC_ESPORTS("PC มาตรฐาน", "PC Standard"),
    FREEFIRE_2_FINGER("มือถือ 2 นิ้ว", "Mobile 2-Finger"),
    FREEFIRE_3_CLAW("มือถือ 3 นิ้ว", "Mobile 3-Claw"),
    FREEFIRE_4_CLAW("มือถือ 4 นิ้ว", "Mobile 4-Claw");

    public final String label;
    public final String labelEn;

    HudPreset(String label, String labelEn) {
        this.label = label;
        this.labelEn = labelEn;
    }

    public String getLabel(boolean english) {
        return english ? labelEn : label;
    }

    public void applyTo(Map<HudElementId, ElementTransform> map) {
        boolean showTouch = this != PC_ESPORTS;
        for (HudElementId id : HudElementId.values()) {
            map.put(id, id.createDefaultTransform(showTouch));
        }

        switch (this) {
            case PC_ESPORTS -> {
                set(map, HudElementId.BTN_SETTINGS, 0.96f, 0.05f, 0.9f, 0.75f, false);
                set(map, HudElementId.BTN_MUSIC, 0.91f, 0.05f, 0.9f, 0.75f, false);
            }
            case FREEFIRE_2_FINGER -> {
                set(map, HudElementId.HOTBAR, 0f, -0.06f, 1.0f, 0.95f, true);
                set(map, HudElementId.HEALTH, 0f, -0.06f, 1.0f, 0.95f, true);
                set(map, HudElementId.ARMOR, 0f, -0.06f, 1.0f, 0.95f, true);
                set(map, HudElementId.HUNGER, 0f, -0.06f, 1.0f, 0.95f, true);
                set(map, HudElementId.XP_BAR, 0f, -0.06f, 1.0f, 0.95f, true);

                set(map, HudElementId.BTN_DPAD, 0.13f, 0.76f, 1.1f, 0.85f, true);
                set(map, HudElementId.BTN_SPRINT, 0.13f, 0.54f, 0.95f, 0.85f, true);
                set(map, HudElementId.BTN_ATTACK, 0.86f, 0.60f, 1.25f, 0.92f, true);
                set(map, HudElementId.BTN_USE, 0.75f, 0.72f, 1.05f, 0.88f, true);
                set(map, HudElementId.BTN_JUMP, 0.90f, 0.81f, 1.08f, 0.90f, true);
                set(map, HudElementId.BTN_SNEAK, 0.78f, 0.87f, 0.95f, 0.85f, true);
                set(map, HudElementId.BTN_INVENTORY, 0.93f, 0.22f, 0.95f, 0.85f, true);
                set(map, HudElementId.BTN_OFFHAND, 0.76f, 0.52f, 0.9f, 0.82f, true);
                set(map, HudElementId.BTN_DROP, 0.93f, 0.35f, 0.9f, 0.80f, true);
                set(map, HudElementId.BTN_SETTINGS, 0.95f, 0.06f, 0.95f, 0.85f, true);
            }
            case FREEFIRE_3_CLAW -> {
                set(map, HudElementId.HOTBAR, 0f, -0.08f, 0.95f, 0.95f, true);
                set(map, HudElementId.HEALTH, 0f, -0.08f, 0.95f, 0.95f, true);
                set(map, HudElementId.ARMOR, 0f, -0.08f, 0.95f, 0.95f, true);
                set(map, HudElementId.HUNGER, 0f, -0.08f, 0.95f, 0.95f, true);
                set(map, HudElementId.XP_BAR, 0f, -0.08f, 0.95f, 0.95f, true);

                set(map, HudElementId.BTN_ATTACK, 0.14f, 0.22f, 1.25f, 0.92f, true);
                set(map, HudElementId.BTN_DPAD, 0.14f, 0.76f, 1.05f, 0.85f, true);
                set(map, HudElementId.BTN_SPRINT, 0.25f, 0.62f, 0.9f, 0.82f, true);
                set(map, HudElementId.BTN_JUMP, 0.88f, 0.68f, 1.12f, 0.90f, true);
                set(map, HudElementId.BTN_USE, 0.77f, 0.74f, 1.08f, 0.88f, true);
                set(map, HudElementId.BTN_SNEAK, 0.88f, 0.85f, 1.0f, 0.85f, true);
                set(map, HudElementId.BTN_INVENTORY, 0.93f, 0.22f, 0.95f, 0.85f, true);
                set(map, HudElementId.BTN_OFFHAND, 0.80f, 0.50f, 0.9f, 0.82f, true);
                set(map, HudElementId.BTN_DROP, 0.93f, 0.35f, 0.9f, 0.80f, true);
                set(map, HudElementId.BTN_SETTINGS, 0.95f, 0.06f, 0.95f, 0.85f, true);
            }
            case FREEFIRE_4_CLAW -> {
                set(map, HudElementId.HOTBAR, 0f, -0.10f, 0.92f, 0.95f, true);
                set(map, HudElementId.HEALTH, 0f, -0.10f, 0.92f, 0.95f, true);
                set(map, HudElementId.ARMOR, 0f, -0.10f, 0.92f, 0.95f, true);
                set(map, HudElementId.HUNGER, 0f, -0.10f, 0.92f, 0.95f, true);
                set(map, HudElementId.XP_BAR, 0f, -0.10f, 0.92f, 0.95f, true);

                set(map, HudElementId.BTN_ATTACK, 0.13f, 0.20f, 1.25f, 0.92f, true);
                set(map, HudElementId.BTN_JUMP, 0.85f, 0.20f, 1.15f, 0.90f, true);
                set(map, HudElementId.BTN_SNEAK, 0.75f, 0.24f, 0.95f, 0.86f, true);
                set(map, HudElementId.BTN_DPAD, 0.14f, 0.76f, 1.05f, 0.85f, true);
                set(map, HudElementId.BTN_SPRINT, 0.26f, 0.64f, 0.9f, 0.82f, true);
                set(map, HudElementId.BTN_USE, 0.86f, 0.66f, 1.15f, 0.90f, true);
                set(map, HudElementId.BTN_OFFHAND, 0.75f, 0.76f, 0.95f, 0.84f, true);
                set(map, HudElementId.BTN_INVENTORY, 0.91f, 0.43f, 0.95f, 0.85f, true);
                set(map, HudElementId.BTN_DROP, 0.91f, 0.84f, 0.9f, 0.80f, true);
                set(map, HudElementId.BTN_SETTINGS, 0.96f, 0.06f, 0.9f, 0.85f, true);
            }
        }
    }

    private static void set(Map<HudElementId, ElementTransform> map, HudElementId id, float x, float y, float scale, float opacity, boolean visible) {
        ElementTransform t = map.get(id);
        if (t == null) {
            t = id.createDefaultTransform(visible);
            map.put(id, t);
        }
        t.offsetX = x;
        t.offsetY = y;
        t.scale = scale;
        t.opacity = opacity;
        t.visible = visible;
        t.clamp(id.nativeBar);
    }
}
