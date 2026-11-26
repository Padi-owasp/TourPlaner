package ch.tourplaner.handbook;

import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Playwright;
import io.quarkus.test.common.http.TestHTTPResource;
import io.quarkus.test.junit.QuarkusIntegrationTest;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Takes the pictures for the handbook from the running application with the live map.
 * Runs only via {@code ./gradlew handbookScreenshots}; one test method per picture.
 */
@QuarkusIntegrationTest
@Tag("handbook")
class HandbookScreenshots {

    private static final int WIDTH = 1280;
    private static final int HEIGHT = 800;
    private static final long QUIET_MILLIS = 1_000;
    private static final double SETTLE_TIMEOUT_MILLIS = 30_000;

    private static Playwright playwright;
    private static Browser browser;

    /** Root URL of the running application. */
    @TestHTTPResource("/")
    URL index;

    private BrowserContext context;
    private Page page;
    private int openRequests;
    private long lastNetworkActivity;

    /** Starts one headless browser shared by all pictures. */
    @BeforeAll
    static void launchBrowser() {
        playwright = Playwright.create();
        browser = playwright.chromium().launch();
    }

    /** Stops the shared browser. */
    @AfterAll
    static void closeBrowser() {
        playwright.close();
    }

    /** Opens a fresh page with the handbook's picture size. */
    @BeforeEach
    void openPage() {
        context = browser.newContext(new Browser.NewContextOptions().setViewportSize(WIDTH, HEIGHT));
        page = context.newPage();
        openRequests = 0;
        lastNetworkActivity = System.currentTimeMillis();
        page.onRequest(request -> networkActivity(+1));
        page.onRequestFinished(request -> networkActivity(-1));
        page.onRequestFailed(request -> networkActivity(-1));
    }

    /** Closes the page and its browser context. */
    @AfterEach
    void closeContext() {
        context.close();
    }

    /** Chapter "Getting started": the map as it appears when the tool opens. */
    @Test
    void gettingStartedMap() throws IOException {
        page.waitForResponse(
                response -> response.url().contains("tile.waymarkedtrails.org/cycling/") && response.status() == 200,
                new Page.WaitForResponseOptions().setTimeout(20_000),
                () -> page.navigate(index.toString()));
        waitUntilNetworkQuiet();
        capture("getting-started-map");
    }

    private void networkActivity(int change) {
        openRequests += change;
        lastNetworkActivity = System.currentTimeMillis();
    }

    // Playwright's NETWORKIDLE fires once per navigation and can be reached in the pause between
    // the base map and the overlay tiles; counting open requests waits for all of them.
    private void waitUntilNetworkQuiet() {
        page.waitForCondition(
                () -> openRequests == 0 && System.currentTimeMillis() - lastNetworkActivity >= QUIET_MILLIS,
                new Page.WaitForConditionOptions().setTimeout(SETTLE_TIMEOUT_MILLIS));
    }

    private void capture(String name) throws IOException {
        byte[] png = page.screenshot();
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(png));
        assertEquals(WIDTH, image.getWidth());
        assertEquals(HEIGHT, image.getHeight());
        Files.write(imagesDir().resolve(name + ".png"), png);
    }

    private static Path imagesDir() {
        String dir = System.getProperty("handbook.imagesDir");
        assertNotNull(dir, "system property handbook.imagesDir is missing");
        Path path = Path.of(dir);
        assertTrue(Files.isDirectory(path), "handbook images directory must exist: " + dir);
        return path;
    }
}
