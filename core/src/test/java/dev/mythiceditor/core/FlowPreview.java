package dev.mythiceditor.core;

import dev.mythiceditor.core.config.EditorSettings;
import dev.mythiceditor.core.mythic.NoopMythicAdapter;
import dev.mythiceditor.core.service.EditorCore;
import dev.mythiceditor.core.web.MainThreadRunner;
import java.nio.file.Files;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.function.Supplier;
import java.util.logging.Logger;

public final class FlowPreview {
    public static void main(String[] args) throws Exception {
        var root = Files.createTempDirectory("mythic-flow-");
        Files.createDirectories(root.resolve("Skills"));
        Files.writeString(root.resolve("Skills/demo.yml"), """
            Demo:
              Skills:
              - damage{a=2;unknown=yes} @PIR{r=5} # keep
              - delay 10
              - custom:
                - nested
              - message{m="a;b"}
            """);
        var settings = new EditorSettings();
        settings.bindAddress = "127.0.0.1";
        settings.port = 0;
        var id = UUID.randomUUID();
        var secondId = UUID.randomUUID();
        var runner = new MainThreadRunner() {
            public <T> CompletableFuture<T> run(Supplier<T> task) {
                return CompletableFuture.completedFuture(task.get());
            }
        };
        var core = new EditorCore(settings, root, new NoopMythicAdapter(root),
            (player, permission) -> id.equals(player) || secondId.equals(player), runner, Logger.getLogger("preview"), "Local test");
        Runtime.getRuntime().addShutdownHook(new Thread(core::shutdown));
        core.start();
        System.out.println(core.issueEditorUrl(id, "LocalTester"));
        System.out.println(core.issueEditorUrl(secondId, "SecondTester"));
        new CountDownLatch(1).await();
    }
}
