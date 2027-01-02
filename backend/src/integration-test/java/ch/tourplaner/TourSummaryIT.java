package ch.tourplaner;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Playwright;
import com.microsoft.playwright.assertions.LocatorAssertions;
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
import java.util.List;
import java.util.Map;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verifies in a real browser against the packaged application that the distances of the legs and of the
 * tour are shown. The tours run along the meridian 8° E, where 0.1° of latitude are 11.12 km. Each test
 * uses latitudes of its own, because the application keeps calculated ways.
 */
@QuarkusIntegrationTest
@WithTestResource(FakeNominatim.class)
@WithTestResource(FakeBRouter.class)
class TourSummaryIT {

    /** The page repeats a failed request after 2, 4 and 8 s. */
    private static final double RETRY_TIMEOUT_MILLIS = 40_000;

    private static Playwright playwright;
    private static Browser browser;

    /** Root URL of the running application. */
    @TestHTTPResource("/")
    URL index;

    /** The fake BRouter server. */
    @InjectFakeBRouter
    WireMockServer brouter;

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

    /** Opens the application with a tour whose way is calculated. */
    @BeforeEach
    void openTour() throws URISyntaxException {
        FakeBRouter.reset(brouter);
        context = MapPage.newContextWithRouting(browser);
        page = context.newPage();
        page.navigate(index.toString());
        MapPage map = new MapPage(page);
        map.choosePlace("Start", "Zürich");
        map.choosePlace("Destination", "Bern");
        assertThat(page.locator("#map")).hasAttribute("data-fills", "1");
    }

    /** Closes the page and its browser context. */
    @AfterEach
    void closeContext() {
        context.close();
    }

    /** A leg with a section between two calculated ways, also after opening the page again. */
    @Test
    void showsDistancesAndShares() {
        moveTour(47.0, 47.3, List.of(47.1, 47.2));

        for (int opened = 0; opened < 2; opened++) {
            page.reload();

            assertThat(legDistance()).hasText("33 km");
            assertThat(summaryValue("Total")).hasText("33 km");
            assertThat(summaryValue("Official routes")).hasText("11 km · 33 %");
            assertThat(summaryValue("Calculated ways")).hasText("22 km · 67 %");
            assertThat(summaryValue("Not routed yet")).hasCount(0);
        }
    }

    /** A gap counts with its straight line until its way is known. */
    @Test
    void saysAtLeastUntilTheWayIsFound() {
        brouter.stubFor(FakeBRouter.busy());
        moveTour(46.0, 46.3, List.of());
        page.reload();
        assertThat(visibleLegDistance()).hasText("≥ 33 km");
        assertThat(summaryValue("Total")).hasText("at least 33 km");
        assertThat(summaryValue("Not routed yet")).hasText("33 km · 100 %");

        FakeBRouter.reset(brouter);

        assertThat(legDistance()).hasText("33 km",
                new LocatorAssertions.HasTextOptions().setTimeout(RETRY_TIMEOUT_MILLIS));
        assertThat(summaryValue("Total")).hasText("33 km");
        assertThat(summaryValue("Not routed yet")).hasCount(0);
    }

    /** The longest text of a leg stays within the panel, on one line with "Define leg". */
    @Test
    void aLongLegFitsIntoItsRow() {
        brouter.stubFor(FakeBRouter.noPath());
        moveTour(40.0, 52.0, List.of());
        page.reload();
        assertThat(visibleLegDistance()).hasText("≥ 1334 km");

        var distance = visibleLegDistance().boundingBox();
        var define = page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Define leg")).boundingBox();
        var panel = page.locator(".waypoint-panel").boundingBox();

        assertTrue(distance.x + distance.width <= panel.x + panel.width, "the distance ends within the panel");
        assertTrue(distance.x >= define.x + define.width, "the distance stands beside the button");
        assertTrue(distance.y < define.y + define.height && define.y < distance.y + distance.height,
                "the distance is level with the button");
        for (Locator button : page.locator(".waypoint-panel__gap button").all()) {
            assertTrue(button.boundingBox().height < 2 * distance.height, "each button label stays on one line");
        }
    }

    /**
     * Moves the stored tour onto the meridian 8° E, without calculated ways; shown after a reload.
     *
     * @param section latitudes of the ends of its only section; empty for none
     */
    private void moveTour(double start, double destination, List<Double> section) {
        page.evaluate("""
                ({ from, to, section }) => {
                  const stored = JSON.parse(localStorage.getItem('tourplaner.plan'));
                  const { start, destination } = stored.plan;
                  start.position = { latitude: from, longitude: 8 };
                  destination.position = { latitude: to, longitude: 8 };
                  delete stored.plan.fills;
                  if (section.length > 0) {
                    const line = section.map((latitude) => [8, latitude]);
                    stored.plan.legs = [{ from: start.id, to: destination.id,
                      sections: [{ routeId: 'relation/1', name: 'Mittelland', level: 'national', line }] }];
                  }
                  localStorage.setItem('tourplaner.plan', JSON.stringify(stored));
                }""", Map.of("from", start, "to", destination, "section", section));
    }

    private Locator legDistance() {
        return page.locator(".leg-distance");
    }

    /** The part of the distance shown to the rider while it is "at least". */
    private Locator visibleLegDistance() {
        return legDistance().locator("[aria-hidden]");
    }

    private Locator summaryValue(String term) {
        return page.locator(".tour-summary dt", new Page.LocatorOptions().setHasText(term)).locator("+ dd");
    }
}
