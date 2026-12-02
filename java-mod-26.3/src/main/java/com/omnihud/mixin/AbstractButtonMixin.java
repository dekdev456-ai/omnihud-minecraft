package com.omnihud.mixin;

import com.omnihud.config.OmniHudConfig;
import com.omnihud.theme.ThemeRenderer;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.AbstractButton;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(AbstractButton.class)
public abstract class AbstractButtonMixin extends AbstractWidget {
    protected AbstractButtonMixin(int x, int y, int width, int height, Component message) {
        super(x, y, width, height, message);
    }

    @Inject(method = "extractDefaultSprite", at = @At("HEAD"), cancellable = true)
    private void omnihud$renderThemedButtonBg(GuiGraphicsExtractor gg, CallbackInfo ci) {
        OmniHudConfig cfg = OmniHudConfig.get();
        if (!cfg.themeButtons || !cfg.theme.isCustom()) {
            return;
        }
        ThemeRenderer.drawThemedButtonBg(
            gg,
            this.getX(),
            this.getY(),
            this.getWidth(),
            this.getHeight(),
            this.isHoveredOrFocused(),
            this.active,
            cfg.theme
        );
        ci.cancel();
    }
}
