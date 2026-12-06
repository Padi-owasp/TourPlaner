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
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.net.URISyntaxException;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.Path;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verifies in a real browser that "Import tour" in the menu loads a tour file: it replaces the current
 * tour after asking, and unreadable or too-new files are rejected with a message, keeping the tour.
 */
@QuarkusIntegrationTest
@WithTestResource(FakeNominatim.class)
class ImportIT {

    /** A tour file from Zürich to Bern. */
    static final String ZURICH_BERN = """
            {"version":1,"plan":{
              "start":{"id":"t-1","position":{"latitude":47.3769,"longitude":8.5417},"name":"Zürich","nameSource":"search"},
              "stops":[],
              "destination":{"id":"t-2","position":{"latitude":46.948,"longitude":7.4474},"name":"Bern","nameSource":"search"}}}
            """;

    private static Playwright playwright;
    private static Browser browser;

    /** Root URL of the running application. */
    @TestHTTPResource("/")
    URL index;

    /** Folder for the tour files handed to the browser. */
    @TempDir
    Path files;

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

    /** Into an empty tour the file is loaded without a question, shown on the map and kept. */
    @Test
    void importsIntoEmptyTour() throws IOException {
        importFile(ZURICH_BERN);

        assertThat(map.field("Start")).hasValue("Zürich");
        assertThat(map.field("Destination")).hasValue("Bern");
        assertThat(page.locator(".waypoint-pin")).hasCount(2);
        assertThat(page.getByRole(AriaRole.DIALOG)).hasCount(0);
        assertThat(button("Back to previous view")).isEnabled();
        page.reload();
        assertThat(map.field("Start")).hasValue("Zürich");
        assertThat(map.field("Destination")).hasValue("Bern");
    }

    /** A tour that is not empty is replaced once the rider answers "Replace". */
    @Test
    void replacesTourAfterAsking() throws IOException {
        map.choosePlace("Start", "Thun");
        importFile(ZURICH_BERN);

        Locator question = dialog();
        assertThat(question).containsText("Replace the current tour with the imported one?");
        assertThat(question.getByRole(AriaRole.BUTTON)).hasText(new String[] {"Export first", "Replace", "Cancel"});
        question.getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Replace")).click();

        assertThat(map.field("Start")).hasValue("Zürich");
        assertThat(question).isHidden();
    }

    /** "Export first" downloads the current tour before the imported one replaces it. */
    @Test
    void exportsFirstWhenAsked() throws IOException {
        map.choosePlace("Start", "Thun");
        importFile(ZURICH_BERN);

        Download download = page.waitForDownload(() -> dialog()
                .getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Export first")).click());

        assertTrue(download.suggestedFilename().startsWith("Thun_"), download.suggestedFilename());
        assertThat(map.field("Start")).hasValue("Zürich");
    }

    /** "Cancel" keeps the current tour. */
    @Test
    void keepsTourWhenCancelled() throws IOException {
        map.choosePlace("Start", "Thun");
        importFile(ZURICH_BERN);

        dialog().getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Cancel")).click();

        assertThat(dialog()).isHidden();
        assertThat(map.field("Start")).hasValue("Thun");
    }

    /** A file that is not a tour is rejected with a message; the tour stays. */
    @Test
    void rejectsUnreadableFile() throws IOException {
        map.choosePlace("Start", "Thun");
        importFile("not a tour");

        assertThat(dialog()).containsText("This file can't be read as a tour.");
        dialog().getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("OK")).click();

        assertThat(dialog()).isHidden();
        assertThat(map.field("Start")).hasValue("Thun");
    }

    /** A file of a newer format version is rejected with its own message; the tour stays. */
    @Test
    void rejectsTooNewFile() throws IOException {
        map.choosePlace("Start", "Thun");
        importFile(ZURICH_BERN.replace("\"version\":1", "\"version\":3"));

        assertThat(dialog()).containsText("This tour was saved by a newer version of TourPlaner.");
        dialog().getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("OK")).click();

        assertThat(map.field("Start")).hasValue("Thun");
    }

    private void importFile(String content) throws IOException {
        Path file = Files.writeString(files.resolve("tour.TourPlaner"), content);
        page.waitForFileChooser(() -> {
            button("Menu").click();
            page.getByRole(AriaRole.MENUITEM, new Page.GetByRoleOptions().setName("Import tour")).click();
        }).setFiles(file);
    }

    private Locator dialog() {
        return page.getByRole(AriaRole.DIALOG, new Page.GetByRoleOptions().setIncludeHidden(true))
                .filter(new Locator.FilterOptions().setHas(page.locator(".dialog-buttons")));
    }

    private Locator button(String name) {
        return page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName(name));
    }
}
