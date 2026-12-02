package com.omnihud;

import com.omnihud.command.SnowballWeaponHelper;
import com.omnihud.config.OmniHudConfig;
import com.omnihud.hud.MotionHudHelper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public final class OmniHudMod {
    public static final String MOD_ID = "omnihud";
    public static final Logger LOG = LoggerFactory.getLogger("OmniHUD");

    private OmniHudMod() {}

    public static void initClient() {
        LOG.info("OmniHUD Studio v5.0 (Horizon 100+ FPS) initializing...");
        OmniHudConfig.get();
        SnowballWeaponHelper.onClientAttackHook = MotionHudHelper::triggerHitConfirm;
    }
}
