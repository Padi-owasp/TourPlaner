package ch.tourplaner.handbook;

import io.quarkus.test.junit.QuarkusIntegrationTest;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Takes the pictures for the handbook from the running application.
 * Runs only via {@code ./gradlew handbookScreenshots}.
 */
@QuarkusIntegrationTest
@Tag("handbook")
class HandbookScreenshots {

    /** The directory for the handbook pictures is handed over by the build. */
    @Test
    void imagesDirectoryIsConfigured() {
        String dir = System.getProperty("handbook.imagesDir");
        assertNotNull(dir, "system property handbook.imagesDir is missing");
        assertTrue(Files.isDirectory(Path.of(dir)), "handbook images directory must exist: " + dir);
    }
}
