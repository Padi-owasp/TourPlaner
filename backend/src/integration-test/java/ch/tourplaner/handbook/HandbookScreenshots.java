package ch.tourplaner.handbook;

import ch.tourplaner.FakeNominatim;
import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Mouse;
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
import java.util.List;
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
    private static final double ROUTE_TIMEOUT_MILLIS = 20_000;
    private static final double WAYS_TIMEOUT_MILLIS = 120_000;
    private static final String WAY_CALCULATION = "/api/route-calc";
    private static final String AARE_ROUTE = "relation/12931";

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
            // Ways can take longer than the map; awaitWays waits for them.
            if (!request.url().contains(WAY_CALCULATION)) {
                openRequests.add(request);
                touchNetwork();
            }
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

    /** Chapter "Defining legs": the tour from Zürich to Bern with "Define leg" in the waypoint list. */
    @Test
    void legsDefineButton() throws IOException {
        openAndWaitForMap();
        showWholeTour();
        defineLegButton().waitFor();
        capture("legs-define-button");
    }

    /** Chapter "Defining legs": the Aare-Route picked for the leg from Zürich to Bern, its handles shown. */
    @Test
    void legsSectionHandles() throws IOException {
        openAndWaitForMap();
        showWholeTour();
        pickAareRoute();
        capture("legs-section-handles");
    }

    /** Chapter "Defining legs": the Aare-Route applied, its leg's list expanded and the section highlighted. */
    @Test
    void legsSectionList() throws IOException {
        openAndWaitForMap();
        showWholeTour();
        pickAareRoute();
        legModeButton("Apply").click();
        legModeButton("Done").click();
        page.locator(".leg-sections__entry").first().hover();
        page.locator("#map[data-highlighted='1']").waitFor();
        waitUntilNetworkQuiet();
        capture("legs-section-list");
    }

    /** Chapter "Defining legs": the applied Aare-Route opened again with ✎, its end handle moved a little. */
    @Test
    void legsSectionEdit() throws IOException {
        openAndWaitForMap();
        showWholeTour();
        pickAareRoute();
        legModeButton("Apply").click();
        legModeButton("Done").click();
        awaitWays();
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Edit 8 Aare-Route").setExact(true)).click();
        page.locator(".leg-mode-bar").getByText("Edit section 8 Aare-Route").waitFor();
        Locator start = page.getByLabel("Section start");
        Locator end = page.getByLabel("Section end");
        end.waitFor(new Locator.WaitForOptions().setTimeout(ROUTE_TIMEOUT_MILLIS));
        var from = end.boundingBox();
        var towards = start.boundingBox();
        double x = from.x + from.width / 2;
        double y = from.y + from.height / 2;
        page.mouse().move(x, y);
        page.mouse().down();
        page.mouse().move(x + (towards.x - from.x) * 0.3, y + (towards.y - from.y) * 0.3, new Mouse.MoveOptions().setSteps(10));
        page.mouse().up();
        waitUntilNetworkQuiet();
        capture("legs-section-edit");
    }

    /** Chapter "Defining legs": the Aare-Route applied, the ways to it and on from it calculated. */
    @Test
    void legsFilledGaps() throws IOException {
        openAndWaitForMap();
        showWholeTour();
        pickAareRoute();
        legModeButton("Apply").click();
        legModeButton("Done").click();
        capture("legs-filled-gaps");
    }

    /** Chapter "Defining legs": a click where several routes meet, the menu to choose one open. */
    @Test
    void legsRouteChoice() throws IOException {
        openAndWaitForMap();
        showWholeTour();
        defineLegButton().click();
        clickOnRoute(AARE_ROUTE, 47.207, 7.537);
        page.locator("#map").getByRole(AriaRole.MENU)
                .waitFor(new Locator.WaitForOptions().setTimeout(ROUTE_TIMEOUT_MILLIS));
        waitUntilNetworkQuiet();
        capture("legs-route-choice");
    }

    /** Defines the leg Zürich → Bern and picks the Aare-Route, its handles shown. */
    private void pickAareRoute() {
        defineLegButton().click();
        clickOnRoute(AARE_ROUTE, 47.235, 7.65);
        Locator menu = page.locator("#map").getByRole(AriaRole.MENU);
        Locator handle = page.locator(".section-handle").first();
        menu.or(handle).first().waitFor(new Locator.WaitForOptions().setTimeout(ROUTE_TIMEOUT_MILLIS));
        if (menu.isVisible()) {
            menu.getByRole(AriaRole.MENUITEM, new Locator.GetByRoleOptions().setName("8 Aare-Route")).click();
        }
        handle.waitFor(new Locator.WaitForOptions().setTimeout(ROUTE_TIMEOUT_MILLIS));
        waitUntilNetworkQuiet();
    }

    private Locator legModeButton(String name) {
        return page.locator(".leg-mode-bar").getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName(name).setExact(true));
    }

    private Locator defineLegButton() {
        return page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Define leg").setExact(true));
    }

    /**
     * Clicks the map on the point of the route's line nearest to the given place. The pixel is found
     * from the start and destination pins, as the map shows Web Mercator without rotation.
     */
    private void clickOnRoute(String routeId, double latitude, double longitude) {
        @SuppressWarnings("unchecked")
        List<Number> point = (List<Number>) page.evaluate("""
                async ([id, lat, lng]) => {
                  const route = await (await fetch('/api/routes/' + id)).json();
                  const near = (p) => (p[0] - lng) ** 2 + (p[1] - lat) ** 2;
                  const points = route.lines.flat();
                  return points.reduce((best, p) => (near(p) < near(best) ? p : best), points[0]);
                }""", List.of(routeId, latitude, longitude));
        @SuppressWarnings("unchecked")
        List<Number> ends = (List<Number>) page.evaluate("""
                () => {
                  const { plan } = JSON.parse(localStorage.getItem('tourplaner.plan'));
                  return [plan.start.position.longitude, plan.start.position.latitude,
                          plan.destination.position.longitude, plan.destination.position.latitude];
                }""");
        double[] a = tip(page.locator(".waypoint-pin--start"));
        double[] b = tip(page.locator(".waypoint-pin--destination"));
        double[] ma = mercator(ends.get(0).doubleValue(), ends.get(1).doubleValue());
        double[] mb = mercator(ends.get(2).doubleValue(), ends.get(3).doubleValue());
        double[] mp = mercator(point.get(0).doubleValue(), point.get(1).doubleValue());
        page.mouse().click(a[0] + (mp[0] - ma[0]) / (mb[0] - ma[0]) * (b[0] - a[0]),
                a[1] + (mp[1] - ma[1]) / (mb[1] - ma[1]) * (b[1] - a[1]));
    }

    private static double[] mercator(double longitude, double latitude) {
        return new double[] {longitude, Math.log(Math.tan(Math.PI / 4 + Math.toRadians(latitude) / 2))};
    }

    private static double[] tip(Locator pin) {
        var box = pin.boundingBox();
        return new double[] {box.x + box.width / 2, box.y + box.height};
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

    /** Waits until every gap of the tour has a way, trying again as a rider would while the service is busy. */
    private void awaitWays() {
        Locator tryAgain = page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Try again"));
        try {
            page.waitForCondition(() -> {
                if (tryAgain.isVisible()) {
                    tryAgain.click();
                }
                return "0".equals(page.locator("#map").getAttribute("data-gaps"));
            }, new Page.WaitForConditionOptions().setTimeout(WAYS_TIMEOUT_MILLIS));
        } catch (TimeoutError e) {
            throw new AssertionError("The gaps were not filled within " + seconds(WAYS_TIMEOUT_MILLIS)
                    + " s. Is the routing service busy?", e);
        }
    }

    private static long seconds(double millis) {
        return (long) (millis / 1_000);
    }

    private void capture(String name) throws IOException {
        awaitWays();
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
