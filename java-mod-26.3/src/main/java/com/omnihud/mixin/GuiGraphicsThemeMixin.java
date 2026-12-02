package com.omnihud.mixin;

import com.mojang.renderpearl.api.pipeline.RenderPipeline;
import com.omnihud.theme.ThemeTextureRemapper;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.util.FormattedCharSequence;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(GuiGraphicsExtractor.class)
public abstract class GuiGraphicsThemeMixin {

    @ModifyVariable(
        method = "innerBlit(Lcom/mojang/renderpearl/api/pipeline/RenderPipeline;Lnet/minecraft/resources/Identifier;IIIIFFFFI)V",
        at = @At("HEAD"),
        argsOnly = true,
        ordinal = 0
    )
    private Identifier omnihud$remapContainerTexture(Identifier location) {
        return ThemeTextureRemapper.remapTexture(location);
    }

    @ModifyVariable(
        method = "text(Lnet/minecraft/client/gui/Font;Lnet/minecraft/network/chat/Component;IIIZ)V",
        at = @At("HEAD"),
        argsOnly = true,
        ordinal = 2
    )
    private int omnihud$brightenContainerLabelComp(int color) {
        return ThemeTextureRemapper.remapContainerLabelColor(color);
    }

    @ModifyVariable(
        method = "text(Lnet/minecraft/client/gui/Font;Lnet/minecraft/util/FormattedCharSequence;IIIZ)V",
        at = @At("HEAD"),
        argsOnly = true,
        ordinal = 2
    )
    private int omnihud$brightenContainerLabelSeq(int color) {
        return ThemeTextureRemapper.remapContainerLabelColor(color);
    }

    @ModifyVariable(
        method = "text(Lnet/minecraft/client/gui/Font;Ljava/lang/String;IIIZ)V",
        at = @At("HEAD"),
        argsOnly = true,
        ordinal = 2
    )
    private int omnihud$brightenContainerLabelStr(int color) {
        return ThemeTextureRemapper.remapContainerLabelColor(color);
    }

    @Inject(
        method = "blitSprite(Lcom/mojang/renderpearl/api/pipeline/RenderPipeline;Lnet/minecraft/resources/Identifier;IIII)V",
        at = @At("HEAD"),
        cancellable = true
    )
    private void omnihud$replaceHotbarSprites(RenderPipeline pipeline, Identifier sprite, int x, int y, int width, int height, CallbackInfo ci) {
        Identifier replacement = ThemeTextureRemapper.getHotbarSpriteReplacement(sprite);
        if (replacement != null) {
            ((GuiGraphicsExtractor) (Object) this).blit(pipeline, replacement, x, y, 0.0f, 0.0f, width, height, width, height);
            ci.cancel();
        }
    }
}
