package ch.tourplaner.handbook;

import ch.tourplaner.FakeNominatim;
import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Playwright;
import com.microsoft.playwright.Request;
import com.microsoft.playwright.Route;
import com.microsoft.playwright.TimeoutError;
import com.microsoft.playwright.options.AriaRole;
import io.quarkus.test.common.WithTestResource;
import io.quarkus.test.common.http.TestHTTPResource;
import io.quarkus.test.junit.QuarkusIntegrationTest;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import javax.imageio.ImageIO;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Takes the pictures for the handbook from the running application with the live map.
 * Runs only via {@code ./gradlew handbookScreenshots}; one test method per picture.
 */
@QuarkusIntegrationTest
@Tag("handbook")
@WithTestResource(FakeNominatim.class)
class HandbookScreenshots {

    private static final int WIDTH = 1280;
    private static final int HEIGHT = 800;
    private static final long QUIET_MILLIS = 1_000;
    private static final double FIRST_TILE_TIMEOUT_MILLIS = 20_000;
    private static final double QUIET_TIMEOUT_MILLIS = 30_000;
    private static final double SUGGESTION_TIMEOUT_MILLIS = 10_000;

    private static Playwright playwright;
    private static Browser browser;

    /** Root URL of the running application. */
    @TestHTTPResource("/")
    URL index;

    private BrowserContext context;
    private Page page;
    private final Set<Request> openRequests = ConcurrentHashMap.newKeySet();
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
        openRequests.clear();
        lastNetworkActivity = System.currentTimeMillis();
        page.onRequest(request -> {
            openRequests.add(request);
            touchNetwork();
        });
        page.onRequestFinished(this::requestDone);
        page.onRequestFailed(this::requestDone);
    }

    /** Closes the page and its browser context. */
    @AfterEach
    void closeContext() {
        context.close();
    }

    /** Chapter "Getting started": the map as it appears when the tool opens. */
    @Test
    void gettingStartedMap() throws IOException {
        openAndWaitForMap();
        waitUntilNetworkQuiet();
        capture("getting-started-map");
    }

    /** Chapter "Waypoints": start chosen, a destination being searched with the list open. */
    @Test
    void waypointsSearch() throws IOException {
        openAndWaitForMap();
        choosePlace("Start", "Zürich");
        Locator destination = field("Destination");
        destination.fill("Bern");
        destination.press("Enter");
        awaitSuggestion("Bern");
        waitUntilNetworkQuiet();
        capture("waypoints-search");
    }

    /** Chapter "Waypoints": start and destination set, the map showing the whole tour. */
    @Test
    void waypointsStartAndDestination() throws IOException {
        openAndWaitForMap();
        choosePlace("Start", "Zürich");
        choosePlace("Destination", "Bern");
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Zoom to whole tour")).click();
        awaitPinsStill();
        waitUntilNetworkQuiet();
        capture("waypoints-start-and-destination");
    }

    /** Chapter "Waypoints": a click on the map between start and destination, the menu open. */
    @Test
    void waypointsMapMenu() throws IOException {
        openAndWaitForMap();
        showWholeTour();
        clickBetweenPins();
        page.locator("#map").getByRole(AriaRole.MENU).waitFor();
        waitUntilNetworkQuiet();
        capture("waypoints-map-menu");
    }

    /** Chapter "Waypoints": one stop set by a map click, one added with "+ Add stop". */
    @Test
    void waypointsWithStops() throws IOException {
        openAndWaitForMap();
        showWholeTour();
        page.route("**/api/places/reverse**", route -> route.fulfill(new Route.FulfillOptions()
                .setContentType("application/json")
                .setBody("{\"name\":\"Willisau\",\"type\":\"Town\",\"area\":\"Switzerland\","
                        + "\"latitude\":47.12,\"longitude\":7.99}")));
        clickBetweenPins();
        page.locator("#map").getByRole(AriaRole.MENU)
                .getByRole(AriaRole.MENUITEM, new Locator.GetByRoleOptions().setName("Add as stop")).click();
        field("Stop 1").waitFor();
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("+ Add stop")).last().click();
        Locator second = field("Stop 2");
        second.fill("Thun");
        second.press("Enter");
        awaitSuggestion("Thun");
        option("Thun").click();
        waitUntilNetworkQuiet();
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Zoom to whole tour")).click();
        awaitPinsStill();
        waitUntilNetworkQuiet();
        capture("waypoints-with-stops");
    }

    /** Chapter "Waypoints": a round trip from Bern back to Bern with two stops in between. */
    @Test
    void waypointsRoundTrip() throws IOException {
        openAndWaitForMap();
        choosePlace("Start", "Bern");
        choosePlace("Destination", "Bern");
        addStop("Stop 1", "Thun");
        addStop("Stop 2", "Biel");
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Zoom to whole tour")).click();
        awaitPinsStill();
        waitUntilNetworkQuiet();
        capture("waypoints-round-trip");
    }

    /** Chapter "Saving and loading": a tour from Zürich to Bern with the menu open. */
    @Test
    void savingExportMenu() throws IOException {
        openAndWaitForMap();
        showWholeTour();
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Menu")).click();
        page.getByRole(AriaRole.MENUITEM, new Page.GetByRoleOptions().setName("Export tour")).waitFor();
        capture("saving-export-menu");
    }

    /** Chapter "Saving and loading": a tour file chosen while a tour is open, the question shown. */
    @Test
    void savingImportQuestion(@TempDir Path files) throws IOException {
        openAndWaitForMap();
        showWholeTour();
        Path file = Files.writeString(files.resolve("Thun-Spiez.TourPlaner"), """
                {"version":1,"plan":{
                  "start":{"id":"t-1","position":{"latitude":46.758,"longitude":7.628},"name":"Thun","nameSource":"search"},
                  "stops":[],
                  "destination":{"id":"t-2","position":{"latitude":46.686,"longitude":7.68},"name":"Spiez","nameSource":"search"}}}
                """);
        page.waitForFileChooser(() -> {
            page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Menu")).click();
            page.getByRole(AriaRole.MENUITEM, new Page.GetByRoleOptions().setName("Import tour")).click();
        }).setFiles(file);
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Export first")).waitFor();
        capture("saving-import-question");
    }

    /** Chapter "Saving and loading": "New tour" chosen while a tour is open, the question shown. */
    @Test
    void savingNewTourQuestion() throws IOException {
        openAndWaitForMap();
        showWholeTour();
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Menu")).click();
        page.getByRole(AriaRole.MENUITEM, new Page.GetByRoleOptions().setName("New tour")).click();
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Export first")).waitFor();
        capture("saving-new-tour-question");
    }

    private void addStop(String label, String place) {
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("+ Add stop")).last().click();
        choosePlace(label, place);
    }

    private void showWholeTour() {
        choosePlace("Start", "Zürich");
        choosePlace("Destination", "Bern");
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Zoom to whole tour")).click();
        awaitPinsStill();
        waitUntilNetworkQuiet();
    }

    private void clickBetweenPins() {
        var a = page.locator(".waypoint-pin--start").boundingBox();
        var b = page.locator(".waypoint-pin--destination").boundingBox();
        page.mouse().click((a.x + b.x + a.width / 2 + b.width / 2) / 2, (a.y + b.y + a.height + b.height) / 2);
    }

    private void openAndWaitForMap() {
        try {
            page.waitForResponse(
                    response -> response.url().contains("tile.waymarkedtrails.org/cycling/") && response.status() == 200,
                    new Page.WaitForResponseOptions().setTimeout(FIRST_TILE_TIMEOUT_MILLIS),
                    () -> page.navigate(index.toString()));
        } catch (TimeoutError e) {
            throw new AssertionError("No cycle route tile from tile.waymarkedtrails.org within "
                    + seconds(FIRST_TILE_TIMEOUT_MILLIS) + " s. Is the machine offline?", e);
        }
    }

    private Locator field(String label) {
        return page.getByLabel(label, new Page.GetByLabelOptions().setExact(true));
    }

    private Locator option(String place) {
        return page.getByRole(AriaRole.OPTION, new Page.GetByRoleOptions().setName(Pattern.compile("^" + place)));
    }

    private void choosePlace(String label, String place) {
        Locator input = field(label);
        input.fill(place);
        input.press("Enter");
        awaitSuggestion(place);
        option(place).click();
        waitUntilNetworkQuiet();
    }

    private void awaitSuggestion(String place) {
        try {
            option(place).waitFor(new Locator.WaitForOptions().setTimeout(SUGGESTION_TIMEOUT_MILLIS));
        } catch (TimeoutError e) {
            throw new AssertionError("No '" + place + "' suggestion appeared within "
                    + seconds(SUGGESTION_TIMEOUT_MILLIS) + " s", e);
        }
    }

    // Waits until the destination pin has stopped moving; all pins move with the map,
    // so then the map animation has ended.
    private void awaitPinsStill() {
        Locator pin = page.locator(".waypoint-pin--destination");
        double[][] last = {null};
        long[] lastAt = {0};
        try {
            page.waitForCondition(() -> {
                long now = System.nanoTime();
                if (now - lastAt[0] < 100_000_000L) {
                    return false;
                }
                double[] current = position(pin);
                boolean still = current != null && last[0] != null
                        && Math.abs(current[0] - last[0][0]) < 0.5 && Math.abs(current[1] - last[0][1]) < 0.5;
                last[0] = current;
                lastAt[0] = now;
                return still;
            }, new Page.WaitForConditionOptions().setTimeout(QUIET_TIMEOUT_MILLIS));
        } catch (TimeoutError e) {
            throw new AssertionError("Destination pin did not stop moving within "
                    + seconds(QUIET_TIMEOUT_MILLIS) + " s", e);
        }
    }

    private static double[] position(Locator pin) {
        try {
            var box = pin.boundingBox(new Locator.BoundingBoxOptions().setTimeout(1000));
            return box == null ? null : new double[] {box.x, box.y};
        } catch (TimeoutError e) {
            return null;
        }
    }

    private void requestDone(Request request) {
        openRequests.remove(request);
        touchNetwork();
    }

    private void touchNetwork() {
        lastNetworkActivity = System.currentTimeMillis();
    }

    // Playwright's NETWORKIDLE fires once per navigation and can be reached in the pause between
    // the base map and the overlay tiles; counting open requests waits for all of them.
    private void waitUntilNetworkQuiet() {
        try {
            page.waitForCondition(
                    () -> openRequests.isEmpty() && System.currentTimeMillis() - lastNetworkActivity >= QUIET_MILLIS,
                    new Page.WaitForConditionOptions().setTimeout(QUIET_TIMEOUT_MILLIS));
        } catch (TimeoutError e) {
            throw new AssertionError("Map did not finish loading within " + seconds(QUIET_TIMEOUT_MILLIS)
                    + " s; still open: " + openRequests.stream().map(Request::url).toList(), e);
        }
    }

    private static long seconds(double millis) {
        return (long) (millis / 1_000);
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
