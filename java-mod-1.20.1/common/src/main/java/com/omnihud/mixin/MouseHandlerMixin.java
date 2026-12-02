package com.omnihud.mixin;

import com.omnihud.input.VirtualButtonManager;
import net.minecraft.client.Minecraft;
import net.minecraft.client.MouseHandler;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(MouseHandler.class)
public abstract class MouseHandlerMixin {
    @Shadow @Final private Minecraft minecraft;
    @Shadow private double xpos;
    @Shadow private double ypos;

    @Inject(method = "onPress", at = @At("HEAD"), cancellable = true)
    private void omnihud$onMousePress(long windowPointer, int button, int action, int modifiers, CallbackInfo ci) {
        if (this.minecraft == null || windowPointer != this.minecraft.getWindow().getWindow()) {
            return;
        }
        double guiX = this.xpos * (double) this.minecraft.getWindow().getGuiScaledWidth() / (double) Math.max(1, this.minecraft.getWindow().getScreenWidth());
        double guiY = this.ypos * (double) this.minecraft.getWindow().getGuiScaledHeight() / (double) Math.max(1, this.minecraft.getWindow().getScreenHeight());
        if (VirtualButtonManager.handleMouseEvent(this.minecraft, guiX, guiY, button, action)) {
            ci.cancel();
        }
    }
}
