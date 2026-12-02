package com.omnihud.screen;

import com.omnihud.config.ElementTransform;
import com.omnihud.config.HudElementId;
import com.omnihud.config.HudPreset;
import com.omnihud.config.OmniHudConfig;
import com.omnihud.hud.HudTransformHelper;
import com.omnihud.theme.ThemeRenderer;
import com.omnihud.theme.UiTheme;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import org.lwjgl.glfw.GLFW;

public class HudLayoutEditorScreen extends Screen {
    private final Screen parent;
    private final OmniHudConfig cfg = OmniHudConfig.get();

    private HudElementId selected = HudElementId.BTN_ATTACK;
    private boolean draggingElement = false;
    private double dragStartMouseX, dragStartMouseY;
    private float dragStartOffsetX, dragStartOffsetY;

    private int boxX = 12;
    private int boxY = 36;
    private final int boxW = 204;
    private boolean boxCollapsed = false;
    private boolean draggingBox = false;
    private int boxDragOffsetX, boxDragOffsetY;

    public HudLayoutEditorScreen(Screen parent) {
        super(Component.literal("Custom HUD Editor"));
        this.parent = parent;
    }

    @Override
    protected void init() {
        rebuildInspectorButtons();
    }

    private void rebuildInspectorButtons() {
        this.clearWidgets();

        int topY = 6;
        int x = 8;
        for (HudPreset preset : HudPreset.values()) {
            int w = 78;
            if (x + w < this.width - 150) {
                this.addRenderableWidget(Button.builder(Component.literal(shortPresetName(preset)), b -> {
                    cfg.applyPreset(preset);
                    rebuildInspectorButtons();
                }).bounds(x, topY, w, 18).build());
                x += w + 4;
            }
        }

        this.addRenderableWidget(Button.builder(
            Component.literal("Grid: " + (cfg.snapToGrid ? "ON" : "OFF")),
            b -> {
                cfg.snapToGrid = !cfg.snapToGrid;
                b.setMessage(Component.literal("Grid: " + (cfg.snapToGrid ? "ON" : "OFF")));
            }
        ).bounds(this.width - 148, topY, 64, 18).build());

        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("บันทึก", "Save")),
            b -> {
                cfg.save();
                this.onClose();
            }
        ).bounds(this.width - 80, topY, 72, 18).build());

        int boxH = boxCollapsed ? 22 : 148;
        boxX = Math.max(4, Math.min(this.width - boxW - 4, boxX));
        boxY = Math.max(28, Math.min(this.height - boxH - 4, boxY));

        this.addRenderableWidget(Button.builder(
            Component.literal(boxCollapsed ? "+" : "-"),
            b -> {
                boxCollapsed = !boxCollapsed;
                rebuildInspectorButtons();
            }
        ).bounds(boxX + boxW - 22, boxY + 2, 18, 16).build());

        if (boxCollapsed) return;

        int ix = boxX + 8;
        int iy = boxY + 34;

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("ขนาด -", "Size -")), b -> adjustScale(-0.1f)).bounds(ix, iy, 58, 18).build());
        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("ขนาด +", "Size +")), b -> adjustScale(0.1f)).bounds(ix + 130, iy, 58, 18).build());

        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("โปร่ง -", "Alpha -")), b -> adjustOpacity(-0.1f)).bounds(ix, iy + 22, 58, 18).build());
        this.addRenderableWidget(Button.builder(Component.literal(cfg.tr("โปร่ง +", "Alpha +")), b -> adjustOpacity(0.1f)).bounds(ix + 130, iy + 22, 58, 18).build());

        this.addRenderableWidget(Button.builder(Component.literal("<"), b -> nudge(-2, 0)).bounds(ix, iy + 46, 26, 18).build());
        this.addRenderableWidget(Button.builder(Component.literal("^"), b -> nudge(0, -2)).bounds(ix + 28, iy + 46, 26, 18).build());
        this.addRenderableWidget(Button.builder(Component.literal("v"), b -> nudge(0, 2)).bounds(ix + 56, iy + 46, 26, 18).build());
        this.addRenderableWidget(Button.builder(Component.literal(">"), b -> nudge(2, 0)).bounds(ix + 84, iy + 46, 26, 18).build());

        ElementTransform selT = cfg.getTransform(selected);
        this.addRenderableWidget(Button.builder(
            Component.literal(selT.visible ? cfg.tr("แสดง", "Shown") : cfg.tr("ซ่อน", "Hidden")),
            b -> {
                selT.visible = !selT.visible;
                b.setMessage(Component.literal(selT.visible ? cfg.tr("แสดง", "Shown") : cfg.tr("ซ่อน", "Hidden")));
            }
        ).bounds(ix + 114, iy + 46, 74, 18).build());

        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("ถัดไป >", "Next >")),
            b -> {
                HudElementId[] vals = HudElementId.ALL;
                selected = vals[(selected.ordinal() + 1) % vals.length];
                rebuildInspectorButtons();
            }
        ).bounds(ix, iy + 70, 58, 18).build());

        this.addRenderableWidget(Button.builder(
            Component.literal(cfg.tr("รีเซ็ต", "Reset")),
            b -> {
                cfg.resetElement(selected);
                rebuildInspectorButtons();
            }
        ).bounds(ix + 62, iy + 70, 60, 18).build());

        this.addRenderableWidget(Button.builder(
            Component.literal(selected.nativeBar ? "HUD" : (selT.toggleMode ? cfg.tr("สลับ", "Toggle") : cfg.tr("ค้าง", "Hold"))),
            b -> {
                if (!selected.nativeBar) {
                    selT.toggleMode = !selT.toggleMode;
                    b.setMessage(Component.literal(selT.toggleMode ? cfg.tr("สลับ", "Toggle") : cfg.tr("ค้าง", "Hold")));
                }
            }
        ).bounds(ix + 126, iy + 70, 62, 18).build());
    }

    private String shortPresetName(HudPreset p) {
        return switch (p) {
            case PC_STANDARD -> "PC";
            case MOBILE_2_FINGER -> cfg.tr("2 นิ้ว", "2-Finger");
            case MOBILE_3_CLAW -> cfg.tr("3 นิ้ว", "3-Claw");
            case MOBILE_4_CLAW -> cfg.tr("4 นิ้ว", "4-Claw");
        };
    }

    private void adjustScale(float delta) {
        ElementTransform t = cfg.getTransform(selected);
        t.scale += delta;
        t.clamp(selected.nativeBar);
    }

    private void adjustOpacity(float delta) {
        ElementTransform t = cfg.getTransform(selected);
        t.opacity += delta;
        t.clamp(selected.nativeBar);
    }

    private void nudge(int px, int py) {
        ElementTransform t = cfg.getTransform(selected);
        t.offsetX += px / (float) Math.max(1, this.width);
        t.offsetY += py / (float) Math.max(1, this.height);
        t.clamp(selected.nativeBar);
    }

    private float[] getElementCenter(HudElementId id) {
        ElementTransform t = cfg.getTransform(id);
        if (id.nativeBar) {
            float[] base = HudTransformHelper.getElementPivot(id, this.width, this.height);
            return new float[]{base[0] + t.offsetX * this.width, base[1] + t.offsetY * this.height};
        }
        return new float[]{t.offsetX * this.width, t.offsetY * this.height};
    }

    private HudElementId hitTestElement(double mx, double my) {
        for (int pass = 0; pass < 2; pass++) {
            boolean wantNative = (pass == 1);
            for (HudElementId id : HudElementId.ALL) {
                if (id.nativeBar != wantNative) continue;
                ElementTransform t = cfg.getTransform(id);
                float[] center = getElementCenter(id);
                float halfW = (id.baseWidth * t.scale) / 2f + 6f;
                float halfH = (id.baseHeight * t.scale) / 2f + 6f;
                if (mx >= center[0] - halfW && mx <= center[0] + halfW
                    && my >= center[1] - halfH && my <= center[1] + halfH) {
                    return id;
                }
            }
        }
        return null;
    }

    @Override
    public boolean mouseClicked(double mouseX, double mouseY, int button) {
        if (super.mouseClicked(mouseX, mouseY, button)) {
            return true;
        }
        if (button == 0) {
            if (mouseX >= boxX && mouseX <= boxX + boxW && mouseY >= boxY && mouseY <= boxY + 20) {
                draggingBox = true;
                boxDragOffsetX = (int) mouseX - boxX;
                boxDragOffsetY = (int) mouseY - boxY;
                return true;
            }
            int boxH = boxCollapsed ? 22 : 148;
            if (mouseX >= boxX && mouseX <= boxX + boxW && mouseY >= boxY && mouseY <= boxY + boxH) {
                return true;
            }

            HudElementId hit = hitTestElement(mouseX, mouseY);
            if (hit != null) {
                selected = hit;
                draggingElement = true;
                ElementTransform t = cfg.getTransform(hit);
                dragStartMouseX = mouseX;
                dragStartMouseY = mouseY;
                dragStartOffsetX = t.offsetX;
                dragStartOffsetY = t.offsetY;
                rebuildInspectorButtons();
                return true;
            }
        }
        return false;
    }

    @Override
    public boolean mouseDragged(double mouseX, double mouseY, int button, double dragX, double dragY) {
        if (draggingBox) {
            boxX = (int) mouseX - boxDragOffsetX;
            boxY = (int) mouseY - boxDragOffsetY;
            rebuildInspectorButtons();
            return true;
        }
        if (draggingElement) {
            double dx = mouseX - dragStartMouseX;
            double dy = mouseY - dragStartMouseY;
            if (cfg.snapToGrid) {
                dx = Math.round(dx / 4.0) * 4.0;
                dy = Math.round(dy / 4.0) * 4.0;
            }
            ElementTransform t = cfg.getTransform(selected);
            t.offsetX = dragStartOffsetX + (float) (dx / Math.max(1, this.width));
            t.offsetY = dragStartOffsetY + (float) (dy / Math.max(1, this.height));
            t.clamp(selected.nativeBar);
            return true;
        }
        return super.mouseDragged(mouseX, mouseY, button, dragX, dragY);
    }

    @Override
    public boolean mouseReleased(double mouseX, double mouseY, int button) {
        if (draggingBox || draggingElement) {
            draggingBox = false;
            draggingElement = false;
            cfg.save();
            return true;
        }
        return super.mouseReleased(mouseX, mouseY, button);
    }

    @Override
    public void renderBackground(GuiGraphics gg, int mouseX, int mouseY, float partialTick) {}

    @Override
    public void render(GuiGraphics gg, int mouseX, int mouseY, float partialTick) {
        UiTheme theme = cfg.theme;

        gg.fill(0, 0, this.width, this.height, 0xC80C1018);
        int gridCol = 0x14FFFFFF;
        for (int gx = 0; gx < this.width; gx += 32) {
            gg.fill(gx, 0, gx + 1, this.height, gridCol);
        }
        for (int gy = 0; gy < this.height; gy += 32) {
            gg.fill(0, gy, this.width, gy + 1, gridCol);
        }
        gg.fill(this.width / 2, 0, this.width / 2 + 1, this.height, 0x4438BDF8);
        gg.fill(0, this.height / 2, this.width, this.height / 2 + 1, 0x4438BDF8);

        for (HudElementId id : HudElementId.ALL) {
            ElementTransform t = cfg.getTransform(id);
            float[] center = getElementCenter(id);
            if (id.nativeBar) {
                drawNativeBarPreview(gg, id, center[0], center[1], t, id == selected, theme);
            } else {
                float alpha = t.visible ? t.opacity : 0.25f;
                ThemeRenderer.drawVirtualHudButton(gg, this.font, id, center[0], center[1], t.scale, alpha, false, id == selected, theme);
                if (!t.visible) {
                    gg.drawCenteredString(this.font, cfg.tr("ซ่อน", "Hide"), Math.round(center[0]), Math.round(center[1]) + 10, 0xFFFF5555);
                }
            }
        }

        gg.fill(0, 0, this.width, 28, ThemeRenderer.withAlpha(theme.panelBg, 0.95f));
        gg.fill(0, 27, this.width, 28, theme.borderPrimary);

        int boxH = boxCollapsed ? 22 : 148;
        ThemeRenderer.drawThemedPanel(gg, boxX, boxY, boxW, boxH, theme, 0.94f, cfg.glowEffects);
        gg.drawString(this.font, cfg.tr("[ลาก] ", "[Drag] ") + shortElementTitle(selected.getLabel(cfg.englishUi)), boxX + 6, boxY + 6, theme.textAccent, true);

        if (!boxCollapsed) {
            ElementTransform selT = cfg.getTransform(selected);
            int iy = boxY + 24;
            gg.drawString(this.font, selected.getLabel(cfg.englishUi), boxX + 8, iy, 0xFFF4F8FF, true);
            int scalePct = Math.round(selT.scale * 100f);
            int opPct = Math.round(selT.opacity * 100f);
            gg.drawCenteredString(this.font, scalePct + "%", boxX + boxW / 2, iy + 15, theme.textAccent);
            gg.drawCenteredString(this.font, opPct + "%", boxX + boxW / 2, iy + 37, theme.textAccent);
        }

        super.render(gg, mouseX, mouseY, partialTick);
    }

    private void drawNativeBarPreview(GuiGraphics gg, HudElementId id, float cx, float cy, ElementTransform t, boolean isSelected, UiTheme theme) {
        int w = Math.max(14, Math.round(id.baseWidth * t.scale));
        int h = Math.max(10, Math.round(id.baseHeight * t.scale));
        int x = Math.round(cx - w / 2f);
        int y = Math.round(cy - h / 2f);

        float alpha = t.visible ? t.opacity : 0.25f;
        int bg = ThemeRenderer.withAlpha(theme.panelInner, alpha);
        int border = isSelected ? 0xFFFFEA00 : ThemeRenderer.withAlpha(theme.borderPrimary, alpha);

        gg.fill(x, y, x + w, y + h, bg);
        ThemeRenderer.drawRectOutline(gg, x, y, w, h, border);
        if (isSelected) {
            ThemeRenderer.drawRectOutline(gg, x - 2, y - 2, w + 4, h + 4, 0xFFFFEA00);
        }
        gg.drawCenteredString(this.font, id.icon + (t.visible ? "" : " (" + cfg.tr("ซ่อน", "Hide") + ")"), Math.round(cx), Math.round(cy) - 4, isSelected ? 0xFFFFEA00 : 0xFFF4F8FF);
    }

    private static String shortElementTitle(String s) {
        return s.length() > 16 ? s.substring(0, 16) + "..." : s;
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
            this.minecraft.setScreen(parent);
        }
    }
}
