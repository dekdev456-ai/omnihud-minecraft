package com.omnihud.mixin;

import com.mojang.blaze3d.platform.InputConstants;
import com.omnihud.input.VirtualButtonManager;
import com.omnihud.screen.OmniHudMainScreen;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Gui;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Minecraft.class)
public abstract class KeyboardMouseMixin {
    @Shadow @Final public Gui gui;
    @Unique private static boolean omnihud$wasHDown = false;

    @Inject(method = "handleKeybinds", at = @At("TAIL"))
    private void omnihud$checkOpenKeybind(CallbackInfo ci) {
        Minecraft mc = (Minecraft) (Object) this;
        boolean down = InputConstants.isKeyDown(InputConstants.KEY_H);
        if (down && !omnihud$wasHDown && this.gui.screen() == null) {
            VirtualButtonManager.releaseAll(mc);
            this.gui.setScreen(new OmniHudMainScreen(null));
        }
        omnihud$wasHDown = down;
    }
}
