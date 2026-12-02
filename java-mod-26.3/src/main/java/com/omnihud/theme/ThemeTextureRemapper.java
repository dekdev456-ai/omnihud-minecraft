package com.omnihud.theme;

import com.omnihud.config.OmniHudConfig;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.resources.Identifier;

import java.util.HashMap;
import java.util.Map;

/**
 * Zero-allocation O(1) texture path remapper for 26.3 containers, recipe book, and hotbar sprites.
 */
public final class ThemeTextureRemapper {
    @SuppressWarnings("unchecked")
    private static final Map<Identifier, Identifier>[] CONTAINER_MAPS = new Map[UiTheme.values().length];
    private static final Identifier[] HOTBAR_TEX = new Identifier[UiTheme.values().length];
    private static final Identifier[] HOTBAR_SEL_TEX = new Identifier[UiTheme.values().length];
    private static final Identifier[] HOTBAR_OFF_L_TEX = new Identifier[UiTheme.values().length];
    private static final Identifier[] HOTBAR_OFF_R_TEX = new Identifier[UiTheme.values().length];

    private static final Identifier SPRITE_HOTBAR = Identifier.withDefaultNamespace("hud/hotbar");
    private static final Identifier SPRITE_HOTBAR_SEL = Identifier.withDefaultNamespace("hud/hotbar_selection");
    private static final Identifier SPRITE_HOTBAR_OFF_L = Identifier.withDefaultNamespace("hud/hotbar_offhand_left");
    private static final Identifier SPRITE_HOTBAR_OFF_R = Identifier.withDefaultNamespace("hud/hotbar_offhand_right");

    private static final String[] CONTAINER_PATHS = {
        "textures/gui/container/anvil.png",
        "textures/gui/container/beacon.png",
        "textures/gui/container/blast_furnace.png",
        "textures/gui/container/brewing_stand.png",
        "textures/gui/container/cartography_table.png",
        "textures/gui/container/crafter.png",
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
        "textures/gui/container/loom.png",
        "textures/gui/container/nautilus.png",
        "textures/gui/container/shulker_box.png",
        "textures/gui/container/smithing.png",
        "textures/gui/container/smoker.png",
        "textures/gui/container/stonecutter.png",
        "textures/gui/container/villager.png",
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
            Map<Identifier, Identifier> map = new HashMap<>(64);
            for (String p : CONTAINER_PATHS) {
                String sub = p.substring("textures/gui/".length());
                map.put(
                    Identifier.withDefaultNamespace(p),
                    Identifier.fromNamespaceAndPath("omnihud", "textures/themes/" + slug + "/" + sub)
                );
            }
            CONTAINER_MAPS[idx] = map;
            HOTBAR_TEX[idx] = Identifier.fromNamespaceAndPath("omnihud", "textures/themes/" + slug + "/hotbar.png");
            HOTBAR_SEL_TEX[idx] = Identifier.fromNamespaceAndPath("omnihud", "textures/themes/" + slug + "/hotbar_selection.png");
            HOTBAR_OFF_L_TEX[idx] = Identifier.fromNamespaceAndPath("omnihud", "textures/themes/" + slug + "/hotbar_offhand_left.png");
            HOTBAR_OFF_R_TEX[idx] = Identifier.fromNamespaceAndPath("omnihud", "textures/themes/" + slug + "/hotbar_offhand_right.png");
        }
    }

    private ThemeTextureRemapper() {}

    public static Identifier remapTexture(Identifier loc) {
        if (loc == null) return null;
        OmniHudConfig cfg = OmniHudConfig.get();
        if (!cfg.themeContainers || !cfg.theme.isCustom()) return loc;
        Map<Identifier, Identifier> map = CONTAINER_MAPS[cfg.theme.ordinal()];
        if (map == null) return loc;
        Identifier mapped = map.get(loc);
        return mapped != null ? mapped : loc;
    }

    public static Identifier getHotbarSpriteReplacement(Identifier sprite) {
        if (sprite == null) return null;
        OmniHudConfig cfg = OmniHudConfig.get();
        if (!cfg.themeHotbar || !cfg.theme.isCustom()) return null;
        int idx = cfg.theme.ordinal();
        if (sprite.equals(SPRITE_HOTBAR)) return HOTBAR_TEX[idx];
        if (sprite.equals(SPRITE_HOTBAR_SEL)) return HOTBAR_SEL_TEX[idx];
        if (sprite.equals(SPRITE_HOTBAR_OFF_L)) return HOTBAR_OFF_L_TEX[idx];
        if (sprite.equals(SPRITE_HOTBAR_OFF_R)) return HOTBAR_OFF_R_TEX[idx];
        return null;
    }

    public static int remapContainerLabelColor(int color) {
        if ((color & 0x00FFFFFF) != 0x404040) {
            return color;
        }
        OmniHudConfig cfg = OmniHudConfig.get();
        if (!cfg.themeContainers || !cfg.theme.isCustom()) {
            return color;
        }
        Minecraft mc = Minecraft.getInstance();
        if (mc != null && mc.gui.screen() instanceof AbstractContainerScreen<?>) {
            return 0xFFF4F8FF;
        }
        return color;
    }
}
