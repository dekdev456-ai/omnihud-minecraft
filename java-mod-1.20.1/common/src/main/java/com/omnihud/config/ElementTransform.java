package com.omnihud.config;

public class ElementTransform {
    public float offsetX;
    public float offsetY;
    public float scale;
    public float opacity;
    public boolean visible;
    public boolean toggleMode;

    public ElementTransform() {
        this(0f, 0f, 1.0f, 0.9f, true, false);
    }

    public ElementTransform(float offsetX, float offsetY, float scale, float opacity, boolean visible, boolean toggleMode) {
        this.offsetX = offsetX;
        this.offsetY = offsetY;
        this.scale = scale;
        this.opacity = opacity;
        this.visible = visible;
        this.toggleMode = toggleMode;
    }

    public ElementTransform copy() {
        return new ElementTransform(offsetX, offsetY, scale, opacity, visible, toggleMode);
    }

    public void clamp(boolean nativeBar) {
        if (nativeBar) {
            offsetX = Math.max(-0.85f, Math.min(0.85f, offsetX));
            offsetY = Math.max(-0.85f, Math.min(0.85f, offsetY));
        } else {
            offsetX = Math.max(0.03f, Math.min(0.97f, offsetX));
            offsetY = Math.max(0.04f, Math.min(0.96f, offsetY));
        }
        scale = Math.max(0.5f, Math.min(2.5f, scale));
        opacity = Math.max(0.15f, Math.min(1.0f, opacity));
    }
}
