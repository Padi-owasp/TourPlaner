package ch.tourplaner;

import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Route;
import com.microsoft.playwright.TimeoutError;
import com.microsoft.playwright.options.AriaRole;

import java.net.URISyntaxException;
import java.nio.file.Path;
import java.util.function.Supplier;
import java.util.regex.Pattern;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertFalse;

/**
 * Helpers shared by the browser tests: a browser context with fake tile servers, the waypoint fields,
 * place selection by search, adding stops and checks of where pins are on the map.
 */
final class MapPage {

    private static final Page.WaitForConditionOptions SETTLE = new Page.WaitForConditionOptions().setTimeout(10_000);

    private final Page page;

    /** Wraps the page the helpers operate on. */
    MapPage(Page page) {
        this.page = page;
    }

    /**
     * Creates a browser context whose tile requests and way calculations are answered by fakes: no gap of a
     * tour has a way, so the plan stays as the test made it.
     */
    static BrowserContext newContextWithFakeTiles(Browser browser) throws URISyntaxException {
        BrowserContext context = newContextWithRouting(browser);
        context.route("**/api/route-calc**", route -> route.fulfill(new Route.FulfillOptions()
                .setContentType("application/json").setBody("{\"result\":\"no-path\"}")));
        return context;
    }

    /** Creates a browser context whose tile requests are answered by fakes; the application calculates ways. */
    static BrowserContext newContextWithRouting(Browser browser) throws URISyntaxException {
        BrowserContext context = browser.newContext(new Browser.NewContextOptions().setViewportSize(1280, 800));
        Path style = resource("/fake-tiles/style.json");
        Path tile = resource("/fake-tiles/overlay-tile.png");
        context.route("https://tiles.openfreemap.org/**",
                route -> route.fulfill(new Route.FulfillOptions().setPath(style).setContentType("application/json")));
        context.route("https://tile.waymarkedtrails.org/**",
                route -> route.fulfill(new Route.FulfillOptions().setPath(tile).setContentType("image/png")));
        return context;
    }

    /** Fills the field, searches and picks the dropdown option starting with {@code place}. */
    void choosePlace(String field, String place) {
        Locator input = page.getByLabel(field, new Page.GetByLabelOptions().setExact(true));
        input.fill(place);
        input.press("Enter");
        pickOption(place);
    }

    /** Clicks the dropdown option whose name starts with {@code place}. */
    void pickOption(String place) {
        Locator option = page.getByRole(AriaRole.OPTION,
                new Page.GetByRoleOptions().setName(Pattern.compile("^" + place)));
        assertThat(option).isVisible();
        option.click();
    }

    /** The input field with exactly the label, e.g. "Start" or "Stop 1". */
    Locator field(String label) {
        return page.getByLabel(label, new Page.GetByLabelOptions().setExact(true));
    }

    /** The group of the waypoint field with exactly the label, holding the input and its buttons. */
    Locator group(String label) {
        return page.getByRole(AriaRole.GROUP, new Page.GetByRoleOptions().setName(label).setExact(true));
    }

    /** All "+ Add stop" buttons of the waypoint list. */
    Locator addStopButtons() {
        return page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("+ Add stop"));
    }

    /** Adds {@code place} as last stop through the last "+ Add stop" button and the place search. */
    void addStop(String place) {
        addStopButtons().last().click();
        Locator stop = field("Stop " + (page.locator(".waypoint-pin--stop").count() + 1));
        stop.fill(place);
        stop.press("Enter");
        pickOption(place);
        assertThat(stop).hasValue(place);
    }

    /** Clicks the n-th "Define leg" button of the waypoint list, counted from 0. */
    void defineLeg(int index) {
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Define leg").setExact(true)).nth(index).click();
    }

    /** The plan kept in the browser storage, as text; null if none is kept. */
    String storedPlan() {
        return (String) page.evaluate("() => localStorage.getItem('tourplaner.plan')");
    }

    /** Centre of the map on the page. */
    double[] mapCentre() {
        var box = page.locator("#map").boundingBox();
        return new double[] {box.x + box.width / 2, box.y + box.height / 2};
    }

    /** Whether the tip of the pin lies inside the map. */
    boolean insideMap(Locator pin) {
        double[] tip = tip(pin);
        var mapBox = page.locator("#map").boundingBox();
        return tip != null
                && tip[0] >= mapBox.x && tip[0] <= mapBox.x + mapBox.width
                && tip[1] >= mapBox.y && tip[1] <= mapBox.y + mapBox.height;
    }

    /** Fails if the pin overlaps the map controls at the top right. */
    void assertClearOfMapControls(Locator pin, String name) {
        var controls = page.locator(".maplibregl-ctrl-top-right").boundingBox();
        var box = pin.boundingBox();
        boolean overlaps = box.x < controls.x + controls.width && controls.x < box.x + box.width
                && box.y < controls.y + controls.height && controls.y < box.y + box.height;
        assertFalse(overlaps, name + " overlaps the map controls");
    }

    /** Waits until the pin's tip has stopped moving: two reads at least 100 ms apart differ by under 0.5 px. */
    void awaitSettled(Locator pin) {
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

    /** Waits in the browser until the condition holds; fails with a message naming what was awaited. */
    void awaitCondition(Supplier<Boolean> condition, String what) {
        try {
            page.waitForCondition(condition::get, SETTLE);
        } catch (RuntimeException e) {
            throw new AssertionError("Timed out waiting for " + what, e);
        }
    }

    /** Tip of a pin, the bottom centre of its box, or null while the pin is not shown. */
    static double[] tip(Locator pin) {
        try {
            var box = pin.boundingBox(new Locator.BoundingBoxOptions().setTimeout(1000));
            return box == null ? null : new double[] {box.x + box.width / 2, box.y + box.height};
        } catch (TimeoutError e) {
            return null;
        }
    }

    /** Whether both points are non-null and differ by at most {@code tolerance} in each axis. */
    static boolean isNear(double[] actual, double[] expected, double tolerance) {
        return actual != null
                && Math.abs(actual[0] - expected[0]) <= tolerance
                && Math.abs(actual[1] - expected[1]) <= tolerance;
    }

    private static Path resource(String name) throws URISyntaxException {
        return Path.of(MapPage.class.getResource(name).toURI());
    }
}
