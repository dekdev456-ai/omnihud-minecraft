package com.omnihud.mixin;

import com.omnihud.theme.ThemeTextureRemapper;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.util.FormattedCharSequence;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;

@Mixin(GuiGraphics.class)
public abstract class GuiGraphicsThemeMixin {

    @ModifyVariable(
        method = "innerBlit(Lnet/minecraft/resources/ResourceLocation;IIIIIFFFF)V",
        at = @At("HEAD"),
        argsOnly = true,
        ordinal = 0
    )
    private ResourceLocation omnihud$remapContainerTexture1(ResourceLocation loc) {
        return ThemeTextureRemapper.remapTexture(loc);
    }

    @ModifyVariable(
        method = "innerBlit(Lnet/minecraft/resources/ResourceLocation;IIIIIFFFFFFFF)V",
        at = @At("HEAD"),
        argsOnly = true,
        ordinal = 0
    )
    private ResourceLocation omnihud$remapContainerTexture2(ResourceLocation loc) {
        return ThemeTextureRemapper.remapTexture(loc);
    }

    @ModifyVariable(
        method = "drawString(Lnet/minecraft/client/gui/Font;Lnet/minecraft/network/chat/Component;IIIZ)I",
        at = @At("HEAD"),
        argsOnly = true,
        ordinal = 2
    )
    private int omnihud$brightenContainerLabelComp(int color) {
        return ThemeTextureRemapper.remapContainerLabelColor(color);
    }

    @ModifyVariable(
        method = "drawString(Lnet/minecraft/client/gui/Font;Lnet/minecraft/util/FormattedCharSequence;IIIZ)I",
        at = @At("HEAD"),
        argsOnly = true,
        ordinal = 2
    )
    private int omnihud$brightenContainerLabelSeq(int color) {
        return ThemeTextureRemapper.remapContainerLabelColor(color);
    }

    @ModifyVariable(
        method = "drawString(Lnet/minecraft/client/gui/Font;Ljava/lang/String;IIIZ)I",
        at = @At("HEAD"),
        argsOnly = true,
        ordinal = 2
    )
    private int omnihud$brightenContainerLabelStr(int color) {
        return ThemeTextureRemapper.remapContainerLabelColor(color);
    }
}
