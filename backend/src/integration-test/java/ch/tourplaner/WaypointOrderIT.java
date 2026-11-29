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
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verifies changing the order of the waypoints in a real browser against the packaged application:
 * dragging a waypoint's handle in the sidebar and removing an end. Tile servers and Nominatim are
 * replaced by local fakes.
 */
@QuarkusIntegrationTest
@WithTestResource(FakeNominatim.class)
class WaypointOrderIT {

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

    /** A stop dragged to the top becomes the start; the old start becomes the first stop. */
    @Test
    void dragStopToTop() {
        planZurichThunBern();

        dragToTop("Stop 1", "Start");

        assertThat(field("Start")).hasValue("Thun");
        assertThat(field("Stop 1")).hasValue("Zürich");
        assertThat(field("Destination")).hasValue("Bern");
        assertThat(page.locator(".waypoint-pin--start")).hasCount(1);
        assertThat(page.locator(".waypoint-pin--stop")).hasCount(1);
        assertThat(page.locator(".waypoint-pin--stop")).hasText("1");
        assertThat(page.locator(".waypoint-pin--destination")).hasCount(1);
    }

    /** The start dragged to the bottom becomes the destination; the others move up. */
    @Test
    void dragStartToBottom() {
        planZurichThunBern();

        dragToBottom("Start", "Destination");

        assertThat(field("Start")).hasValue("Thun");
        assertThat(field("Stop 1")).hasValue("Bern");
        assertThat(field("Destination")).hasValue("Zürich");
    }

    /** The handle sits left of its field's input, level with it. */
    @Test
    void handleIsLevelWithItsInput() {
        map.choosePlace("Start", "Zürich");

        var handle = handle("Start").boundingBox();
        var row = group("Start").locator(".place-search__row").boundingBox();
        assertEquals(row.y + row.height / 2, handle.y + handle.height / 2, 1.0);
        assertTrue(handle.x + handle.width <= row.x, "handle left of the input");
    }

    /** An empty destination keeps its place and has no handle; a waypoint dropped below it becomes the last stop. */
    @Test
    void emptyDestinationStaysEmpty() {
        map.choosePlace("Start", "Zürich");
        addStop("Thun");
        assertThat(handle("Destination")).isHidden();

        dragToBottom("Start", "Destination");

        assertThat(field("Start")).hasValue("Thun");
        assertThat(field("Stop 1")).hasValue("Zürich");
        assertThat(field("Destination")).hasValue("");
        assertThat(page.locator(".waypoint-pin--destination")).hasCount(0);
    }

    /** Removing the start makes the first stop the start. */
    @Test
    void removingStartPromotesFirstStop() {
        planZurichThunBern();

        group("Start").getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Remove").setExact(true)).click();

        assertThat(field("Start")).hasValue("Thun");
        assertThat(field("Stop 1")).hasCount(0);
        assertThat(page.locator(".waypoint-pin--stop")).hasCount(0);
        assertThat(page.locator(".waypoint-pin--start")).hasCount(1);
    }

    /** Starting a drag closes an open empty stop field below the dragged one; the drop still lands. */
    @Test
    void dragWhileEmptyStopFieldIsOpen() {
        planZurichThunBern();
        addStopButtons().last().click();
        assertThat(field("Stop 2")).isFocused();

        dragToTop("Stop 1", "Start");

        assertThat(field("Start")).hasValue("Thun");
        assertThat(field("Stop 1")).hasValue("Zürich");
        assertThat(field("Stop 2")).hasCount(0);
    }

    /** Starting a drag closes an open empty stop field above the dragged one, which then moves up; the drop still lands. */
    @Test
    void dragWhileEmptyStopFieldIsOpenAbove() {
        planZurichThunBern();
        addStopButtons().first().click();
        assertThat(field("Stop 1")).isFocused();
        assertThat(field("Stop 2")).hasValue("Thun");

        dragToTop("Stop 2", "Start");

        assertThat(field("Start")).hasValue("Thun");
        assertThat(field("Stop 1")).hasValue("Zürich");
        assertThat(field("Stop 2")).hasCount(0);
    }

    private void planZurichThunBern() {
        map.choosePlace("Start", "Zürich");
        map.choosePlace("Destination", "Bern");
        addStop("Thun");
    }

    private void addStop(String place) {
        addStopButtons().last().click();
        Locator stop = field("Stop " + (page.locator(".waypoint-pin--stop").count() + 1));
        stop.fill(place);
        stop.press("Enter");
        map.pickOption(place);
        assertThat(stop).hasValue(place);
    }

    private void dragToTop(String from, String to) {
        Locator target = group(to);
        var box = target.boundingBox();
        handle(from).dragTo(target, new Locator.DragToOptions().setTargetPosition(box.width / 2, 2));
    }

    private void dragToBottom(String from, String to) {
        Locator target = group(to);
        var box = target.boundingBox();
        handle(from).dragTo(target, new Locator.DragToOptions().setTargetPosition(box.width / 2, box.height - 2));
    }

    private Locator addStopButtons() {
        return page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("+ Add stop"));
    }

    private Locator handle(String label) {
        return group(label).locator(".place-search__handle");
    }

    private Locator group(String label) {
        return page.getByRole(AriaRole.GROUP, new Page.GetByRoleOptions().setName(label).setExact(true));
    }

    private Locator field(String label) {
        return page.getByLabel(label, new Page.GetByLabelOptions().setExact(true));
    }
}
