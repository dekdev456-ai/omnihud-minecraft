package com.omnihud.mixin;

import com.omnihud.screen.OmniHudMainScreen;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.components.Renderable;
import net.minecraft.client.gui.components.events.GuiEventListener;
import net.minecraft.client.gui.narration.NarratableEntry;
import net.minecraft.client.gui.screens.PauseScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.gui.screens.options.OptionsScreen;
import net.minecraft.client.gui.screens.options.VideoSettingsScreen;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

import java.util.List;

@Mixin(Screen.class)
public abstract class ScreenAddButtonMixin {
    @Shadow public int width;
    @Shadow protected Minecraft minecraft;
    @Shadow @Final private List<GuiEventListener> children;
    @Shadow @Final private List<NarratableEntry> narratables;
    @Shadow @Final private List<Renderable> renderables;

    @Inject(method = "init(Lnet/minecraft/client/Minecraft;II)V", at = @At("TAIL"))
    private void omnihud$onInit(Minecraft mc, int width, int height, CallbackInfo ci) {
        omnihud$maybeAddButton();
    }

    @Inject(method = "rebuildWidgets", at = @At("TAIL"))
    private void omnihud$onRebuild(CallbackInfo ci) {
        omnihud$maybeAddButton();
    }

    @Unique
    private void omnihud$maybeAddButton() {
        Screen self = (Screen) (Object) this;
        if (self instanceof VideoSettingsScreen || self instanceof PauseScreen || self instanceof TitleScreen || self instanceof OptionsScreen) {
            for (GuiEventListener child : this.children) {
                if (child instanceof Button b && b.getMessage().getString().contains("OmniHUD")) {
                    return;
                }
            }
            int btnW = 78;
            int btnX = Math.max(8, this.width - btnW - 8);
            int btnY = 6;
            Button btn = Button.builder(Component.literal("OmniHUD..."), b -> {
                if (this.minecraft != null) {
                    this.minecraft.setScreen(new OmniHudMainScreen(self));
                }
            }).bounds(btnX, btnY, btnW, 20).build();
            this.renderables.add(btn);
            this.children.add(btn);
            this.narratables.add(btn);
        }
    }
}
