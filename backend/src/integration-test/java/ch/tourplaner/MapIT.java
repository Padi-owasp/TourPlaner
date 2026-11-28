package ch.tourplaner;

import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Mouse;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Playwright;
import com.microsoft.playwright.Request;
import com.microsoft.playwright.Route;
import io.quarkus.test.common.http.TestHTTPResource;
import io.quarkus.test.junit.QuarkusIntegrationTest;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.net.URISyntaxException;
import java.net.URL;
import java.nio.file.Path;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verifies the map in a real browser against the packaged application.
 * The external tile servers are replaced by local fakes.
 */
@QuarkusIntegrationTest
class MapIT {

    private static final Pattern OVERLAY_TILE = Pattern.compile("/cycling/(\\d+)/(\\d+)/(\\d+)\\.png$");

    private static Playwright playwright;
    private static Browser browser;

    /** Root URL of the running application. */
    @TestHTTPResource("/")
    URL index;

    private BrowserContext context;
    private Page page;

    /** Starts one headless browser shared by all tests. */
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

    /** Opens a fresh page whose tile requests are answered by local fakes. */
    @BeforeEach
    void openPageWithFakeTileServers() throws URISyntaxException {
        context = browser.newContext(new Browser.NewContextOptions().setViewportSize(1280, 800));
        Path style = resource("/fake-tiles/style.json");
        Path tile = resource("/fake-tiles/overlay-tile.png");
        context.route("https://tiles.openfreemap.org/**",
                route -> route.fulfill(new Route.FulfillOptions().setPath(style).setContentType("application/json")));
        context.route("https://tile.waymarkedtrails.org/**",
                route -> route.fulfill(new Route.FulfillOptions().setPath(tile).setContentType("image/png")));
        page = context.newPage();
    }

    /** Closes the page and its browser context. */
    @AfterEach
    void closeContext() {
        context.close();
    }

    /** The map fills the page beside the sidebar. */
    @Test
    void showsTheMap() {
        page.navigate(index.toString());
        assertThat(page.locator(".maplibregl-canvas")).isVisible();
        var box = page.locator("#map").boundingBox();
        assertTrue(box.width >= 900, "map must fill the viewport width beside the 300 px sidebar");
        assertTrue(box.height >= 790, "map must fill the 800 px viewport height");
    }

    /** The first overlay tiles cover Switzerland. */
    @Test
    void startsOverSwitzerland() {
        page.waitForRequest(overlayTile(8, x -> x == 133, y -> y == 90), () -> page.navigate(index.toString()));
    }

    /** Base map and cycling routes are credited. */
    @Test
    void creditsBaseMapAndCyclingRoutes() {
        page.navigate(index.toString());
        Locator attribution = page.locator(".maplibregl-ctrl-attrib");
        assertThat(attribution).isVisible();
        assertThat(attribution).containsText("OpenStreetMap");
        assertThat(attribution).containsText("Waymarked Trails");
    }

    /** The zoom-in button loads more detailed overlay tiles. */
    @Test
    void zoomButtonLoadsMoreDetailedTiles() {
        showInitialTiles();
        page.waitForRequest(overlayTile(9, x -> true, y -> true),
                () -> page.locator(".maplibregl-ctrl-zoom-in").click());
    }

    /** Dragging the map to the left loads tiles further east. */
    @Test
    void draggingPansTheMap() {
        showInitialTiles();
        page.waitForRequest(overlayTile(8, x -> x >= 137, y -> true), () -> {
            page.mouse().move(900, 450);
            page.mouse().down();
            page.mouse().move(132, 450, new Mouse.MoveOptions().setSteps(10));
            page.mouse().up();
        });
    }

    private void showInitialTiles() {
        page.waitForRequest(overlayTile(8, x -> true, y -> true), () -> page.navigate(index.toString()));
    }

    private static Predicate<Request> overlayTile(int zoom, Predicate<Integer> x, Predicate<Integer> y) {
        return request -> {
            Matcher m = OVERLAY_TILE.matcher(request.url());
            return m.find()
                    && Integer.parseInt(m.group(1)) == zoom
                    && x.test(Integer.parseInt(m.group(2)))
                    && y.test(Integer.parseInt(m.group(3)));
        };
    }

    private static Path resource(String name) throws URISyntaxException {
        return Path.of(MapIT.class.getResource(name).toURI());
    }
}
