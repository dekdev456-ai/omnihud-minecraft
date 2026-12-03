package com.omnihud.command;

import net.minecraft.client.Minecraft;
import net.minecraft.client.server.IntegratedServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;

/**
 * Executes any Minecraft command seamlessly in Singleplayer (IntegratedServer, even without Cheats enabled)
 * or sends it cleanly to Multiplayer servers via ClientPacketListener.
 */
public final class CommandExecutor {
    private CommandExecutor() {}

    public static String execute(String rawCommand) {
        if (rawCommand == null || rawCommand.isBlank()) {
            return "กรุณาพิมพ์คำสั่งก่อนรัน";
        }
        String cmdNoSlash = rawCommand.trim();
        while (cmdNoSlash.startsWith("/")) {
            cmdNoSlash = cmdNoSlash.substring(1);
        }
        if (cmdNoSlash.isEmpty()) {
            return "กรุณาพิมพ์คำสั่งก่อนรัน";
        }

        Minecraft mc = Minecraft.getInstance();
        if (mc == null || mc.player == null) {
            return "กรุณาเข้าโลกเกมก่อนใช้งานคำสั่ง";
        }

        final String finalCmd = cmdNoSlash;
        IntegratedServer server = mc.getSingleplayerServer();
        if (server != null) {
            server.execute(() -> {
                ServerPlayer sp = server.getPlayerList().getPlayer(mc.player.getUUID());
                if (sp != null) {
                    server.getCommands().performPrefixedCommand(
                        sp.createCommandSourceStack().withPermission(4),
                        finalCmd
                    );
                }
            });
            return "OK: /" + finalCmd;
        }

        if (mc.player.connection != null) {
            mc.player.connection.sendCommand(finalCmd);
            return "Sent: /" + finalCmd;
        }
        return "ไม่พบการเชื่อมต่อเซิร์ฟเวอร์";
    }

    public static String givePvpKitNow() {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || mc.player == null) {
            return "กรุณาเข้าโลกเกมก่อนรับชุด PvP";
        }
        IntegratedServer server = mc.getSingleplayerServer();
        if (server != null) {
            server.execute(() -> {
                ServerPlayer sp = server.getPlayerList().getPlayer(mc.player.getUUID());
                if (sp != null) {
                    PvpKitHelper.giveFullCrystalPvpKit(sp);
                }
            });
            return "ได้รับชุด Crystal PvP + Enchant เต็มชุดแล้ว!";
        }

        if (mc.player.connection != null) {
            mc.player.connection.sendCommand("give @s netherite_sword{Enchantments:[{id:sharpness,lvl:5},{id:unbreaking,lvl:3},{id:mending,lvl:1}]} 1");
            mc.player.connection.sendCommand("give @s wooden_sword[custom_name='\"bat\"'] 1");
            mc.player.connection.sendCommand("give @s end_crystal 64");
            mc.player.connection.sendCommand("give @s obsidian 64");
            mc.player.connection.sendCommand("give @s respawn_anchor 64");
            mc.player.connection.sendCommand("give @s glowstone 64");
            mc.player.connection.sendCommand("give @s enchanted_golden_apple 64");
            mc.player.connection.sendCommand("give @s totem_of_undying 3");
            mc.player.connection.sendCommand("give @s nether_star[custom_name='\"OmniHUD Settings\"'] 1");
            mc.player.connection.sendCommand("give @s recovery_compass 16");
            return "ส่งคำสั่งเสกชุด Crystal PvP + radarplayyer ไปยังเซิร์ฟเวอร์แล้ว!";
        }
        return "ไม่พบการเชื่อมต่อเซิร์ฟเวอร์";
    }

    public static String buildHouseNow() {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || mc.player == null) {
            return "กรุณาเข้าโลกเกมก่อนสร้างบ้าน";
        }
        IntegratedServer server = mc.getSingleplayerServer();
        if (server != null) {
            server.execute(() -> {
                ServerPlayer sp = server.getPlayerList().getPlayer(mc.player.getUUID());
                if (sp != null && sp.level() instanceof ServerLevel sl) {
                    StarterHouseHelper.buildStockedHouse(sl, sp.blockPosition().offset(4, -1, -4), sp);
                }
            });
            return "กำลังสร้างบ้านพร้อมเตียง + ที่เก็บของ + เสบียง + อาวุธตรงหน้าแล้ว!";
        }
        if (mc.player.connection != null) {
            mc.player.connection.sendCommand("fill ~4 ~-1 ~-4 ~12 ~-1 ~4 stone_bricks");
            mc.player.connection.sendCommand("fill ~4 ~0 ~-4 ~12 ~4 ~4 oak_planks hollow");
            mc.player.connection.sendCommand("fill ~4 ~0 ~0 ~4 ~1 ~0 air");
            return "ส่งคำสั่งสร้างโครงบ้านไปยังเซิร์ฟเวอร์แล้ว!";
        }
        return "ไม่พบการเชื่อมต่อเซิร์ฟเวอร์";
    }
}
