package ch.tourplaner;

import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Download;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Playwright;
import com.microsoft.playwright.options.AriaRole;
import io.quarkus.test.common.WithTestResource;
import io.quarkus.test.common.http.TestHTTPResource;
import io.quarkus.test.junit.QuarkusIntegrationTest;
import io.restassured.path.json.JsonPath;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.URISyntaxException;
import java.net.URL;
import java.nio.file.Files;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verifies in a real browser that "Export tour" in the menu downloads the tour as a file named after
 * start, destination and date, holding the plan in the versioned plan format.
 */
@QuarkusIntegrationTest
@WithTestResource(FakeNominatim.class)
class ExportIT {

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

    /** A tour from Zürich to Bern is exported under their names and the date, with its waypoints. */
    @Test
    void exportsTourAsFile() throws IOException {
        map.choosePlace("Start", "Zürich");
        map.choosePlace("Destination", "Bern");

        LocalDate today = LocalDate.now();
        Download download = exportTour();

        assertEquals("Zürich-Bern_" + today + ".TourPlaner", download.suggestedFilename());
        JsonPath file = JsonPath.from(Files.readString(download.path()));
        assertEquals(1, file.getInt("version"));
        assertEquals("Zürich", file.getString("plan.start.name"));
        assertEquals("Bern", file.getString("plan.destination.name"));
    }

    /** An empty tour can be exported too; its file is named "tour" and the date. */
    @Test
    void exportsEmptyTour() throws IOException {
        LocalDate today = LocalDate.now();
        Download download = exportTour();

        assertEquals("tour_" + today + ".TourPlaner", download.suggestedFilename());
        JsonPath file = JsonPath.from(Files.readString(download.path()));
        assertEquals(1, file.getInt("version"));
        assertTrue(file.getList("plan.stops").isEmpty());
    }

    private Download exportTour() {
        return page.waitForDownload(() -> {
            page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Menu")).click();
            page.getByRole(AriaRole.MENUITEM, new Page.GetByRoleOptions().setName("Export tour")).click();
        });
    }
}
