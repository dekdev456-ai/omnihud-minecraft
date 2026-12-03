package com.omnihud.mixin;

import com.mojang.blaze3d.platform.InputConstants;
import com.omnihud.command.PvpKitHelper;
import com.omnihud.config.OmniHudConfig;
import com.omnihud.input.VirtualButtonManager;
import com.omnihud.screen.OmniHudMainScreen;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.world.item.Items;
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
    @Unique private static boolean omnihud$wasGDown = false;

    @Inject(method = "handleKeybinds", at = @At("HEAD"))
    private void omnihud$blockDropIfLocked(CallbackInfo ci) {
        Minecraft mc = (Minecraft) (Object) this;
        if (mc.player != null && (OmniHudConfig.get().lockInventoryItems || PvpKitHelper.isOmniHudMenuItem(mc.player.getMainHandItem()))) {
            while (mc.options.keyDrop.consumeClick()) {
                // Locked inventory items cannot be dropped via Q
            }
        }
    }

    @Inject(method = "handleKeybinds", at = @At("TAIL"))
    private void omnihud$checkOpenKeybind(CallbackInfo ci) {
        Minecraft mc = (Minecraft) (Object) this;
        long win = mc.getWindow().getWindow();
        boolean downH = InputConstants.isKeyDown(win, GLFW.GLFW_KEY_H);
        if (downH && !omnihud$wasHDown && this.screen == null) {
            VirtualButtonManager.releaseAll(mc);
            mc.setScreen(new OmniHudMainScreen(null));
        }
        omnihud$wasHDown = downH;

        boolean downG = InputConstants.isKeyDown(win, GLFW.GLFW_KEY_G);
        if (downG && !omnihud$wasGDown && this.screen == null) {
            VirtualButtonManager.releaseAll(mc);
            mc.setScreen(new OmniHudMainScreen(null, OmniHudMainScreen.TAB_COMMANDS));
        }
        omnihud$wasGDown = downG;
    }

    @Inject(method = "startUseItem", at = @At("HEAD"), cancellable = true)
    private void omnihud$openMenuWithSettingsItem(CallbackInfo ci) {
        Minecraft mc = (Minecraft) (Object) this;
        if (mc.player != null && (mc.player.getMainHandItem().is(Items.NETHER_STAR) || PvpKitHelper.isOmniHudMenuItem(mc.player.getOffhandItem()))) {
            while (mc.options.keyUse.consumeClick()) {}
            VirtualButtonManager.releaseAll(mc);
            mc.setScreen(new OmniHudMainScreen(null));
            ci.cancel();
        }
    }

    @Inject(method = "setScreen", at = @At("HEAD"))
    private void omnihud$releaseButtonsOnScreenChange(Screen nextScreen, CallbackInfo ci) {
        if (nextScreen != null) {
            VirtualButtonManager.releaseAll((Minecraft) (Object) this);
        }
    }
}
