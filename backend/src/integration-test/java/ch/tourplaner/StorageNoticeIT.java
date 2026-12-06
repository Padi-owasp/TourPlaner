package ch.tourplaner;

import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Playwright;
import io.quarkus.test.common.WithTestResource;
import io.quarkus.test.common.http.TestHTTPResource;
import io.quarkus.test.junit.QuarkusIntegrationTest;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.net.URISyntaxException;
import java.net.URL;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

/**
 * Verifies in a real browser against the packaged application that the rider is told when the tour
 * cannot be kept in the browser storage. Tile servers and Nominatim are replaced by local fakes.
 */
@QuarkusIntegrationTest
@WithTestResource(FakeNominatim.class)
class StorageNoticeIT {

    private static Playwright playwright;
    private static Browser browser;

    /** Root URL of the running application. */
    @TestHTTPResource("/")
    URL index;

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

    /** A browser storage that refuses to keep anything shows the notice after the first change. */
    @Test
    void showsNoticeWhenTheTourCannotBeKept() throws URISyntaxException {
        try (BrowserContext context = MapPage.newContextWithFakeTiles(browser)) {
            Page page = context.newPage();
            page.addInitScript("Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };");
            page.navigate(index.toString());

            new MapPage(page).choosePlace("Start", "Zürich");

            assertThat(page.getByText("This tour is too large to keep in the browser. Export it to keep your changes."))
                    .isVisible();
        }
    }
}
