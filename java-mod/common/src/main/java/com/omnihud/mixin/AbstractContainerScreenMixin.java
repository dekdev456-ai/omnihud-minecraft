package com.omnihud.mixin;

import com.omnihud.command.PvpKitHelper;
import com.omnihud.config.OmniHudConfig;
import com.omnihud.screen.OmniHudMainScreen;
import com.omnihud.theme.ThemeRenderer;
import com.omnihud.theme.ThemeTextureRemapper;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.world.inventory.ClickType;
import net.minecraft.world.inventory.Slot;
import net.minecraft.world.item.ItemStack;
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
    @Shadow protected int imageWidth;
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
                    this.minecraft.setScreen(new OmniHudMainScreen(this));
                }
            }).bounds(gx, gy, btnW, 16).build()
        );
    }

    @Inject(method = "mouseClicked", at = @At("HEAD"), cancellable = true)
    private void omnihud$rightClickSettingsInInventory(double mouseX, double mouseY, int button, CallbackInfoReturnable<Boolean> cir) {
        if (button == 1 && this.hoveredSlot != null && PvpKitHelper.isOmniHudMenuItem(this.hoveredSlot.getItem())) {
            if (this.minecraft != null) {
                this.minecraft.setScreen(new OmniHudMainScreen(this));
                cir.setReturnValue(true);
            }
        }
    }

    @Inject(method = "slotClicked", at = @At("HEAD"), cancellable = true)
    private void omnihud$preventDropLockedItems(Slot slot, int slotId, int mouseButton, ClickType clickType, CallbackInfo ci) {
        OmniHudConfig cfg = OmniHudConfig.get();
        ItemStack carried = ((AbstractContainerScreen<?>) (Object) this).getMenu().getCarried();
        ItemStack target = slot != null ? slot.getItem() : ItemStack.EMPTY;
        boolean isDrop = clickType == ClickType.THROW || (slotId == -999 && !carried.isEmpty());
        if (isDrop && (cfg.lockInventoryItems || PvpKitHelper.isOmniHudMenuItem(target) || PvpKitHelper.isOmniHudMenuItem(carried))) {
            ci.cancel();
        }
    }

    @Inject(method = "render", at = @At("HEAD"))
    private void omnihud$enterContainer(GuiGraphics gg, int mouseX, int mouseY, float partialTick, CallbackInfo ci) {
        ThemeTextureRemapper.inContainerScreen = true;
    }

    @Inject(method = "render", at = @At("RETURN"))
    private void omnihud$exitContainer(GuiGraphics gg, int mouseX, int mouseY, float partialTick, CallbackInfo ci) {
        ThemeTextureRemapper.inContainerScreen = false;
    }

    @Inject(method = "renderSlotHighlight", at = @At("HEAD"), cancellable = true)
    private static void omnihud$customSlotHighlight(GuiGraphics gg, int x, int y, int blitOffset, CallbackInfo ci) {
        OmniHudConfig cfg = OmniHudConfig.get();
        if (cfg.themeContainers && cfg.theme.isCustom()) {
            ThemeRenderer.drawSlotHover(gg, x, y, cfg.theme);
            ci.cancel();
        }
    }
}
