package com.omnihud.mixin;

import com.omnihud.theme.ThemeTextureRemapper;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.util.FormattedCharSequence;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;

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
}
