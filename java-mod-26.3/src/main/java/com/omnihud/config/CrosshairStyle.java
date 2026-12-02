package com.omnihud.config;

public enum CrosshairStyle {
    VANILLA("ปกติ (Vanilla)", "Vanilla Default"),
    FF_RED_DOT("จุดแดง Red Dot", "Red Dot"),
    CYBER_CIRCLE("วงกลม Cyber", "Cyber Ring"),
    PRO_CROSS("กากบาท Pro Cross", "Pro Cross");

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
