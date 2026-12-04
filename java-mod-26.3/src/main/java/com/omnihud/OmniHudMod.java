package com.omnihud;

import com.omnihud.command.BatWeaponHelper;
import com.omnihud.config.OmniHudConfig;
import com.omnihud.hud.MotionHudHelper;
import net.fabricmc.api.ClientModInitializer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public class OmniHudMod implements ClientModInitializer {
    public static final String MOD_ID = "omnihud";
    public static final Logger LOG = LoggerFactory.getLogger("OmniHUD");

    @Override
    public void onInitializeClient() {
        LOG.info("OmniHUD v6.1 (26.3) initializing...");
        OmniHudConfig.get();
        BatWeaponHelper.onClientAttackHook = MotionHudHelper::triggerHitConfirm;
    }
}
