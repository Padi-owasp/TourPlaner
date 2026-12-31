package ch.tourplaner;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.matching.RequestPatternBuilder;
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
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;

import static com.github.tomakehurst.wiremock.client.WireMock.containing;
import static com.github.tomakehurst.wiremock.client.WireMock.getRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * Verifies in a real browser against the packaged application that the gaps of a tour are filled by bike
 * routing. Tile servers, Nominatim and BRouter are replaced by local fakes. The application keeps calculated
 * ways, so tests in which BRouter fails or is slow use a leg of their own.
 */
@QuarkusIntegrationTest
@WithTestResource(FakeNominatim.class)
@WithTestResource(FakeBRouter.class)
class RideableLegIT {

    /** The page repeats a failed request after 2, 4 and 8 s. */
    private static final double GIVE_UP_TIMEOUT_MILLIS = 40_000;

    private static Playwright playwright;
    private static Browser browser;

    /** Root URL of the running application. */
    @TestHTTPResource("/")
    URL index;

    /** The fake BRouter server. */
    @InjectFakeBRouter
    WireMockServer brouter;

    /** How many ways the page has asked for. */
    private final AtomicInteger wayRequests = new AtomicInteger();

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

    /** Opens the application without a tour. */
    @BeforeEach
    void openApplication() throws URISyntaxException {
        FakeBRouter.reset(brouter);
        context = MapPage.newContextWithRouting(browser);
        page = context.newPage();
        page.onRequest(request -> {
            if (request.url().contains("/api/route-calc")) {
                wayRequests.incrementAndGet();
            }
        });
        page.navigate(index.toString());
        map = new MapPage(page);
    }

    /** Closes the page and its browser context. */
    @AfterEach
    void closeContext() {
        context.close();
    }

    /** Without sections the whole leg is a calculated way from waypoint to waypoint, kept with the plan. */
    @Test
    void joinsALegWithoutSections() {
        chooseTour("Zürich", "Bern");

        assertFillsAndGaps(1, 0);
        assertEquals(true, page.evaluate("""
                () => {
                  const { start, destination, fills } = JSON.parse(localStorage.getItem('tourplaner.plan')).plan;
                  const near = ([lng, lat], { position }) =>
                    Math.abs(lng - position.longitude) < 1e-5 && Math.abs(lat - position.latitude) < 1e-5;
                  return fills.length === 1 && fills[0].length === 3
                    && near(fills[0][0], start) && near(fills[0].at(-1), destination);
                }"""));
        assertThat(notice()).isHidden();
    }

    /** With a section in the middle of the leg, the ways lead to it and on from it. */
    @Test
    void fillsTheGapsAroundASection() {
        chooseTour("Zürich", "Bern");
        assertFillsAndGaps(1, 0);
        page.evaluate("""
                () => {
                  const stored = JSON.parse(localStorage.getItem('tourplaner.plan'));
                  const { start, destination } = stored.plan;
                  const line = [[8.2, 47.2], [7.9, 47.1]];
                  delete stored.plan.fills;
                  stored.plan.legs = [{ from: start.id, to: destination.id,
                    sections: [{ routeId: 'relation/1', name: 'Mittelland', level: 'national', line }] }];
                  localStorage.setItem('tourplaner.plan', JSON.stringify(stored));
                }""");

        page.reload();

        assertFillsAndGaps(2, 0);
        assertThat(mapElement()).hasAttribute("data-sections", "1");
    }

    /** Moving the destination calculates the last leg again and leaves the first one alone. */
    @Test
    void rebuildsOnlyTheChangedLeg() {
        chooseTour("Zürich", "Bern");
        assertFillsAndGaps(1, 0);
        map.addStop("Thun");
        assertFillsAndGaps(2, 0);
        int before = wayRequests.get();

        map.choosePlace("Destination", "Lausanne");

        map.awaitCondition(() -> wayRequests.get() > before, "a request for the changed leg");
        assertFillsAndGaps(2, 0);
        assertEquals(before + 1, wayRequests.get());
    }

    /** Once the tour has changed, a failing way of the old tour is no longer asked for. */
    @Test
    void changingTheTourAbandonsAFailedWay() {
        RequestPatternBuilder toBern = waysTo("7.4");
        RequestPatternBuilder toGeneva = waysTo("6.1");
        brouter.stubFor(FakeBRouter.busy());
        chooseTour("Sion", "Bern");
        map.awaitCondition(() -> brouter.findAll(toBern).size() >= 2, "the first way to be repeated");

        map.choosePlace("Destination", "Genève");
        map.awaitCondition(() -> !brouter.findAll(toGeneva).isEmpty(), "a request for the changed tour");
        FakeBRouter.reset(brouter);

        map.awaitCondition(() -> "1".equals(mapElement().getAttribute("data-fills")), "the way of the changed tour");
        brouter.verify(0, toBern);
    }

    /** An opened tour shows its saved ways without asking for them again. */
    @Test
    void anOpenedTourKeepsItsFills() {
        chooseTour("Zürich", "Bern");
        assertFillsAndGaps(1, 0);
        int before = wayRequests.get();

        page.reload();

        assertFillsAndGaps(1, 0);
        assertEquals(before, wayRequests.get());
    }

    /** While the routing service is busy the gap stays open and a notice offers to try again. */
    @Test
    void busyServerShowsTheNoticeAndTryAgainFills() {
        brouter.stubFor(FakeBRouter.busy());
        chooseTour("Lausanne", "Sion");
        assertThat(notice().getByText("Some gaps could not be routed."))
                .isVisible(new LocatorAssertions.IsVisibleOptions().setTimeout(GIVE_UP_TIMEOUT_MILLIS));
        assertEquals(4, wayRequests.get());
        assertFillsAndGaps(0, 1);
        FakeBRouter.reset(brouter);

        notice().getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Try again")).click();

        assertFillsAndGaps(1, 0);
        assertThat(notice()).isHidden();
    }

    /** Where no way exists, the notice suggests what helps instead of trying again. */
    @Test
    void noPathSuggestsAStop() {
        brouter.stubFor(FakeBRouter.noPath());

        chooseTour("Genève", "Biel");

        assertThat(notice().getByText("Add a stop or a section there.")).isVisible();
        assertThat(notice().getByRole(AriaRole.BUTTON)).isHidden();
        assertFillsAndGaps(0, 1);
    }

    /** A way arriving while the rider types leaves the text and the focus in the field alone. */
    @Test
    void typingSurvivesAnArrivingFill() {
        brouter.stubFor(FakeBRouter.slow(Duration.ofSeconds(3)));
        chooseTour("Thun", "Biel");
        map.addStopButtons().last().click();
        Locator stop = map.field("Stop 1");
        stop.pressSequentially("Int");
        assertFillsAndGaps(0, 1);

        assertFillsAndGaps(1, 0);

        assertThat(stop).hasValue("Int");
        assertThat(stop).isFocused();
    }

    private void chooseTour(String start, String destination) {
        map.choosePlace("Start", start);
        map.choosePlace("Destination", destination);
    }

    /** Requests to BRouter for ways whose end has a longitude starting with the digits. */
    private static RequestPatternBuilder waysTo(String longitude) {
        return getRequestedFor(urlPathEqualTo("/brouter")).withQueryParam("lonlats", containing("|" + longitude));
    }

    private void assertFillsAndGaps(int fills, int gaps) {
        assertThat(mapElement()).hasAttribute("data-gaps", String.valueOf(gaps));
        assertThat(mapElement()).hasAttribute("data-fills", String.valueOf(fills));
    }

    private Locator mapElement() {
        return page.locator("#map");
    }

    private Locator notice() {
        return page.locator(".gap-notice");
    }
}
