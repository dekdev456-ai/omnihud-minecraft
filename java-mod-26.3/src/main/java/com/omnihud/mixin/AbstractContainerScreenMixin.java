package com.omnihud.mixin;

import com.mojang.blaze3d.platform.InputConstants;
import com.omnihud.command.PvpKitHelper;
import com.omnihud.config.OmniHudConfig;
import com.omnihud.screen.OmniHudMainScreen;
import com.omnihud.theme.ThemeRenderer;
import com.omnihud.theme.ThemeTextureRemapper;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import net.minecraft.world.inventory.ContainerInput;
import net.minecraft.world.inventory.Slot;
import net.minecraft.world.item.ItemStack;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(AbstractContainerScreen.class)
public abstract class AbstractContainerScreenMixin extends Screen {
    @Shadow protected int leftPos;
    @Shadow protected int topPos;
    @Shadow @Final protected int imageWidth;
    @Shadow protected Slot hoveredSlot;

    protected AbstractContainerScreenMixin(Component title) {
        super(title);
    }

    @Inject(method = "init", at = @At("TAIL"))
    private void omnihud$addContainerGearButton(CallbackInfo ci) {
        OmniHudConfig cfg = OmniHudConfig.get();
        if (!cfg.showContainerGearButton) return;

        int btnW = 78;
        int gx = this.leftPos + this.imageWidth - btnW;
        int gy = Math.max(2, this.topPos - 18);
        this.addRenderableWidget(
            Button.builder(Component.literal(cfg.tr("ตั้งค่า / TH", "OmniHUD / EN")), b -> {
                if (this.minecraft != null) {
                    this.minecraft.gui.setScreen(new OmniHudMainScreen(this));
                }
            }).bounds(gx, gy, btnW, 16).build()
        );
    }

    @Inject(method = "mouseClicked", at = @At("HEAD"), cancellable = true)
    private void omnihud$rightClickSettingsInInventory(MouseButtonEvent event, boolean doubleClick, CallbackInfoReturnable<Boolean> cir) {
        if (event != null && event.button() == InputConstants.MOUSE_BUTTON_RIGHT && this.hoveredSlot != null && PvpKitHelper.isOmniHudMenuItem(this.hoveredSlot.getItem())) {
            if (this.minecraft != null) {
                this.minecraft.gui.setScreen(new OmniHudMainScreen(this));
                cir.setReturnValue(true);
            }
        }
    }

    @Inject(method = "slotClicked(Lnet/minecraft/world/inventory/Slot;IILnet/minecraft/world/inventory/ContainerInput;)V", at = @At("HEAD"), cancellable = true)
    private void omnihud$preventDropLockedItems(Slot slot, int slotId, int mouseButton, ContainerInput clickType, CallbackInfo ci) {
        OmniHudConfig cfg = OmniHudConfig.get();
        ItemStack carried = ((AbstractContainerScreen<?>) (Object) this).getMenu().getCarried();
        ItemStack target = slot != null ? slot.getItem() : ItemStack.EMPTY;
        boolean isDrop = clickType == ContainerInput.THROW || (slotId == -999 && !carried.isEmpty());
        if (isDrop && (cfg.lockInventoryItems || PvpKitHelper.isOmniHudMenuItem(target) || PvpKitHelper.isOmniHudMenuItem(carried))) {
            ci.cancel();
        }
    }

    @Inject(method = "extractRenderState", at = @At("HEAD"))
    private void omnihud$enterContainer(GuiGraphicsExtractor gg, int mouseX, int mouseY, float partialTick, CallbackInfo ci) {
        ThemeTextureRemapper.inContainerScreen = true;
    }

    @Inject(method = "extractRenderState", at = @At("RETURN"))
    private void omnihud$exitContainer(GuiGraphicsExtractor gg, int mouseX, int mouseY, float partialTick, CallbackInfo ci) {
        ThemeTextureRemapper.inContainerScreen = false;
    }

    @Inject(method = "extractSlotHighlightFront", at = @At("HEAD"), cancellable = true)
    private void omnihud$customSlotHighlight(GuiGraphicsExtractor gg, CallbackInfo ci) {
        OmniHudConfig cfg = OmniHudConfig.get();
        if (cfg.themeContainers && cfg.theme.isCustom() && this.hoveredSlot != null) {
            ThemeRenderer.drawSlotHover(gg, this.hoveredSlot.x, this.hoveredSlot.y, cfg.theme);
            ci.cancel();
        }
    }
}
