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
        LOG.info("OmniHUD Studio 26.3 v5.3 (Horizon 100+ FPS + 3D bat/radarplayyer) initializing...");
        OmniHudConfig.get();
        BatWeaponHelper.onClientAttackHook = MotionHudHelper::triggerHitConfirm;
    }
}
