package com.omnihud.neoforge;

import com.omnihud.OmniHudMod;
import com.omnihud.config.HudElementId;
import com.omnihud.hud.HudTransformHelper;
import com.omnihud.screen.OmniHudMainScreen;
import net.minecraft.resources.ResourceLocation;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.ModContainer;
import net.neoforged.fml.common.Mod;
import net.neoforged.neoforge.client.event.RenderGuiEvent;
import net.neoforged.neoforge.client.event.RenderGuiLayerEvent;
import net.neoforged.neoforge.client.gui.IConfigScreenFactory;
import net.neoforged.neoforge.client.gui.VanillaGuiLayers;
import net.neoforged.neoforge.common.NeoForge;

import java.util.HashMap;
import java.util.Map;

@Mod(value = OmniHudMod.MOD_ID, dist = Dist.CLIENT)
public class OmniHudNeoForgeClient {
    private static final Map<ResourceLocation, HudElementId> LAYER_MAP = new HashMap<>();
    // Minecraft GUI rendering runs strictly on the client render thread
    private HudElementId activeLayer;

    static {
        LAYER_MAP.put(VanillaGuiLayers.HOTBAR, HudElementId.HOTBAR);
        LAYER_MAP.put(VanillaGuiLayers.PLAYER_HEALTH, HudElementId.HEALTH);
        LAYER_MAP.put(VanillaGuiLayers.ARMOR_LEVEL, HudElementId.ARMOR);
        LAYER_MAP.put(VanillaGuiLayers.FOOD_LEVEL, HudElementId.HUNGER);
        LAYER_MAP.put(VanillaGuiLayers.EXPERIENCE_BAR, HudElementId.XP_BAR);
        LAYER_MAP.put(VanillaGuiLayers.EXPERIENCE_LEVEL, HudElementId.XP_BAR);
        LAYER_MAP.put(VanillaGuiLayers.CROSSHAIR, HudElementId.CROSSHAIR);
        LAYER_MAP.put(VanillaGuiLayers.EFFECTS, HudElementId.EFFECTS);
    }

    public OmniHudNeoForgeClient(ModContainer container) {
        OmniHudMod.initClient();
        container.registerExtensionPoint(IConfigScreenFactory.class, (mc, parent) -> new OmniHudMainScreen(parent));
        NeoForge.EVENT_BUS.register(this);
    }

    @SubscribeEvent
    public void onPreLayer(RenderGuiLayerEvent.Pre event) {
        HudElementId id = LAYER_MAP.get(event.getName());
        if (id == null) return;
        if (!HudTransformHelper.beginElement(event.getGuiGraphics(), id)) {
            event.setCanceled(true);
            return;
        }
        activeLayer = id;
        if (id == HudElementId.CROSSHAIR && HudTransformHelper.shouldHideVanillaCrosshair()) {
            // Cancel vanilla crosshair sprite draw while still drawing custom crosshair in Post
            event.setCanceled(true);
            HudTransformHelper.endIfActive(event.getGuiGraphics(), id);
            activeLayer = null;
        }
    }

    @SubscribeEvent
    public void onPostLayer(RenderGuiLayerEvent.Post event) {
        HudElementId id = activeLayer;
        if (id != null && id == LAYER_MAP.get(event.getName())) {
            HudTransformHelper.endIfActive(event.getGuiGraphics(), id);
            activeLayer = null;
        }
    }

    @SubscribeEvent
    public void onPostGui(RenderGuiEvent.Post event) {
        HudTransformHelper.renderOverlayButtons(event.getGuiGraphics());
    }
}
