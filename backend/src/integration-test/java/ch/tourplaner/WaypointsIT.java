package ch.tourplaner;

import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Locator;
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

    /** Choosing a place from the dropdown puts the start pin on it and centres the map there. */
    @Test
    void choosingAPlaceSetsPinAndCentresMap() {
        map.choosePlace("Start", "Zürich");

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
        map.choosePlace("Start", "Zürich");
        map.choosePlace("Destination", "Bern");
        Locator start = page.locator(".waypoint-pin--start");
        Locator destination = page.locator(".waypoint-pin--destination");
        awaitCentred(destination, "destination pin to be centred on the map");

        Locator zoomToTour = page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Zoom to whole tour"));
        Locator back = page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Back to previous view"));
        assertThat(zoomToTour).isVisible();
        assertThat(back).isVisible();
        map.awaitSettled(destination);
        double[] before = MapPage.tip(destination);

        zoomToTour.click();
        map.awaitCondition(() -> insideMap(start) && insideMap(destination), "both pins to be inside the map");
        map.awaitSettled(destination);
        assertClearOfMapControls(start, "Start pin");
        assertClearOfMapControls(destination, "Destination pin");

        back.click();
        map.awaitSettled(destination);
        map.awaitCondition(() -> MapPage.isNear(MapPage.tip(destination), before, RESTORE_TOLERANCE),
                "destination pin to return to " + before[0] + "," + before[1]);
    }

    /** The About dialog names the running version. */
    @Test
    void aboutShowsVersion() {
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Menu")).click();
        page.getByRole(AriaRole.MENUITEM, new Page.GetByRoleOptions().setName("About TourPlaner")).click();

        assertThat(page.getByRole(AriaRole.DIALOG)).containsText(System.getProperty("tourplaner.version"));
    }

    private void awaitCentred(Locator pin, String what) {
        map.awaitCondition(() -> {
            double[] tip = MapPage.tip(pin);
            double[] centre = mapCentre();
            return tip != null && MapPage.isNear(tip, centre, CENTRE_TOLERANCE);
        }, what);
    }

    private double[] mapCentre() {
        var box = page.locator("#map").boundingBox();
        return new double[] {box.x + box.width / 2, box.y + box.height / 2};
    }

    private boolean insideMap(Locator pin) {
        double[] tip = MapPage.tip(pin);
        var mapBox = page.locator("#map").boundingBox();
        return tip != null
                && tip[0] >= mapBox.x && tip[0] <= mapBox.x + mapBox.width
                && tip[1] >= mapBox.y && tip[1] <= mapBox.y + mapBox.height;
    }

    private void assertClearOfMapControls(Locator pin, String name) {
        var controls = page.locator(".maplibregl-ctrl-top-right").boundingBox();
        var box = pin.boundingBox();
        boolean overlaps = box.x < controls.x + controls.width && controls.x < box.x + box.width
                && box.y < controls.y + controls.height && controls.y < box.y + box.height;
        assertFalse(overlaps, name + " overlaps the map controls");
    }
}
