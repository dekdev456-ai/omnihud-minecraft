package com.omnihud.config;

public enum CrosshairStyle {
    VANILLA("ปกติ (Vanilla)", "Vanilla Default"),
    CLASSIC_PLUS("กากบาทคมชัด (Sharp Plus)", "Sharp Plus"),
    SMALL_CROSS("กากบาทเล็ก (Small Cross)", "Small Cross"),
    SQUARE_FRAME("กรอบสี่เหลี่ยม (Square)", "Square Reticle");

    public final String label;
    public final String labelEn;

    CrosshairStyle(String label, String labelEn) {
        this.label = label;
        this.labelEn = labelEn;
    }

    public String getLabel(boolean english) {
        return english ? labelEn : label;
    }

    public CrosshairStyle next() {
        CrosshairStyle[] vals = values();
        return vals[(ordinal() + 1) % vals.length];
    }
}
