package ch.tourplaner;

import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Mouse;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Playwright;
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

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verifies editing points on the map in a real browser against the packaged application: the map menu,
 * dragging pins, renaming and adding stops. Tile servers and Nominatim are replaced by local fakes.
 */
@QuarkusIntegrationTest
@WithTestResource(FakeNominatim.class)
class MapEditingIT {

    private static final double UNCHANGED_TOLERANCE = 1;

    private static Playwright playwright;
    private static Browser browser;

    /** Root URL of the running application. */
    @TestHTTPResource("/")
    URL index;

    private BrowserContext context;
    private Page page;
    private MapPage map;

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
        context = MapPage.newContextWithFakeTiles(browser);
        page = context.newPage();
        page.navigate(index.toString());
        map = new MapPage(page);
    }

    /** Closes the page and its browser context. */
    @AfterEach
    void closeContext() {
        context.close();
    }

    /** A map click offers the menu; "Add as stop" adds a stop whose name is looked up, leaving the start pin in place. */
    @Test
    void clickAddsStopWithLookedUpName() {
        Locator start = page.locator(".waypoint-pin--start");
        Locator destination = page.locator(".waypoint-pin--destination");
        showWholeTour(start, destination);
        double[] startBefore = MapPage.tip(start);

        clickBetween(start, destination);

        Locator menu = mapMenu();
        assertThat(menu).isVisible();
        assertThat(menu.getByRole(AriaRole.MENUITEM, new Locator.GetByRoleOptions().setName("Set as start"))).isVisible();
        assertThat(menu.getByRole(AriaRole.MENUITEM, new Locator.GetByRoleOptions().setName("Add as stop"))).isVisible();
        assertThat(menu.getByRole(AriaRole.MENUITEM, new Locator.GetByRoleOptions().setName("Set as destination"))).isVisible();
        menu.getByRole(AriaRole.MENUITEM, new Locator.GetByRoleOptions().setName("Add as stop")).click();

        assertThat(page.locator(".waypoint-pin--stop")).hasText("1");
        assertThat(field("Stop 1")).hasValue("near Spiez");
        assertTrue(MapPage.isNear(MapPage.tip(start), startBefore, UNCHANGED_TOLERANCE), "Start pin moved");
    }

    /** Escape closes the map menu without changing the plan. */
    @Test
    void escapeClosesMenu() {
        Locator start = page.locator(".waypoint-pin--start");
        Locator destination = page.locator(".waypoint-pin--destination");
        showWholeTour(start, destination);

        clickBetween(start, destination);
        assertThat(mapMenu()).isVisible();
        page.keyboard().press("Escape");

        assertThat(mapMenu()).hasCount(0);
        assertThat(page.locator(".waypoint-pin--stop")).hasCount(0);
    }

    /** A map click while the menu is open only closes the menu; it does not open it again at the new point. */
    @Test
    void clickWhileMenuOpenOnlyClosesIt() {
        Locator start = page.locator(".waypoint-pin--start");
        Locator destination = page.locator(".waypoint-pin--destination");
        showWholeTour(start, destination);
        double[] a = MapPage.tip(start);
        double[] b = MapPage.tip(destination);

        clickBetween(start, destination);
        assertThat(mapMenu()).isVisible();
        page.mouse().click(a[0] + (b[0] - a[0]) / 4, a[1] + (b[1] - a[1]) / 4);

        assertThat(mapMenu()).hasCount(0);
        assertThat(page.locator(".waypoint-pin--stop")).hasCount(0);
    }

    /** Dragging a pin moves it and replaces its name by the looked-up one. */
    @Test
    void draggingAPinRenamesIt() {
        Locator start = page.locator(".waypoint-pin--start");
        Locator destination = page.locator(".waypoint-pin--destination");
        showWholeTour(start, destination);
        assertThat(field("Destination")).hasValue("Bern");

        dragLeft(destination);

        assertThat(field("Destination")).hasValue("near Spiez");
        assertThat(mapMenu()).hasCount(0);
    }

    /** A name typed by the rider survives dragging the pin. */
    @Test
    void renamedPinKeepsItsName() {
        Locator start = page.locator(".waypoint-pin--start");
        Locator destination = page.locator(".waypoint-pin--destination");
        showWholeTour(start, destination);

        page.getByRole(AriaRole.GROUP, new Page.GetByRoleOptions().setName("Destination").setExact(true))
                .getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Rename").setExact(true)).click();
        Locator destinationField = field("Destination");
        destinationField.fill("Hotel Bären");
        destinationField.press("Enter");
        assertThat(destinationField).hasValue("Hotel Bären");

        dragLeft(destination);
        // Lookups are serialized by the backend throttle: once Start's lookup landed, a lookup started
        // for Destination would have landed too.
        dragLeft(start);
        assertThat(field("Start")).hasValue("near Spiez");

        assertThat(destinationField).hasValue("Hotel Bären");
    }

    /** "+ Add stop" opens a focused empty stop field that takes a searched place. */
    @Test
    void addStopBySearch() {
        map.choosePlace("Destination", "Bern");

        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("+ Add stop")).click();
        Locator stop = field("Stop 1");
        assertThat(stop).isFocused();
        stop.fill("Zürich");
        stop.press("Enter");
        map.pickOption("Zürich");

        assertThat(page.locator(".waypoint-pin--stop")).isVisible();
        assertThat(stop).hasValue("Zürich");
    }

    private void showWholeTour(Locator start, Locator destination) {
        map.choosePlace("Start", "Zürich");
        map.choosePlace("Destination", "Bern");
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Zoom to whole tour")).click();
        map.awaitSettled(start);
        map.awaitSettled(destination);
    }

    private void clickBetween(Locator start, Locator destination) {
        double[] a = MapPage.tip(start);
        double[] b = MapPage.tip(destination);
        page.mouse().click((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }

    private void dragLeft(Locator pin) {
        var box = pin.boundingBox();
        double x = box.x + box.width / 2;
        double y = box.y + box.height / 2;
        page.mouse().move(x, y);
        page.mouse().down();
        page.mouse().move(x - 60, y, new Mouse.MoveOptions().setSteps(10));
        page.mouse().up();
    }

    private Locator field(String label) {
        return page.getByLabel(label, new Page.GetByLabelOptions().setExact(true));
    }

    /** The map menu; scoped to the map so the closed header menu is not matched. */
    private Locator mapMenu() {
        return page.locator("#map").getByRole(AriaRole.MENU);
    }
}
