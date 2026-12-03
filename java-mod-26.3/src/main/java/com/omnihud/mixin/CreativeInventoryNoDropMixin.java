package com.omnihud.mixin;

import com.mojang.blaze3d.platform.InputConstants;
import com.omnihud.command.PvpKitHelper;
import com.omnihud.config.OmniHudConfig;
import com.omnihud.screen.OmniHudMainScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.client.gui.screens.inventory.CreativeModeInventoryScreen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import net.minecraft.world.inventory.ContainerInput;
import net.minecraft.world.inventory.Slot;
import net.minecraft.world.item.ItemStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(CreativeModeInventoryScreen.class)
public abstract class CreativeInventoryNoDropMixin extends Screen {
    protected CreativeInventoryNoDropMixin(Component title) {
        super(title);
    }

    @Inject(method = "mouseClicked", at = @At("HEAD"), cancellable = true)
    private void omnihud$creativeRightClickSettings(MouseButtonEvent event, boolean doubleClick, CallbackInfoReturnable<Boolean> cir) {
        if (event != null && event.button() == InputConstants.MOUSE_BUTTON_RIGHT && this.minecraft != null && this instanceof AbstractContainerScreenAccessor acc) {
            Slot hovered = acc.getHoveredSlot();
            if (hovered != null && PvpKitHelper.isOmniHudMenuItem(hovered.getItem())) {
                this.minecraft.gui.setScreen(new OmniHudMainScreen(this));
                cir.setReturnValue(true);
            }
        }
    }

    @Inject(method = "slotClicked", at = @At("HEAD"), cancellable = true)
    private void omnihud$creativePreventDrop(Slot slot, int slotId, int mouseButton, ContainerInput clickType, CallbackInfo ci) {
        OmniHudConfig cfg = OmniHudConfig.get();
        ItemStack carried = ((AbstractContainerScreen<?>) (Object) this).getMenu().getCarried();
        ItemStack target = slot != null ? slot.getItem() : ItemStack.EMPTY;
        boolean isDrop = clickType == ContainerInput.THROW || (slotId == -999 && !carried.isEmpty());
        if (isDrop && (cfg.lockInventoryItems || PvpKitHelper.isOmniHudMenuItem(target) || PvpKitHelper.isOmniHudMenuItem(carried))) {
            ci.cancel();
        }
    }
}
