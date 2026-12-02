package com.omnihud.mixin;

import com.omnihud.config.OmniHudConfig;
import com.omnihud.screen.OmniHudMainScreen;
import com.omnihud.theme.ThemeRenderer;
import com.omnihud.theme.ThemeTextureRemapper;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.network.chat.Component;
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

    protected AbstractContainerScreenMixin(Component title) {
        super(title);
    }

    @Inject(method = "init", at = @At("TAIL"))
    private void omnihud$addContainerGearButton(CallbackInfo ci) {
        OmniHudConfig cfg = OmniHudConfig.get();
        if (!cfg.showContainerGearButton) return;

        int gx = this.leftPos + this.imageWidth - 28;
        int gy = Math.max(2, this.topPos - 14);
        this.addRenderableWidget(
            Button.builder(Component.literal("HUD"), b -> {
                if (this.minecraft != null) {
                    this.minecraft.setScreen(new OmniHudMainScreen(this));
                }
            }).bounds(gx, gy, 28, 12).build()
        );
    }

    @Inject(method = "render", at = @At("HEAD"))
    private void omnihud$enterContainer(GuiGraphics gg, int mouseX, int mouseY, float partialTick, CallbackInfo ci) {
        ThemeTextureRemapper.inContainerScreen = true;
    }

    @Inject(method = "render", at = @At("RETURN"))
    private void omnihud$exitContainer(GuiGraphics gg, int mouseX, int mouseY, float partialTick, CallbackInfo ci) {
        ThemeTextureRemapper.inContainerScreen = false;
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
