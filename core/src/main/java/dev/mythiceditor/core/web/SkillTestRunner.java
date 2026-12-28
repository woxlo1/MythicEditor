package dev.mythiceditor.core.web;

import java.util.UUID;

/** Platform bridge for a permission-checked MythicMobs test cast. */
@FunctionalInterface
public interface SkillTestRunner {
    record Result(boolean dispatched, String message) {}
    Result castAsPlayer(UUID playerId, String skillId);
}
