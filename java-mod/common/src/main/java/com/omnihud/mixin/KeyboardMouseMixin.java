package com.omnihud.mixin;

import com.mojang.blaze3d.platform.InputConstants;
import com.omnihud.input.VirtualButtonManager;
import com.omnihud.screen.OmniHudMainScreen;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import org.lwjgl.glfw.GLFW;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Minecraft.class)
public abstract class KeyboardMouseMixin {
    @Shadow public Screen screen;
    @Unique private static boolean omnihud$wasHDown = false;

    @Inject(method = "handleKeybinds", at = @At("TAIL"))
    private void omnihud$checkOpenKeybind(CallbackInfo ci) {
        Minecraft mc = (Minecraft) (Object) this;
        boolean down = InputConstants.isKeyDown(mc.getWindow().getWindow(), GLFW.GLFW_KEY_H);
        if (down && !omnihud$wasHDown && this.screen == null) {
            VirtualButtonManager.releaseAll(mc);
            mc.setScreen(new OmniHudMainScreen(null));
        }
        omnihud$wasHDown = down;
    }

    @Inject(method = "setScreen", at = @At("HEAD"))
    private void omnihud$releaseButtonsOnScreenChange(Screen nextScreen, CallbackInfo ci) {
        if (nextScreen != null) {
            VirtualButtonManager.releaseAll((Minecraft) (Object) this);
        }
    }
}
