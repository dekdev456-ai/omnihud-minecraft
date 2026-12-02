package com.omnihud.fabric.mixin;

import com.omnihud.config.HudElementId;
import com.omnihud.hud.HudTransformHelper;
import net.minecraft.client.gui.Gui;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Gui.class)
public abstract class GuiHudMixin {

    @Inject(method = "renderHotbar", at = @At("HEAD"), cancellable = true)
    private void omnihud$preHotbar(float partialTick, GuiGraphics gg, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.HOTBAR)) {
            ci.cancel();
        }
    }

    @Inject(method = "renderHotbar", at = @At("RETURN"))
    private void omnihud$postHotbar(float partialTick, GuiGraphics gg, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.HOTBAR);
    }

    @Inject(method = "renderCrosshair", at = @At("HEAD"), cancellable = true)
    private void omnihud$preCrosshair(GuiGraphics gg, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.CROSSHAIR)) {
            ci.cancel();
            return;
        }
        if (HudTransformHelper.shouldHideVanillaCrosshair()) {
            HudTransformHelper.endIfActive(gg, HudElementId.CROSSHAIR);
            ci.cancel();
        }
    }

    @Inject(method = "renderCrosshair", at = @At("RETURN"))
    private void omnihud$postCrosshair(GuiGraphics gg, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.CROSSHAIR);
    }

    @Inject(method = "renderHearts", at = @At("HEAD"), cancellable = true)
    private void omnihud$preHealth(GuiGraphics gg, Player player, int x, int y, int height, int offsetHeartIndex, float maxHealth, int currentHealth, int displayHealth, int absorptionAmount, boolean renderHighlight, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.HEALTH)) {
            ci.cancel();
        }
    }

    @Inject(method = "renderHearts", at = @At("RETURN"))
    private void omnihud$postHealth(GuiGraphics gg, Player player, int x, int y, int height, int offsetHeartIndex, float maxHealth, int currentHealth, int displayHealth, int absorptionAmount, boolean renderHighlight, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.HEALTH);
    }

    @Inject(method = "renderExperienceBar", at = @At("HEAD"), cancellable = true)
    private void omnihud$preXpBar(GuiGraphics gg, int xPos, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.XP_BAR)) {
            ci.cancel();
        }
    }

    @Inject(method = "renderExperienceBar", at = @At("RETURN"))
    private void omnihud$postXpBar(GuiGraphics gg, int xPos, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.XP_BAR);
    }

    @Inject(method = "renderEffects", at = @At("HEAD"), cancellable = true)
    private void omnihud$preEffects(GuiGraphics gg, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.EFFECTS)) {
            ci.cancel();
        }
    }

    @Inject(method = "renderEffects", at = @At("RETURN"))
    private void omnihud$postEffects(GuiGraphics gg, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.EFFECTS);
    }

    @Inject(method = "render", at = @At("TAIL"))
    private void omnihud$renderVirtualButtons(GuiGraphics gg, float partialTick, CallbackInfo ci) {
        HudTransformHelper.renderOverlayButtons(gg);
    }
}
