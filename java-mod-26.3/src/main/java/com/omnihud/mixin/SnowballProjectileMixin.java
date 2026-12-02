package com.omnihud.mixin;

import com.omnihud.command.SnowballWeaponHelper;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.projectile.throwableitemprojectile.Snowball;
import net.minecraft.world.phys.EntityHitResult;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Snowball.class)
public abstract class SnowballProjectileMixin {
    @Inject(method = "onHitEntity", at = @At("TAIL"))
    private void omnihud$onHitEntity(EntityHitResult result, CallbackInfo ci) {
        Entity self = (Entity) (Object) this;
        if (self.level() instanceof ServerLevel sl && result != null && result.getEntity() != null) {
            SnowballWeaponHelper.applyLethalSnowball(sl, result.getEntity());
        }
    }
}
