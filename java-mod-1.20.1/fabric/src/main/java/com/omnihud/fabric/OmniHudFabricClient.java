package com.omnihud.fabric;

import com.omnihud.OmniHudMod;
import net.fabricmc.api.ClientModInitializer;

public class OmniHudFabricClient implements ClientModInitializer {
    @Override
    public void onInitializeClient() {
        OmniHudMod.initClient();
    }
}
