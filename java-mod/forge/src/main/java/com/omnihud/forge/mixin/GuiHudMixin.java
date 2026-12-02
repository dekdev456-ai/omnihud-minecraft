package com.omnihud.forge.mixin;

import com.omnihud.config.HudElementId;
import com.omnihud.hud.HudTransformHelper;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.gui.Gui;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Gui.class)
public abstract class GuiHudMixin {

    @Inject(method = "renderItemHotbar", at = @At("HEAD"), cancellable = true, require = 0)
    private void omnihud$preHotbar(GuiGraphics gg, DeltaTracker delta, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.HOTBAR)) {
            ci.cancel();
        }
    }

    @Inject(method = "renderItemHotbar", at = @At("RETURN"), require = 0)
    private void omnihud$postHotbar(GuiGraphics gg, DeltaTracker delta, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.HOTBAR);
    }

    @Inject(method = "renderCrosshair", at = @At("HEAD"), cancellable = true, require = 0)
    private void omnihud$preCrosshair(GuiGraphics gg, DeltaTracker delta, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.CROSSHAIR)) {
            ci.cancel();
            return;
        }
        if (HudTransformHelper.shouldHideVanillaCrosshair()) {
            HudTransformHelper.endIfActive(gg, HudElementId.CROSSHAIR);
            ci.cancel();
        }
    }

    @Inject(method = "renderCrosshair", at = @At("RETURN"), require = 0)
    private void omnihud$postCrosshair(GuiGraphics gg, DeltaTracker delta, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.CROSSHAIR);
    }

    @Inject(method = "renderHearts", at = @At("HEAD"), cancellable = true, require = 0)
    private void omnihud$preHealth(GuiGraphics gg, Player player, int x, int y, int height, int offsetHeartIndex, float maxHealth, int currentHealth, int displayHealth, int absorptionAmount, boolean renderHighlight, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.HEALTH)) {
            ci.cancel();
        }
    }

    @Inject(method = "renderHearts", at = @At("RETURN"), require = 0)
    private void omnihud$postHealth(GuiGraphics gg, Player player, int x, int y, int height, int offsetHeartIndex, float maxHealth, int currentHealth, int displayHealth, int absorptionAmount, boolean renderHighlight, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.HEALTH);
    }

    @Inject(method = "renderArmor", at = @At("HEAD"), cancellable = true, require = 0)
    private static void omnihud$preArmor(GuiGraphics gg, Player player, int y, int heartRows, int height, int x, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.ARMOR)) {
            ci.cancel();
        }
    }

    @Inject(method = "renderArmor", at = @At("RETURN"), require = 0)
    private static void omnihud$postArmor(GuiGraphics gg, Player player, int y, int heartRows, int height, int x, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.ARMOR);
    }

    @Inject(method = "renderFood", at = @At("HEAD"), cancellable = true, require = 0)
    private void omnihud$preFood(GuiGraphics gg, Player player, int y, int x, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.HUNGER)) {
            ci.cancel();
        }
    }

    @Inject(method = "renderFood", at = @At("RETURN"), require = 0)
    private void omnihud$postFood(GuiGraphics gg, Player player, int y, int x, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.HUNGER);
    }

    @Inject(method = "renderExperienceBar", at = @At("HEAD"), cancellable = true, require = 0)
    private void omnihud$preXpBar(GuiGraphics gg, int xPos, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.XP_BAR)) {
            ci.cancel();
        }
    }

    @Inject(method = "renderExperienceBar", at = @At("RETURN"), require = 0)
    private void omnihud$postXpBar(GuiGraphics gg, int xPos, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.XP_BAR);
    }

    @Inject(method = "renderExperienceLevel", at = @At("HEAD"), cancellable = true, require = 0)
    private void omnihud$preXpLevel(GuiGraphics gg, DeltaTracker delta, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.XP_BAR)) {
            ci.cancel();
        }
    }

    @Inject(method = "renderExperienceLevel", at = @At("RETURN"), require = 0)
    private void omnihud$postXpLevel(GuiGraphics gg, DeltaTracker delta, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.XP_BAR);
    }

    @Inject(method = "renderEffects", at = @At("HEAD"), cancellable = true, require = 0)
    private void omnihud$preEffects(GuiGraphics gg, DeltaTracker delta, CallbackInfo ci) {
        if (!HudTransformHelper.beginElement(gg, HudElementId.EFFECTS)) {
            ci.cancel();
        }
    }

    @Inject(method = "renderEffects", at = @At("RETURN"), require = 0)
    private void omnihud$postEffects(GuiGraphics gg, DeltaTracker delta, CallbackInfo ci) {
        HudTransformHelper.endIfActive(gg, HudElementId.EFFECTS);
    }

    @Inject(method = "render", at = @At("TAIL"))
    private void omnihud$renderVirtualButtons(GuiGraphics gg, DeltaTracker delta, CallbackInfo ci) {
        HudTransformHelper.renderOverlayButtons(gg);
    }
}
