package com.omnihud;

import net.fabricmc.api.ClientModInitializer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public class OmniHudMod implements ClientModInitializer {
    public static final String MOD_ID = "omnihud";
    public static final Logger LOG = LoggerFactory.getLogger("OmniHUD");

    @Override
    public void onInitializeClient() {
        LOG.info("OmniHUD Studio 26.3 initializing...");
    }
}
