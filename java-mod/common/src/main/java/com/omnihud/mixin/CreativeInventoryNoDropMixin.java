package com.omnihud.mixin;

import com.omnihud.command.PvpKitHelper;
import com.omnihud.config.OmniHudConfig;
import com.omnihud.screen.OmniHudMainScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.client.gui.screens.inventory.CreativeModeInventoryScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.world.inventory.ClickType;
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
    private void omnihud$creativeRightClickSettings(double mouseX, double mouseY, int button, CallbackInfoReturnable<Boolean> cir) {
        if (button == 1 && this.minecraft != null && this instanceof AbstractContainerScreenAccessor acc) {
            Slot hovered = acc.getHoveredSlot();
            if (hovered != null && PvpKitHelper.isOmniHudMenuItem(hovered.getItem())) {
                this.minecraft.setScreen(new OmniHudMainScreen(this));
                cir.setReturnValue(true);
            }
        }
    }

    @Inject(method = "slotClicked", at = @At("HEAD"), cancellable = true)
    private void omnihud$creativePreventDrop(Slot slot, int slotId, int mouseButton, ClickType clickType, CallbackInfo ci) {
        OmniHudConfig cfg = OmniHudConfig.get();
        ItemStack carried = ((AbstractContainerScreen<?>) (Object) this).getMenu().getCarried();
        ItemStack target = slot != null ? slot.getItem() : ItemStack.EMPTY;
        boolean isDrop = clickType == ClickType.THROW || (slotId == -999 && !carried.isEmpty());
        if (isDrop && (cfg.lockInventoryItems || PvpKitHelper.isOmniHudMenuItem(target) || PvpKitHelper.isOmniHudMenuItem(carried))) {
            ci.cancel();
        }
    }
}
