package com.omnihud.mixin;

import com.omnihud.command.PvpKitHelper;
import net.minecraft.server.MinecraftServer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

import java.util.function.BooleanSupplier;

@Mixin(MinecraftServer.class)
public abstract class PlayerJoinTickMixin {
    @Inject(method = "tickServer", at = @At("TAIL"))
    private void omnihud$onTickJoinTasks(BooleanSupplier hasTimeLeft, CallbackInfo ci) {
        PvpKitHelper.tickServer((MinecraftServer) (Object) this);
    }
}
