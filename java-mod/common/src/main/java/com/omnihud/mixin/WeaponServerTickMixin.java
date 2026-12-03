package com.omnihud.mixin;

import com.omnihud.command.BatWeaponHelper;
import com.omnihud.command.RadarWeaponHelper;
import net.minecraft.server.MinecraftServer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

import java.util.function.BooleanSupplier;

@Mixin(MinecraftServer.class)
public abstract class WeaponServerTickMixin {
    @Inject(method = "tickServer", at = @At("TAIL"))
    private void omnihud$onTickServer(BooleanSupplier hasTimeLeft, CallbackInfo ci) {
        MinecraftServer srv = (MinecraftServer) (Object) this;
        BatWeaponHelper.tickServer(srv);
        RadarWeaponHelper.tickServer(srv);
    }
}
