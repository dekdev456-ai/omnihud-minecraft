package com.omnihud.theme;

import com.omnihud.config.OmniHudConfig;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.resources.ResourceLocation;

import java.util.HashMap;
import java.util.Map;

/**
 * Zero-allocation O(1) texture path remapper for 1.20.1 containers, recipe book, and widgets hotbar.
 */
public final class ThemeTextureRemapper {
    public static boolean inContainerScreen = false;

    @SuppressWarnings("unchecked")
    private static final Map<ResourceLocation, ResourceLocation>[] CONTAINER_MAPS = new Map[UiTheme.values().length];
    private static final ResourceLocation WIDGETS_VANILLA = new ResourceLocation("minecraft", "textures/gui/widgets.png");
    private static final ResourceLocation[] WIDGETS_THEMES = new ResourceLocation[UiTheme.values().length];

    private static final String[] CONTAINER_PATHS = {
        "textures/gui/container/anvil.png",
        "textures/gui/container/beacon.png",
        "textures/gui/container/blast_furnace.png",
        "textures/gui/container/brewing_stand.png",
        "textures/gui/container/bundle.png",
        "textures/gui/container/cartography_table.png",
        "textures/gui/container/crafting_table.png",
        "textures/gui/container/dispenser.png",
        "textures/gui/container/enchanting_table.png",
        "textures/gui/container/furnace.png",
        "textures/gui/container/gamemode_switcher.png",
        "textures/gui/container/generic_54.png",
        "textures/gui/container/grindstone.png",
        "textures/gui/container/hopper.png",
        "textures/gui/container/horse.png",
        "textures/gui/container/inventory.png",
        "textures/gui/container/legacy_smithing.png",
        "textures/gui/container/loom.png",
        "textures/gui/container/shulker_box.png",
        "textures/gui/container/smithing.png",
        "textures/gui/container/smoker.png",
        "textures/gui/container/stonecutter.png",
        "textures/gui/container/villager2.png",
        "textures/gui/container/creative_inventory/tabs.png",
        "textures/gui/container/creative_inventory/tab_items.png",
        "textures/gui/container/creative_inventory/tab_item_search.png",
        "textures/gui/container/creative_inventory/tab_inventory.png",
        "textures/gui/recipe_book.png"
    };

    static {
        for (UiTheme theme : UiTheme.values()) {
            if (!theme.isCustom()) continue;
            int idx = theme.ordinal();
            String slug = theme.name().toLowerCase();
            Map<ResourceLocation, ResourceLocation> map = new HashMap<>(64);
            for (String p : CONTAINER_PATHS) {
                String sub = p.substring("textures/gui/".length());
                map.put(
                    new ResourceLocation("minecraft", p),
                    new ResourceLocation("omnihud", "textures/themes/" + slug + "/" + sub)
                );
            }
            CONTAINER_MAPS[idx] = map;
            WIDGETS_THEMES[idx] = new ResourceLocation("omnihud", "textures/themes/" + slug + "/widgets.png");
        }
    }

    private ThemeTextureRemapper() {}

    public static ResourceLocation remapTexture(ResourceLocation loc) {
        if (loc == null) return null;
        if (!inContainerScreen && !loc.equals(WIDGETS_VANILLA)) return loc;
        OmniHudConfig cfg = OmniHudConfig.get();
        if (!cfg.theme.isCustom()) return loc;
        int idx = cfg.theme.ordinal();
        if (cfg.themeHotbar && loc.equals(WIDGETS_VANILLA)) {
            return WIDGETS_THEMES[idx];
        }
        if (inContainerScreen && cfg.themeContainers) {
            Map<ResourceLocation, ResourceLocation> map = CONTAINER_MAPS[idx];
            if (map != null) {
                ResourceLocation mapped = map.get(loc);
                if (mapped != null) return mapped;
            }
        }
        return loc;
    }

    public static int remapContainerLabelColor(int color) {
        if (!inContainerScreen || (color & 0x00FFFFFF) != 0x404040) {
            return color;
        }
        OmniHudConfig cfg = OmniHudConfig.get();
        if (!cfg.themeContainers || !cfg.theme.isCustom()) {
            return color;
        }
        return 0xFFF4F8FF;
    }
}
