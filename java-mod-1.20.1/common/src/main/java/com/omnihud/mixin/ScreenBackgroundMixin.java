package com.omnihud.mixin;

import com.omnihud.config.OmniHudConfig;
import com.omnihud.theme.ThemeRenderer;
import com.omnihud.theme.UiTheme;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Screen.class)
public abstract class ScreenBackgroundMixin {
    @Shadow public int width;
    @Shadow public int height;
    @Shadow protected Minecraft minecraft;

    @Inject(method = "renderBackground(Lnet/minecraft/client/gui/GuiGraphics;)V", at = @At("HEAD"), cancellable = true)
    private void omnihud$themedBackdrop(GuiGraphics gg, CallbackInfo ci) {
        OmniHudConfig cfg = OmniHudConfig.get();
        if (this.minecraft != null && this.minecraft.level != null && cfg.themeContainers && cfg.theme.isCustom()) {
            UiTheme t = cfg.theme;
            int top = ThemeRenderer.replaceAlpha(t.panelBg, 175);
            int bot = ThemeRenderer.replaceAlpha(0x04070D, 200);
            gg.fillGradient(0, 0, this.width, this.height, top, bot);
            ci.cancel();
        }
    }
}
