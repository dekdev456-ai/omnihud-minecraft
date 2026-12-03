package com.omnihud.mixin;

import com.omnihud.command.BatWeaponHelper;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Player.class)
public abstract class BatAttackMixin {
    @Inject(method = "attack", at = @At("HEAD"))
    private void omnihud$onAttack(Entity target, CallbackInfo ci) {
        Player self = (Player) (Object) this;
        if (self.level() instanceof ServerLevel sl) {
            if (target != null && BatWeaponHelper.isBatItem(self.getMainHandItem())) {
                BatWeaponHelper.applyLethalBat(sl, target);
            }
        } else {
            Runnable hook = BatWeaponHelper.onClientAttackHook;
            if (hook != null) hook.run();
        }
    }
}
