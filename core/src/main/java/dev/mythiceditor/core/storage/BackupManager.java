package dev.mythiceditor.core.storage;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;

/** Writes a timestamped copy of a file before it is modified or deleted: {backupDir}/{yyyyMMdd-HHmmss-SSS}/{relative path}. */
public final class BackupManager {
    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss-SSS");

    private final Path root;
    private final Path backupRoot;
    private final int retention;

    public BackupManager(Path realRoot, String backupDirName, int retention) {
        this.root = realRoot;
        Path b = realRoot.resolve(backupDirName == null || backupDirName.isBlank() ? "backups" : backupDirName).normalize();
        if (!b.startsWith(realRoot) || b.equals(realRoot)) {
            throw new IllegalArgumentException("storage.backup-dir must be a sub folder of the MythicMobs folder");
        }
        this.backupRoot = b;
        this.retention = retention;
    }

    public Path backupRoot() {
        return backupRoot;
    }

    /** @return the created backup file */
    public synchronized Path backup(Path original, byte[] content) throws IOException {
        String rel = root.relativize(original.toAbsolutePath().normalize()).toString();
        String stamp = FMT.format(LocalDateTime.now());
        Path dir = backupRoot.resolve(stamp);
        int n = 0;
        while (Files.exists(dir)) dir = backupRoot.resolve(stamp + "-" + (++n));
        Path target = dir.resolve(rel).normalize();
        if (!target.startsWith(backupRoot)) throw new IOException("Refusing to write backup outside of the backup folder");
        Files.createDirectories(target.getParent());
        Files.write(target, content);
        prune();
        return target;
    }

    public synchronized String snapshot(String stamp, String file) throws IOException {
        if (!stamp.matches("[0-9]{8}-[0-9]{6}-[0-9]{3}(-[0-9]+)?") || !list(100).contains(stamp))
            throw new IOException("Unknown revision");
        Path relative = Path.of(file);
        if (relative.isAbsolute() || !relative.normalize().equals(relative) || relative.startsWith(".."))
            throw new IOException("Invalid relative path");
        Path path = backupRoot.resolve(stamp).resolve(relative);
        for (Path part = path; !part.equals(root); part = part.getParent()) {
            if (part == null || Files.isSymbolicLink(part)) throw new IOException("Invalid snapshot path");
        }
        if (!Files.isRegularFile(path) || Files.size(path) > 2097152) throw new IOException("Unavailable revision");
        return Files.readString(path);
    }

    public List<String> list(int limit) throws IOException {
        List<String> out = new ArrayList<>();
        if (!Files.isDirectory(backupRoot)) return out;
        try (Stream<Path> s = Files.list(backupRoot)) {
            s.filter(Files::isDirectory).map(p -> p.getFileName().toString()).sorted(Comparator.reverseOrder()).limit(limit).forEach(out::add);
        }
        return out;
    }

    /** Lists revisions that actually contain a bounded snapshot for the requested project file. */
    public List<String> listForFile(String file, int limit) throws IOException {
        Path relative = Path.of(file);
        if (relative.isAbsolute() || !relative.normalize().equals(relative) || relative.startsWith(".."))
            throw new IOException("Invalid relative path");
        List<String> out = new ArrayList<>();
        for (String stamp : list(100)) {
            Path candidate = backupRoot.resolve(stamp).resolve(relative).normalize();
            if (!candidate.startsWith(backupRoot)) throw new IOException("Invalid relative path");
            boolean safe = true;
            for (Path part = candidate; part != null && part.startsWith(backupRoot); part = part.getParent()) {
                if (Files.isSymbolicLink(part)) { safe = false; break; }
            }
            if (safe && Files.isRegularFile(candidate) && Files.size(candidate) <= 2097152) out.add(stamp);
            if (out.size() >= limit) break;
        }
        return out;
    }

    private void prune() {
        try (Stream<Path> s = Files.list(backupRoot)) {
            List<Path> sets = new ArrayList<>(s.filter(Files::isDirectory).sorted().toList());
            int excess = sets.size() - retention;
            for (int i = 0; i < excess; i++) deleteTree(sets.get(i));
        } catch (IOException ignored) {
            // pruning is best effort
        }
    }

    private static void deleteTree(Path dir) throws IOException {
        try (Stream<Path> walk = Files.walk(dir)) {
            for (Path p : walk.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(p);
        }
    }
}
