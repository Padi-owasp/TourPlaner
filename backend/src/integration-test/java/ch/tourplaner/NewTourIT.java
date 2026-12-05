package ch.tourplaner;

import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Download;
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
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verifies in a real browser that "New tour" in the menu clears the tour after asking, and moves the
 * map to the start view.
 */
@QuarkusIntegrationTest
@WithTestResource(FakeNominatim.class)
class NewTourIT {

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

    /** An empty tour is cleared without a question. */
    @Test
    void startsWithoutAskingWhenEmpty() {
        newTour();

        assertThat(page.getByRole(AriaRole.MENU)).isHidden();
        assertThat(dialog()).isHidden();
        assertThat(map.field("Start")).hasValue("");
    }

    /** A tour with waypoints is cleared once the rider answers "Replace", and stays cleared. */
    @Test
    void clearsTourAfterAsking() {
        map.choosePlace("Start", "Thun");
        map.choosePlace("Destination", "Bern");
        newTour();

        Locator question = dialog();
        assertThat(question).containsText("Replace the current tour with a new one?");
        assertThat(question.getByRole(AriaRole.BUTTON)).hasText(new String[] {"Export first", "Replace", "Cancel"});
        question.getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Replace")).click();

        assertThat(question).isHidden();
        assertThat(map.field("Start")).hasValue("");
        assertThat(map.field("Destination")).hasValue("");
        assertThat(page.locator(".waypoint-pin")).hasCount(0);
        page.reload();
        assertThat(map.field("Start")).hasValue("");
    }

    /** "Export first" downloads the current tour before it is cleared. */
    @Test
    void exportsFirstWhenAsked() {
        map.choosePlace("Start", "Thun");
        newTour();

        Download download = page.waitForDownload(() -> dialog()
                .getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Export first")).click());

        assertTrue(download.suggestedFilename().startsWith("Thun_"), download.suggestedFilename());
        assertThat(map.field("Start")).hasValue("");
    }

    /** Escape answers "Cancel" and keeps the current tour. */
    @Test
    void keepsTourWhenCancelled() {
        map.choosePlace("Start", "Thun");
        newTour();
        assertThat(dialog()).isVisible();

        page.keyboard().press("Escape");

        assertThat(dialog()).isHidden();
        assertThat(map.field("Start")).hasValue("Thun");
    }

    private void newTour() {
        button("Menu").click();
        page.getByRole(AriaRole.MENUITEM, new Page.GetByRoleOptions().setName("New tour")).click();
    }

    private Locator dialog() {
        return page.getByRole(AriaRole.DIALOG, new Page.GetByRoleOptions().setIncludeHidden(true))
                .filter(new Locator.FilterOptions().setHas(page.locator(".dialog-buttons")));
    }

    private Locator button(String name) {
        return page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName(name));
    }
}
