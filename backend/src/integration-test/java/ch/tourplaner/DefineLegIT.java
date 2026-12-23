package ch.tourplaner;

import com.github.tomakehurst.wiremock.WireMockServer;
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
import java.util.List;

import static com.github.tomakehurst.wiremock.client.WireMock.getRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathMatching;
import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verifies defining a leg in a real browser against the packaged application: picking a route on the
 * map, choosing among several, dragging the section handles, applying, cancelling and keeping the
 * section, sections meeting by themselves, and listing, highlighting and removing a leg's sections. Tile servers, Nominatim and Waymarked Trails are replaced by local fakes.
 */
@QuarkusIntegrationTest
@WithTestResource(FakeNominatim.class)
@WithTestResource(FakeWaymarkedTrails.class)
class DefineLegIT {

    private static final String DETAILS = "details-zurich-bern.json";

    private static Playwright playwright;
    private static Browser browser;

    /** Root URL of the running application. */
    @TestHTTPResource("/")
    URL index;

    /** The fake Waymarked Trails server. */
    @InjectFakeWaymarkedTrails
    WireMockServer waymarked;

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

    /** Opens the application with the tour Zürich–Bern shown whole, and a fake route service without routes. */
    @BeforeEach
    void openTour() throws URISyntaxException {
        FakeWaymarkedTrails.reset(waymarked);
        context = MapPage.newContextWithFakeTiles(browser);
        page = context.newPage();
        page.navigate(index.toString());
        map = new MapPage(page);
        map.choosePlace("Start", "Zürich");
        map.choosePlace("Destination", "Bern");
        showWholeTour();
    }

    /** Closes the page and its browser context. */
    @AfterEach
    void closeContext() {
        context.close();
    }

    /** A click on the only route there edits it; Apply keeps the section and picks again; Done ends the mode. */
    @Test
    void picksTheOnlyRoute() {
        editAareRoute(9101);

        assertThat(bar()).containsText("Define leg Zürich → Bern");
        assertThat(bar()).containsText("8 Aare-Route");
        assertThat(handles()).hasCount(2);
        button("Apply").click();

        assertThat(bar()).containsText("Click a route on the map.");
        assertThat(handles()).hasCount(0);
        assertTrue(map.storedPlan().contains("\"routeId\":\"relation/9101\""), map.storedPlan());
        button("Done").click();
        assertThat(bar()).isHidden();
    }

    /** Several routes at the click are offered in a menu, most widely known first; Escape there closes only the menu. */
    @Test
    void choosesAmongSeveralRoutes() {
        waymarked.stubFor(FakeWaymarkedTrails.listAnswer("list-two.json"));
        waymarked.stubFor(FakeWaymarkedTrails.detailsAnswer(9001, DETAILS));
        map.defineLeg(0);
        clickMap();

        Locator items = routeMenu().getByRole(AriaRole.MENUITEM);
        assertThat(items).hasText(new String[] {"EV6 EuroVelo 6", "8 Aare-Route"});
        items.nth(1).click();
        assertThat(handles()).hasCount(2);
        assertThat(bar()).containsText("8 Aare-Route");

        clickMap();
        assertThat(routeMenu()).isVisible();
        page.keyboard().press("Escape");

        assertThat(routeMenu()).hasCount(0);
        assertThat(handles()).hasCount(2);
        assertThat(bar()).containsText("8 Aare-Route");
    }

    /** A dragged end handle moves the section's end along the route; the waypoint stays where it is. */
    @Test
    void dragsAHandleAlongTheRoute() {
        editAareRoute(9102);
        double[] bernBefore = MapPage.tip(destinationPin());
        Locator end = page.getByLabel("Section end");
        double[] from = centre(end);
        double[] towards = MapPage.tip(startPin());
        double length = Math.hypot(towards[0] - from[0], towards[1] - from[1]);

        page.mouse().move(from[0], from[1]);
        page.mouse().down();
        page.mouse().move(from[0] + (towards[0] - from[0]) * 100 / length,
                from[1] + (towards[1] - from[1]) * 100 / length, new Mouse.MoveOptions().setSteps(10));
        page.mouse().up();
        button("Apply").click();

        @SuppressWarnings("unchecked")
        List<Number> moved = (List<Number>) page.evaluate("""
                () => {
                  const { plan } = JSON.parse(localStorage.getItem('tourplaner.plan'));
                  const end = plan.legs[0].sections[0].line.at(-1);
                  return [end[0] - plan.destination.position.longitude, end[1] - plan.destination.position.latitude];
                }""");
        assertTrue(Math.hypot(moved.get(0).doubleValue(), moved.get(1).doubleValue()) > 0.05, "Section end did not move");
        assertTrue(MapPage.isNear(MapPage.tip(destinationPin()), bernBefore, 1), "Bern pin moved");
    }

    /** A click on a handle picks no route. */
    @Test
    void clickOnAHandleIsNoPick() {
        editAareRoute(9103);
        int lists = waymarked.findAll(getRequestedFor(urlPathEqualTo("/list/by_area"))).size();

        page.getByLabel("Section start").click();

        assertThat(handles()).hasCount(2);
        assertThat(bar()).containsText("8 Aare-Route");
        assertEquals(lists, waymarked.findAll(getRequestedFor(urlPathEqualTo("/list/by_area"))).size());
    }

    /** Escape drops the edited section, a second Escape ends the mode; nothing is kept. */
    @Test
    void escapeCancelsAndEnds() {
        editAareRoute(9104);

        page.keyboard().press("Escape");
        assertThat(handles()).hasCount(0);
        assertThat(bar()).containsText("Click a route on the map.");
        page.keyboard().press("Escape");

        assertThat(bar()).isHidden();
        assertFalse(map.storedPlan().contains("\"legs\""), map.storedPlan());
    }

    /** A click where no route is tells so. */
    @Test
    void noRouteHere() {
        map.defineLeg(0);
        clickMap();

        assertThat(page.getByText("No route here")).isVisible();
    }

    /** A failing route service is told; the mode stays on. */
    @Test
    void routesUnavailable() {
        waymarked.stubFor(FakeWaymarkedTrails.listFailure());
        map.defineLeg(0);
        clickMap();

        assertThat(page.getByText("Routes are unavailable right now.")).isVisible();
        assertThat(bar()).containsText("Click a route on the map.");
    }

    /** Pins can still be dragged while picking; the mode stays on. */
    @Test
    void pinsCanBeDraggedInTheMode() {
        map.defineLeg(0);
        double[] from = centre(destinationPin());

        page.mouse().move(from[0], from[1]);
        page.mouse().down();
        page.mouse().move(from[0] - 60, from[1], new Mouse.MoveOptions().setSteps(10));
        page.mouse().up();

        assertThat(map.field("Destination")).hasValue("near Spiez");
        assertThat(bar()).containsText("Click a route on the map.");
    }

    /** An applied section survives a reload without asking the route service again, and is drawn. */
    @Test
    void keepsSectionAfterReload() {
        editAareRoute(9105);
        button("Apply").click();
        int details = detailsRequests();

        page.reload();

        assertThat(page.locator("#map")).hasAttribute("data-sections", "1");
        assertTrue(map.storedPlan().contains("\"routeId\":\"relation/9105\""), map.storedPlan());
        assertEquals(details, detailsRequests());
    }

    /** A stop added near the section's end keeps the section whole on the shortened leg. */
    @Test
    void addingAStopNearTheEndKeepsTheSection() {
        editAareRoute(9106);
        button("Apply").click();
        button("Done").click();

        map.addStop("Thun");

        assertThat(page.locator("#map")).hasAttribute("data-sections", "1");
        assertEquals(Boolean.TRUE, page.evaluate("""
                () => {
                  const { plan } = JSON.parse(localStorage.getItem('tourplaner.plan'));
                  return plan.legs.length === 1 && plan.legs[0].to === plan.stops[0].id;
                }"""));
    }

    /** A stop added on the route splits the section; removing the stop joins the sections again. */
    @Test
    void addingAndRemovingAStopOnTheRouteRestoresTheLeg() {
        editAareRoute(9114);
        button("Apply").click();
        button("Done").click();
        String before = settledLegsJson();

        clickMap();
        page.locator("#map").getByRole(AriaRole.MENU)
                .getByRole(AriaRole.MENUITEM, new Locator.GetByRoleOptions().setName("Add as stop")).click();
        assertThat(page.locator("#map")).hasAttribute("data-sections", "2");

        map.group("Stop 1").getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Remove").setExact(true))
                .click();

        assertThat(page.locator("#map")).hasAttribute("data-sections", "1");
        assertEquals(before, settledLegsJson());
    }

    /** Turning the tour around swaps start and destination and keeps the sections. */
    @Test
    void turnsTheTourAroundWithItsSections() {
        editAareRoute(9111);
        button("Apply").click();
        button("Done").click();

        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Turn tour around")).click();

        assertThat(map.field("Start")).hasValue("Bern");
        assertThat(map.field("Destination")).hasValue("Zürich");
        assertThat(page.locator("#map")).hasAttribute("data-sections", "1");
        map.awaitCondition(() -> map.storedPlan().contains("\"legs\""), "the leg to be kept");
    }

    /** Dragging a section above another reorders them in the stored plan. */
    @Test
    void reordersSections() {
        editAareRoute(9112);
        button("Apply").click();
        editAareRoute(9113);
        button("Apply").click();
        button("Done").click();

        Locator moves = page.getByLabel("Move 8 Aare-Route", new Page.GetByLabelOptions().setExact(true));
        moves.nth(1).dragTo(page.locator(".leg-sections__entry").first(),
                new Locator.DragToOptions().setTargetPosition(10, 2));

        map.awaitCondition(() -> {
            String plan = map.storedPlan();
            return plan.indexOf("relation/9113") >= 0 && plan.indexOf("relation/9113") < plan.indexOf("relation/9112");
        }, "the sections to be reordered");
    }

    /** Reordering waypoints so that the leg's ends are no longer neighbours removes its sections. */
    @Test
    void reorderingRemovesTheSection() {
        map.addStop("Thun");
        showWholeTour();
        editAareRoute(9107);
        button("Apply").click();
        assertTrue(map.storedPlan().contains("\"legs\""), map.storedPlan());

        Locator target = map.group("Destination");
        var box = target.boundingBox();
        map.group("Stop 1").locator(".place-search__handle")
                .dragTo(target, new Locator.DragToOptions().setTargetPosition(box.width / 2, box.height - 2));

        assertThat(map.field("Destination")).hasValue("Thun");
        map.awaitCondition(() -> !map.storedPlan().contains("\"legs\""), "the section to be removed");
    }

    /** An applied section is listed under its leg, expanded; the list collapses and starts collapsed after a reload. */
    @Test
    void listsAppliedSectionsCollapsible() {
        editAareRoute(9108);
        button("Apply").click();

        assertThat(sectionsToggle()).hasText("▾ 1 section");
        assertThat(sectionsToggle()).hasAttribute("aria-expanded", "true");
        assertThat(sectionsList()).containsText("8 Aare-Route");
        sectionsToggle().click();
        assertThat(sectionsList()).isHidden();

        page.reload();

        assertThat(sectionsToggle()).isVisible();
        assertThat(sectionsList()).isHidden();
    }

    /** Pointing at a listed section highlights it on the map; leaving the entry ends the highlight. */
    @Test
    void hoverHighlightsTheSection() {
        editAareRoute(9109);
        button("Apply").click();
        button("Done").click();

        sectionsList().getByText("8 Aare-Route").hover();
        assertThat(page.locator("#map")).hasAttribute("data-highlighted", "1");
        page.locator(".waypoint-panel h2").hover();
        assertThat(page.locator("#map")).hasAttribute("data-highlighted", "0");
    }

    /** × removes one section at a time; with the last one the leg's list disappears. */
    @Test
    void removesSections() {
        editAareRoute(9110);
        button("Apply").click();
        editAareRoute(9110);
        button("Apply").click();
        assertThat(sectionsToggle()).hasText("▾ 2 sections");
        assertThat(page.locator("#map")).hasAttribute("data-sections", "2");

        removeButton().first().click();
        assertThat(sectionsToggle()).hasText("▾ 1 section");
        assertThat(page.locator("#map")).hasAttribute("data-sections", "1");
        removeButton().click();

        assertThat(sectionsToggle()).hasCount(0);
        map.awaitCondition(() -> !map.storedPlan().contains("\"legs\""), "the leg to be removed");
    }

    /** ✎ reopens an applied section with its handles; Apply keeps the moved end in place of the old section. */
    @Test
    void adjustsAnAppliedSection() {
        editAareRoute(9120);
        button("Apply").click();
        button("Done").click();
        String endBefore = lastSectionPoint();

        editButton().click();
        assertThat(bar()).containsText("Edit section 8 Aare-Route");
        assertThat(handles()).hasCount(2);
        assertThat(page.locator("#map")).hasAttribute("data-sections", "0");
        assertThat(page.locator("#map")).hasAttribute("data-highlighted", "0");
        Locator end = page.getByLabel("Section end");
        double[] from = centre(end);
        double[] towards = MapPage.tip(startPin());
        double length = Math.hypot(towards[0] - from[0], towards[1] - from[1]);
        page.mouse().move(from[0], from[1]);
        page.mouse().down();
        page.mouse().move(from[0] + (towards[0] - from[0]) * 100 / length,
                from[1] + (towards[1] - from[1]) * 100 / length, new Mouse.MoveOptions().setSteps(10));
        page.mouse().up();
        button("Apply").click();

        assertThat(bar()).isHidden();
        assertThat(page.locator("#map")).hasAttribute("data-sections", "1");
        assertThat(editButton()).isFocused();
        assertNotEquals(endBefore, lastSectionPoint());
        assertEquals(1, ((Number) page.evaluate(
                "() => JSON.parse(localStorage.getItem('tourplaner.plan')).plan.legs[0].sections.length")).intValue());
    }

    /** Escape during an edit leaves the section as it was and ends the mode it started. */
    @Test
    void cancelKeepsTheSection() {
        editAareRoute(9121);
        button("Apply").click();
        button("Done").click();
        String before = settledLegsJson();

        editButton().click();
        assertThat(handles()).hasCount(2);
        page.keyboard().press("Escape");

        assertThat(bar()).isHidden();
        assertThat(page.locator("#map")).hasAttribute("data-sections", "1");
        assertEquals(before, settledLegsJson());
    }

    /** Two sections of one route with a gap of about 100 m between them meet after the next change of the leg. */
    @Test
    void sectionsOfTheSameRouteMeet() {
        editAareRoute(9130);
        button("Apply").click();
        button("Done").click();
        settledLegsJson();
        cutSectionLeavingAGap();
        page.reload();
        assertThat(page.locator("#map")).hasAttribute("data-sections", "2");
        double gap = gapBetweenSections();
        assertTrue(gap > 50 && gap < 150, "The sections should start apart, but the gap is " + gap + " m");

        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Turn tour around")).click();

        map.awaitCondition(() -> gapBetweenSections() < 20, "the sections to meet");
        assertThat(page.locator("#map")).hasAttribute("data-sections", "2");
    }

    /** Cuts the stored section in the middle of its longest straight, leaving out 100 m of it. */
    private void cutSectionLeavingAGap() {
        page.evaluate("""
                () => {
                  const stored = JSON.parse(localStorage.getItem('tourplaner.plan'));
                  const [section] = stored.plan.legs[0].sections;
                  const { line } = section;
                  const metres = (a, b) => Math.hypot(
                    (b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 111195;
                  const lengths = line.slice(1).map((point, i) => metres(line[i], point));
                  const i = lengths.indexOf(Math.max(...lengths));
                  const at = (m) => [0, 1].map((k) => line[i][k] + (line[i + 1][k] - line[i][k]) * m / lengths[i]);
                  const middle = lengths[i] / 2;
                  stored.plan.legs[0].sections = [
                    { ...section, line: [...line.slice(0, i + 1), at(middle - 50)] },
                    { ...section, line: [at(middle + 50), ...line.slice(i + 1)] },
                  ];
                  localStorage.setItem('tourplaner.plan', JSON.stringify(stored));
                }""");
    }

    /** Distance in metres between the end of the stored first section and the start of the second. */
    private double gapBetweenSections() {
        return ((Number) page.evaluate("""
                () => {
                  const [first, second] = JSON.parse(localStorage.getItem('tourplaner.plan')).plan.legs[0].sections;
                  const [a, b] = [first.line.at(-1), second.line[0]];
                  return Math.hypot((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 111195;
                }""")).doubleValue();
    }

    /** Defines the first leg and picks the Aare-Route, listed and loaded under the relation id. */
    private void editAareRoute(long id) {
        waymarked.stubFor(FakeWaymarkedTrails.listAareRoute(id));
        waymarked.stubFor(FakeWaymarkedTrails.detailsAnswer(id, DETAILS));
        map.defineLeg(0);
        assertThat(bar()).containsText("Click a route on the map.");
        clickMap();
        assertThat(handles()).hasCount(2);
    }

    /** The last point of the first leg's first section in the stored plan, as JSON. */
    private String lastSectionPoint() {
        return (String) page.evaluate(
                "() => JSON.stringify(JSON.parse(localStorage.getItem('tourplaner.plan')).plan.legs[0].sections[0].line.at(-1))");
    }

    /** The ✎ button of the applied Aare-Route section in the leg's section list. */
    private Locator editButton() {
        return page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Edit 8 Aare-Route").setExact(true));
    }

    /** The legs of the stored plan as JSON text. */
    private String legsJson() {
        return (String) page.evaluate(
                "() => JSON.stringify(JSON.parse(localStorage.getItem('tourplaner.plan')).plan.legs)");
    }

    /** The legs of the stored plan as JSON text, once two reads 200 ms apart are equal: legs are fitted after a change. */
    private String settledLegsJson() {
        String[] last = {legsJson()};
        map.awaitCondition(() -> {
            page.waitForTimeout(200);
            String before = last[0];
            last[0] = legsJson();
            return last[0].equals(before);
        }, "the legs to stop changing");
        return last[0];
    }

    private void showWholeTour() {
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Zoom to whole tour")).click();
        map.awaitSettled(startPin());
        map.awaitSettled(destinationPin());
    }

    /** Clicks the map halfway between the start and the destination pin. */
    private void clickMap() {
        double[] a = MapPage.tip(startPin());
        double[] b = MapPage.tip(destinationPin());
        page.mouse().click((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }

    private int detailsRequests() {
        return waymarked.findAll(getRequestedFor(urlPathMatching("/details/.*"))).size();
    }

    private static double[] centre(Locator locator) {
        var box = locator.boundingBox();
        assertNotNull(box);
        return new double[] {box.x + box.width / 2, box.y + box.height / 2};
    }

    private Locator bar() {
        return page.locator(".leg-mode-bar");
    }

    private Locator button(String name) {
        return bar().getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName(name).setExact(true));
    }

    private Locator sectionsToggle() {
        return page.locator(".leg-sections__toggle");
    }

    private Locator sectionsList() {
        return page.locator(".leg-sections__list");
    }

    private Locator removeButton() {
        return page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Remove 8 Aare-Route"));
    }

    private Locator handles() {
        return page.locator(".section-handle");
    }

    private Locator routeMenu() {
        return page.locator("#map").getByRole(AriaRole.MENU);
    }

    private Locator startPin() {
        return page.locator(".waypoint-pin--start");
    }

    private Locator destinationPin() {
        return page.locator(".waypoint-pin--destination");
    }
}
