package com.omnihud.mixin;

import com.omnihud.config.OmniHudConfig;
import com.omnihud.theme.ThemeRenderer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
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

    @Inject(method = "renderWidget", at = @At("HEAD"), cancellable = true)
    private void omnihud$renderThemedButton(GuiGraphics gg, int mouseX, int mouseY, float partialTick, CallbackInfo ci) {
        OmniHudConfig cfg = OmniHudConfig.get();
        if (!cfg.themeButtons || !cfg.theme.isCustom()) {
            return;
        }
        Minecraft mc = Minecraft.getInstance();
        ThemeRenderer.drawThemedButton(
            gg,
            mc.font,
            this.getX(),
            this.getY(),
            this.getWidth(),
            this.getHeight(),
            this.getMessage(),
            this.isHoveredOrFocused(),
            this.active,
            cfg.theme
        );
        ci.cancel();
    }
}
