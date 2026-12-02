package com.omnihud.fabric;

import com.omnihud.screen.OmniHudMainScreen;
import com.terraformersmc.modmenu.api.ConfigScreenFactory;
import com.terraformersmc.modmenu.api.ModMenuApi;

public class OmniHudModMenu implements ModMenuApi {
    @Override
    public ConfigScreenFactory<?> getModConfigScreenFactory() {
        return OmniHudMainScreen::new;
    }
}
