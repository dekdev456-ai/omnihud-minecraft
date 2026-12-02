package com.omnihud;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public final class OmniHudMod {
    public static final String MOD_ID = "omnihud";
    public static final Logger LOG = LoggerFactory.getLogger("OmniHUD");

    private OmniHudMod() {}

    public static void initClient() {
        LOG.info("OmniHUD Studio initializing...");
    }
}
