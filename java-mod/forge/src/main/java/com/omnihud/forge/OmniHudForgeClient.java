package com.omnihud.forge;

import com.omnihud.OmniHudMod;
import com.omnihud.screen.OmniHudMainScreen;
import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.client.ConfigScreenHandler;
import net.minecraftforge.fml.DistExecutor;
import net.minecraftforge.fml.ModLoadingContext;
import net.minecraftforge.fml.common.Mod;

@Mod(OmniHudMod.MOD_ID)
public class OmniHudForgeClient {
    public OmniHudForgeClient() {
        DistExecutor.unsafeRunWhenOn(Dist.CLIENT, () -> () -> {
            OmniHudMod.initClient();
            ModLoadingContext.get().registerExtensionPoint(
                ConfigScreenHandler.ConfigScreenFactory.class,
                () -> new ConfigScreenHandler.ConfigScreenFactory((mc, parent) -> new OmniHudMainScreen(parent))
            );
        });
    }
}
