package com.omnihud.mixin;

import com.omnihud.command.RadarWeaponHelper;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.InteractionResultHolder;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.context.UseOnContext;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.Vec3;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(Item.class)
public abstract class RadarItemUseMixin {
    @Inject(method = "useOn", at = @At("HEAD"), cancellable = true)
    private void omnihud$radarUseOn(UseOnContext context, CallbackInfoReturnable<InteractionResult> cir) {
        if (context == null || !RadarWeaponHelper.isRadarItem(context.getItemInHand())) return;
        if (context.getLevel() instanceof ServerLevel sl && context.getPlayer() != null) {
            RadarWeaponHelper.activateRadar(sl, context.getPlayer(), Vec3.atBottomCenterOf(context.getClickedPos().above()));
        }
        cir.setReturnValue(InteractionResult.sidedSuccess(context.getLevel().isClientSide));
    }

    @Inject(method = "use", at = @At("HEAD"), cancellable = true)
    private void omnihud$radarUse(Level level, Player player, InteractionHand hand, CallbackInfoReturnable<InteractionResultHolder<ItemStack>> cir) {
        if (player == null) return;
        ItemStack stack = player.getItemInHand(hand);
        if (!RadarWeaponHelper.isRadarItem(stack)) return;
        if (level instanceof ServerLevel sl) {
            RadarWeaponHelper.activateRadar(sl, player, null);
        }
        cir.setReturnValue(InteractionResultHolder.sidedSuccess(stack, level.isClientSide));
    }
}
