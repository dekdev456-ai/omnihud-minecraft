package com.omnihud.forge;

import com.omnihud.OmniHudMod;
import com.omnihud.config.HudElementId;
import com.omnihud.hud.HudTransformHelper;
import com.omnihud.screen.OmniHudMainScreen;
import net.minecraft.resources.ResourceLocation;
import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.client.ConfigScreenHandler;
import net.minecraftforge.client.event.RenderGuiEvent;
import net.minecraftforge.client.event.RenderGuiOverlayEvent;
import net.minecraftforge.client.gui.overlay.VanillaGuiOverlay;
import net.minecraftforge.common.MinecraftForge;
import net.minecraftforge.eventbus.api.SubscribeEvent;
import net.minecraftforge.fml.DistExecutor;
import net.minecraftforge.fml.ModLoadingContext;
import net.minecraftforge.fml.common.Mod;

import java.util.HashMap;
import java.util.Map;

@Mod(OmniHudMod.MOD_ID)
public class OmniHudForgeClient {
    private static final Map<ResourceLocation, HudElementId> OVERLAY_MAP = new HashMap<>();
    // Minecraft GUI rendering runs strictly on the client render thread
    private HudElementId activeOverlay;

    static {
        OVERLAY_MAP.put(VanillaGuiOverlay.HOTBAR.id(), HudElementId.HOTBAR);
        OVERLAY_MAP.put(VanillaGuiOverlay.PLAYER_HEALTH.id(), HudElementId.HEALTH);
        OVERLAY_MAP.put(VanillaGuiOverlay.ARMOR_LEVEL.id(), HudElementId.ARMOR);
        OVERLAY_MAP.put(VanillaGuiOverlay.FOOD_LEVEL.id(), HudElementId.HUNGER);
        OVERLAY_MAP.put(VanillaGuiOverlay.EXPERIENCE_BAR.id(), HudElementId.XP_BAR);
        OVERLAY_MAP.put(VanillaGuiOverlay.CROSSHAIR.id(), HudElementId.CROSSHAIR);
        OVERLAY_MAP.put(VanillaGuiOverlay.POTION_ICONS.id(), HudElementId.EFFECTS);
    }

    public OmniHudForgeClient() {
        DistExecutor.unsafeRunWhenOn(Dist.CLIENT, () -> () -> {
            OmniHudMod.initClient();
            ModLoadingContext.get().registerExtensionPoint(
                ConfigScreenHandler.ConfigScreenFactory.class,
                () -> new ConfigScreenHandler.ConfigScreenFactory((mc, parent) -> new OmniHudMainScreen(parent))
            );
            MinecraftForge.EVENT_BUS.register(this);
        });
    }

    @SubscribeEvent
    public void onPreOverlay(RenderGuiOverlayEvent.Pre event) {
        HudElementId id = OVERLAY_MAP.get(event.getOverlay().id());
        if (id == null) return;
        if (!HudTransformHelper.beginElement(event.getGuiGraphics(), id)) {
            event.setCanceled(true);
            return;
        }
        activeOverlay = id;
        if (id == HudElementId.CROSSHAIR && HudTransformHelper.shouldHideVanillaCrosshair()) {
            event.setCanceled(true);
            HudTransformHelper.endIfActive(event.getGuiGraphics(), id);
            activeOverlay = null;
        }
    }

    @SubscribeEvent
    public void onPostOverlay(RenderGuiOverlayEvent.Post event) {
        HudElementId id = activeOverlay;
        if (id != null && id == OVERLAY_MAP.get(event.getOverlay().id())) {
            HudTransformHelper.endIfActive(event.getGuiGraphics(), id);
            activeOverlay = null;
        }
    }

    @SubscribeEvent
    public void onPostGui(RenderGuiEvent.Post event) {
        HudTransformHelper.renderOverlayButtons(event.getGuiGraphics());
    }
}
