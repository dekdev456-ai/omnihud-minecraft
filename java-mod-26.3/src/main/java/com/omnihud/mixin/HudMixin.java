package com.omnihud.mixin;

import com.omnihud.config.HudElementId;
import com.omnihud.hud.HudTransformHelper;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.Hud;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Hud.class)
public abstract class HudMixin {

    @Inject(method = "extractItemHotbar", at = @At("HEAD"), cancellable = true)
    private void omnihud$preHotbar(GuiGraphicsExtractor gg, DeltaTracker delta, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.HOTBAR)) {
            ci.cancel();
        }
    }

    @Inject(method = "extractItemHotbar", at = @At("RETURN"))
    private void omnihud$postHotbar(GuiGraphicsExtractor gg, DeltaTracker delta, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.HOTBAR);
    }

    @Inject(method = "extractCrosshair", at = @At("HEAD"), cancellable = true)
    private void omnihud$preCrosshair(GuiGraphicsExtractor gg, DeltaTracker delta, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.CROSSHAIR)) {
            ci.cancel();
            return;
        }
        if (HudTransformHelper.shouldHideVanillaCrosshair()) {
            HudTransformHelper.endIfActive(gg, HudElementId.CROSSHAIR);
            ci.cancel();
        }
    }

    @Inject(method = "extractCrosshair", at = @At("RETURN"))
    private void omnihud$postCrosshair(GuiGraphicsExtractor gg, DeltaTracker delta, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.CROSSHAIR);
    }

    @Inject(method = "extractHearts", at = @At("HEAD"), cancellable = true)
    private void omnihud$preHealth(GuiGraphicsExtractor gg, Player player, int x, int y, int height, int offsetHeartIndex, float maxHealth, int currentHealth, int displayHealth, int absorptionAmount, boolean renderHighlight, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.HEALTH)) {
            ci.cancel();
        }
    }

    @Inject(method = "extractHearts", at = @At("RETURN"))
    private void omnihud$postHealth(GuiGraphicsExtractor gg, Player player, int x, int y, int height, int offsetHeartIndex, float maxHealth, int currentHealth, int displayHealth, int absorptionAmount, boolean renderHighlight, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.HEALTH);
    }

    @Inject(method = "extractArmor", at = @At("HEAD"), cancellable = true)
    private static void omnihud$preArmor(GuiGraphicsExtractor gg, Player player, int y, int heartRows, int height, int x, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.ARMOR)) {
            ci.cancel();
        }
    }

    @Inject(method = "extractArmor", at = @At("RETURN"))
    private static void omnihud$postArmor(GuiGraphicsExtractor gg, Player player, int y, int heartRows, int height, int x, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.ARMOR);
    }

    @Inject(method = "extractFood", at = @At("HEAD"), cancellable = true)
    private void omnihud$preFood(GuiGraphicsExtractor gg, Player player, int y, int x, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.HUNGER)) {
            ci.cancel();
        }
    }

    @Inject(method = "extractFood", at = @At("RETURN"))
    private void omnihud$postFood(GuiGraphicsExtractor gg, Player player, int y, int x, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.HUNGER);
    }

    @Inject(method = "extractEffects", at = @At("HEAD"), cancellable = true)
    private void omnihud$preEffects(GuiGraphicsExtractor gg, DeltaTracker delta, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.EFFECTS)) {
            ci.cancel();
        }
    }

    @Inject(method = "extractEffects", at = @At("RETURN"))
    private void omnihud$postEffects(GuiGraphicsExtractor gg, DeltaTracker delta, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.EFFECTS);
    }

    @Inject(method = "extractRenderState", at = @At("TAIL"))
    private void omnihud$renderVirtualButtons(GuiGraphicsExtractor gg, DeltaTracker delta, CallbackInfo ci) {
        HudTransformHelper.renderOverlayButtons(gg);
    }
}
