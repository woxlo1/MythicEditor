package dev.mythiceditor.platform;

import java.util.UUID;
import java.util.concurrent.TimeUnit;

import org.bukkit.Bukkit;
import org.bukkit.entity.Player;

import dev.mythiceditor.core.web.MainThreadRunner;
import dev.mythiceditor.core.web.SkillTestRunner;

/** Runs MythicMobs' documented test-cast command as the authenticated online player. */
public final class BukkitSkillTestRunner implements SkillTestRunner {
    private final MainThreadRunner mainThread;

    public BukkitSkillTestRunner(MainThreadRunner mainThread) { this.mainThread = mainThread; }

    @Override
    public Result castAsPlayer(UUID playerId, String skillId) {
        try {
            return mainThread.run(() -> {
                Player player = Bukkit.getPlayer(playerId);
                if (player == null || !player.isOnline()) return new Result(false, "The session player is not online");
                if (!player.hasPermission("mythicmobs.command.test.cast"))
                    return new Result(false, "Missing MythicMobs permission mythicmobs.command.test.cast");
                boolean dispatched = Bukkit.dispatchCommand(player, "mm test cast " + skillId);
                return new Result(dispatched, dispatched
                    ? "Test cast dispatched as " + player.getName() + "; check in-game feedback and server logs for runtime errors"
                    : "MythicMobs did not accept the test-cast command");
            }).get(5, TimeUnit.SECONDS);
        } catch (Exception ex) {
            return new Result(false, "Test cast timed out or failed to reach the server main thread");
        }
    }
}
