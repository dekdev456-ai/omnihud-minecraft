package com.omnihud.config;

public enum CrosshairStyle {
    VANILLA("ปกติ (Vanilla)"),
    FF_RED_DOT("Free Fire Red Dot"),
    CYBER_CIRCLE("Cyber Circle"),
    PRO_CROSS("Pro Esports Cross");

    public final String label;

    CrosshairStyle(String label) {
        this.label = label;
    }

    public CrosshairStyle next() {
        CrosshairStyle[] vals = values();
        return vals[(ordinal() + 1) % vals.length];
    }
}
