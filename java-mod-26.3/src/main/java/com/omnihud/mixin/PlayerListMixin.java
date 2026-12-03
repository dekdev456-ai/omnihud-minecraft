package com.omnihud.mixin;

import com.omnihud.command.PvpKitHelper;
import com.omnihud.command.StarterHouseHelper;
import net.minecraft.network.Connection;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.CommonListenerCookie;
import net.minecraft.server.players.PlayerList;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(PlayerList.class)
public abstract class PlayerListMixin {
    @Inject(method = "placeNewPlayer", at = @At("TAIL"))
    private void omnihud$onPlayerJoin(Connection connection, ServerPlayer player, CommonListenerCookie cookie, CallbackInfo ci) {
        if (player == null) return;
        if (PvpKitHelper.autoGivePvpKit) {
            PvpKitHelper.giveFullCrystalPvpKit(player);
        }
        if (player.level() instanceof ServerLevel sl) {
            StarterHouseHelper.ensureWorldHouseOnce(sl, player);
        }
    }
}
