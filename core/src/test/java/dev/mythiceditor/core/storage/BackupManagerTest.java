package dev.mythiceditor.core.storage;

import static org.junit.jupiter.api.Assertions.*;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class BackupManagerTest {
    @Test
    void writesBackupUnderRelativePath(@TempDir Path tmp) throws IOException {
        Files.createDirectories(tmp.resolve("Skills"));
        Path original = tmp.resolve("Skills/Fire.yml");
        Files.writeString(original, "FireBall:\n  Skills: []\n");
        BackupManager bm = new BackupManager(tmp, "backups", 10);
        Path backup = bm.backup(original, "FireBall:\n  Skills: []\n".getBytes(StandardCharsets.UTF_8));
        assertTrue(Files.exists(backup));
        String stamp = bm.list(1).getFirst();
        assertEquals(Files.readString(original), bm.snapshot(stamp, "Skills/Fire.yml"));
        assertThrows(IOException.class, () -> bm.snapshot(stamp, "../Skills/Fire.yml"));
        assertThrows(IOException.class, () -> bm.snapshot("..", "Skills/Fire.yml"));
        assertTrue(backup.startsWith(bm.backupRoot()));
        assertEquals("FireBall:\n  Skills: []\n", Files.readString(backup));
    }

    @Test
    void listsOnlyRevisionsContainingRequestedFile(@TempDir Path tmp) throws IOException {
        Path fire = tmp.resolve("Skills/Fire.yml"), frost = tmp.resolve("Skills/Frost.yml");
        Files.createDirectories(fire.getParent()); Files.writeString(fire, "fire"); Files.writeString(frost, "frost");
        BackupManager bm = new BackupManager(tmp, "backups", 10);
        bm.backup(fire, "old fire".getBytes(StandardCharsets.UTF_8));
        bm.backup(frost, "old frost".getBytes(StandardCharsets.UTF_8));
        assertEquals(1, bm.listForFile("Skills/Fire.yml", 100).size());
        assertTrue(bm.listForFile("Skills/Missing.yml", 100).isEmpty());
        assertThrows(IOException.class, () -> bm.listForFile("../secrets", 100));
    }

    @Test
    void prunesOldBackupsBeyondRetention() throws IOException, InterruptedException {
        Files.createDirectories(tmp2());
        Path root = tmp2();
        Path original = root.resolve("Skills/Fire.yml");
        Files.createDirectories(original.getParent());
        Files.writeString(original, "x");
        BackupManager bm = new BackupManager(root, "backups", 2);
        for (int i = 0; i < 5; i++) {
            bm.backup(original, ("v" + i).getBytes(StandardCharsets.UTF_8));
            Thread.sleep(5);
        }
        assertTrue(bm.list(100).size() <= 2);
    }

    private Path tmp2() throws IOException {
        return Files.createTempDirectory("mebackup");
    }

    @Test
    void rejectsBackupDirOutsideRoot(@TempDir Path tmp) {
        assertThrows(IllegalArgumentException.class, () -> new BackupManager(tmp, "../escape", 5));
    }
}
