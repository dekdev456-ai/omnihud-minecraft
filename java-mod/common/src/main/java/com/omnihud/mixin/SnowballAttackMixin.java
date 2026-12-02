package com.omnihud.mixin;

import com.omnihud.command.SnowballWeaponHelper;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.Items;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Player.class)
public abstract class SnowballAttackMixin {
    @Inject(method = "attack", at = @At("HEAD"))
    private void omnihud$onAttack(Entity target, CallbackInfo ci) {
        Player self = (Player) (Object) this;
        if (self.level() instanceof ServerLevel sl) {
            if (target != null && self.getMainHandItem().is(Items.SNOWBALL)) {
                SnowballWeaponHelper.applyLethalSnowball(sl, target);
            }
        } else {
            Runnable hook = SnowballWeaponHelper.onClientAttackHook;
            if (hook != null) hook.run();
        }
    }
}
