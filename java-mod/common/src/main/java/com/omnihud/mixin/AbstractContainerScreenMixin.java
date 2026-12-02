package com.omnihud.mixin;

import com.mojang.blaze3d.systems.RenderSystem;
import com.omnihud.config.OmniHudConfig;
import com.omnihud.screen.OmniHudMainScreen;
import com.omnihud.theme.ThemeRenderer;
import com.omnihud.theme.UiTheme;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.world.inventory.Slot;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(AbstractContainerScreen.class)
public abstract class AbstractContainerScreenMixin extends Screen {
    @Shadow protected int leftPos;
    @Shadow protected int topPos;
    @Shadow protected int imageWidth;
    @Shadow protected int imageHeight;

    protected AbstractContainerScreenMixin(Component title) {
        super(title);
    }

    @Inject(method = "init", at = @At("TAIL"))
    private void omnihud$addContainerGearButton(CallbackInfo ci) {
        OmniHudConfig cfg = OmniHudConfig.get();
        if (!cfg.showContainerGearButton) return;

        int gx = this.leftPos + this.imageWidth - 16;
        int gy = Math.max(2, this.topPos - 15);
        this.addRenderableWidget(
            Button.builder(Component.literal("⚙"), b -> {
                if (this.minecraft != null) {
                    this.minecraft.setScreen(new OmniHudMainScreen(this));
                }
            }).bounds(gx, gy, 16, 14).build()
        );
    }

    @Inject(
        method = "renderBackground",
        at = @At(
            value = "INVOKE",
            target = "Lnet/minecraft/client/gui/screens/inventory/AbstractContainerScreen;renderBg(Lnet/minecraft/client/gui/GuiGraphics;FII)V",
            shift = At.Shift.BEFORE
        )
    )
    private void omnihud$beforeRenderBg(GuiGraphics gg, int mouseX, int mouseY, float partialTick, CallbackInfo ci) {
        OmniHudConfig cfg = OmniHudConfig.get();
        if (cfg.themeContainers && cfg.theme.isCustom()) {
            UiTheme t = cfg.theme;
            RenderSystem.enableBlend();
            RenderSystem.setShaderColor(t.tintR, t.tintG, t.tintB, cfg.panelOpacity);
        }
    }

    @Inject(
        method = "renderBackground",
        at = @At(
            value = "INVOKE",
            target = "Lnet/minecraft/client/gui/screens/inventory/AbstractContainerScreen;renderBg(Lnet/minecraft/client/gui/GuiGraphics;FII)V",
            shift = At.Shift.AFTER
        )
    )
    private void omnihud$afterRenderBg(GuiGraphics gg, int mouseX, int mouseY, float partialTick, CallbackInfo ci) {
        RenderSystem.setShaderColor(1.0f, 1.0f, 1.0f, 1.0f);
        OmniHudConfig cfg = OmniHudConfig.get();
        if (cfg.themeContainers && cfg.theme.isCustom()) {
            UiTheme t = cfg.theme;
            ThemeRenderer.drawRectOutline(gg, leftPos, topPos, imageWidth, imageHeight, t.borderPrimary);
            ThemeRenderer.drawRectOutline(gg, leftPos + 1, topPos + 1, imageWidth - 2, imageHeight - 2, ThemeRenderer.replaceAlpha(t.borderSecondary, 140));
            if (cfg.glowEffects) {
                ThemeRenderer.drawRectOutline(gg, leftPos - 1, topPos - 1, imageWidth + 2, imageHeight + 2, ThemeRenderer.replaceAlpha(t.borderPrimary, 70));
            }
        }
    }

    @Inject(method = "renderSlot", at = @At("HEAD"))
    private void omnihud$beforeRenderSlot(GuiGraphics gg, Slot slot, CallbackInfo ci) {
        OmniHudConfig cfg = OmniHudConfig.get();
        if (cfg.themeContainers && cfg.theme.isCustom()) {
            ThemeRenderer.drawThemedSlot(gg, slot.x, slot.y, cfg.theme);
        }
    }

    @Inject(method = "renderSlotHighlight", at = @At("HEAD"), cancellable = true)
    private static void omnihud$customSlotHighlight(GuiGraphics gg, int x, int y, int blitOffset, CallbackInfo ci) {
        OmniHudConfig cfg = OmniHudConfig.get();
        if (cfg.themeContainers && cfg.theme.isCustom()) {
            ThemeRenderer.drawSlotHover(gg, x, y, cfg.theme);
            ci.cancel();
        }
    }
}
