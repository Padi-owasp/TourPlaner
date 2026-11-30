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

/**
 * Verifies in a real browser that the tour is kept in the browser storage: reloading the page brings
 * it back and shows it on the map. Each test starts with a fresh browser context, hence empty storage.
 */
@QuarkusIntegrationTest
@WithTestResource(FakeNominatim.class)
class PlanStorageIT {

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

    /** Opens the application in a fresh browser context whose tile requests are answered by local fakes. */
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

    /** After a reload the fields and pins of the tour are back, and the map shows the whole tour. */
    @Test
    void reloadRestoresTourAndShowsIt() {
        planZurichThunBern();

        page.reload();

        assertThat(map.field("Start")).hasValue("Zürich");
        assertThat(map.field("Stop 1")).hasValue("Thun");
        assertThat(map.field("Destination")).hasValue("Bern");
        Locator start = page.locator(".waypoint-pin--start");
        Locator stop = page.locator(".waypoint-pin--stop");
        Locator destination = page.locator(".waypoint-pin--destination");
        assertThat(start).hasCount(1);
        assertThat(stop).hasCount(1);
        assertThat(stop).hasText("1");
        assertThat(destination).hasCount(1);
        map.awaitCondition(() -> map.insideMap(start) && map.insideMap(stop) && map.insideMap(destination),
                "all pins to be inside the map");
        map.assertClearOfMapControls(start, "Start pin");
        map.assertClearOfMapControls(stop, "Stop pin");
        map.assertClearOfMapControls(destination, "Destination pin");
        assertThat(page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Back to previous view")))
                .isDisabled();
    }

    /** A restored stop can be removed, and the removal is kept as well. */
    @Test
    void restoredStopCanBeRemoved() {
        planZurichThunBern();
        page.reload();

        map.group("Stop 1").getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Remove").setExact(true))
                .click();
        assertThat(page.locator(".waypoint-pin--stop")).hasCount(0);
        page.reload();

        assertThat(map.field("Start")).hasValue("Zürich");
        assertThat(map.field("Destination")).hasValue("Bern");
        assertThat(map.field("Stop 1")).hasCount(0);
        assertThat(page.locator(".waypoint-pin--stop")).hasCount(0);
    }

    /** Without a tour, a reload shows no pins and no tour view buttons. */
    @Test
    void emptyPlanStartsWithoutTour() {
        page.reload();

        assertThat(page.locator(".maplibregl-canvas")).isVisible();
        assertThat(page.locator(".waypoint-pin")).hasCount(0);
        assertThat(page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Zoom to whole tour")))
                .isHidden();
    }

    private void planZurichThunBern() {
        map.choosePlace("Start", "Zürich");
        map.choosePlace("Destination", "Bern");
        map.addStop("Thun");
    }
}
