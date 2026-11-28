package ch.tourplaner;

import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Playwright;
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
import org.junit.jupiter.api.Test;

import java.net.URISyntaxException;
import java.net.URL;
import java.nio.file.Path;
import java.util.function.Supplier;
import java.util.regex.Pattern;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertFalse;

/**
 * Verifies start and destination search, the waypoint pins and the tour view buttons in a real browser
 * against the packaged application. Tile servers and Nominatim are replaced by local fakes.
 */
@QuarkusIntegrationTest
@WithTestResource(FakeNominatim.class)
class WaypointsIT {

    private static final double CENTRE_TOLERANCE = 40;
    private static final double RESTORE_TOLERANCE = 5;
    private static final Page.WaitForConditionOptions SETTLE = new Page.WaitForConditionOptions().setTimeout(10_000);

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

    /** Opens the application in a fresh page whose tile requests are answered by local fakes. */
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
        page.navigate(index.toString());
    }

    /** Closes the page and its browser context. */
    @AfterEach
    void closeContext() {
        context.close();
    }

    /** Choosing a place from the dropdown puts the start pin on it and centres the map there. */
    @Test
    void choosingAPlaceSetsPinAndCentresMap() {
        choosePlace("Start", "Zürich");

        Locator pin = page.locator(".waypoint-pin--start");
        assertThat(pin).isVisible();
        awaitCentred(pin, "start pin to be centred on the map");
    }

    /** A place the search does not know is reported next to the field. */
    @Test
    void unknownPlaceShowsMessage() {
        Locator destination = page.getByLabel("Destination", new Page.GetByLabelOptions().setExact(true));
        destination.fill("Brn");
        destination.press("Enter");

        assertThat(page.getByRole(AriaRole.STATUS).filter(new Locator.FilterOptions().setHasText("No place found for 'Brn'.")))
                .isVisible();
    }

    /** Zooming to the whole tour shows both pins clear of the map controls; going back restores the previous view. */
    @Test
    void zoomToTourAndBack() {
        choosePlace("Start", "Zürich");
        choosePlace("Destination", "Bern");
        Locator start = page.locator(".waypoint-pin--start");
        Locator destination = page.locator(".waypoint-pin--destination");
        awaitCentred(destination, "destination pin to be centred on the map");

        Locator zoomToTour = page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Zoom to whole tour"));
        Locator back = page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Back to previous view"));
        assertThat(zoomToTour).isVisible();
        assertThat(back).isVisible();
        awaitSettled(destination);
        double[] before = tip(destination);

        zoomToTour.click();
        awaitCondition(() -> insideMap(start) && insideMap(destination), "both pins to be inside the map");
        awaitSettled(destination);
        assertClearOfMapControls(start, "Start pin");
        assertClearOfMapControls(destination, "Destination pin");

        back.click();
        awaitSettled(destination);
        awaitCondition(() -> isNear(tip(destination), before, RESTORE_TOLERANCE),
                "destination pin to return to " + before[0] + "," + before[1]);
    }

    /** The About dialog names the running version. */
    @Test
    void aboutShowsVersion() {
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Menu")).click();
        page.getByRole(AriaRole.MENUITEM, new Page.GetByRoleOptions().setName("About TourPlaner")).click();

        assertThat(page.getByRole(AriaRole.DIALOG)).containsText(System.getProperty("tourplaner.version"));
    }

    private void choosePlace(String field, String place) {
        Locator input = page.getByLabel(field, new Page.GetByLabelOptions().setExact(true));
        input.fill(place);
        input.press("Enter");
        Locator option = page.getByRole(AriaRole.OPTION,
                new Page.GetByRoleOptions().setName(Pattern.compile("^" + place)));
        assertThat(option).isVisible();
        option.click();
    }

    private void awaitCentred(Locator pin, String what) {
        awaitCondition(() -> {
            double[] tip = tip(pin);
            double[] centre = mapCentre();
            return tip != null && isNear(tip, centre, CENTRE_TOLERANCE);
        }, what);
    }

    /** Waits until the pin's tip has stopped moving: two reads at least 100 ms apart differ by under 0.5 px. */
    private void awaitSettled(Locator pin) {
        double[][] last = {null};
        long[] lastAt = {0};
        awaitCondition(() -> {
            long now = System.nanoTime();
            if (now - lastAt[0] < 100_000_000L) {
                return false;
            }
            double[] current = tip(pin);
            boolean settled = last[0] != null && isNear(current, last[0], 0.5);
            last[0] = current;
            lastAt[0] = now;
            return settled;
        }, "pin to stop moving");
    }

    private void awaitCondition(Supplier<Boolean> condition, String what) {
        try {
            page.waitForCondition(condition::get, SETTLE);
        } catch (RuntimeException e) {
            throw new AssertionError("Timed out waiting for " + what, e);
        }
    }

    /** Tip of a pin, the bottom centre of its box, or null while the pin is not shown. */
    private static double[] tip(Locator pin) {
        try {
            var box = pin.boundingBox(new Locator.BoundingBoxOptions().setTimeout(1000));
            return box == null ? null : new double[] {box.x + box.width / 2, box.y + box.height};
        } catch (TimeoutError e) {
            return null;
        }
    }

    private double[] mapCentre() {
        var box = page.locator("#map").boundingBox();
        return new double[] {box.x + box.width / 2, box.y + box.height / 2};
    }

    private boolean insideMap(Locator pin) {
        double[] tip = tip(pin);
        var map = page.locator("#map").boundingBox();
        return tip != null
                && tip[0] >= map.x && tip[0] <= map.x + map.width
                && tip[1] >= map.y && tip[1] <= map.y + map.height;
    }

    private void assertClearOfMapControls(Locator pin, String name) {
        var controls = page.locator(".maplibregl-ctrl-top-right").boundingBox();
        var box = pin.boundingBox();
        boolean overlaps = box.x < controls.x + controls.width && controls.x < box.x + box.width
                && box.y < controls.y + controls.height && controls.y < box.y + box.height;
        assertFalse(overlaps, name + " overlaps the map controls");
    }

    private static boolean isNear(double[] actual, double[] expected, double tolerance) {
        return actual != null
                && Math.abs(actual[0] - expected[0]) <= tolerance
                && Math.abs(actual[1] - expected[1]) <= tolerance;
    }

    private static Path resource(String name) throws URISyntaxException {
        return Path.of(WaypointsIT.class.getResource(name).toURI());
    }
}
