package ch.tourplaner.place;

import static com.github.tomakehurst.wiremock.client.WireMock.getRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ch.tourplaner.FakeNominatim;
import ch.tourplaner.InjectFakeNominatim;
import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.WireMock;
import com.github.tomakehurst.wiremock.verification.LoggedRequest;
import io.quarkus.test.common.WithTestResource;
import io.quarkus.test.junit.QuarkusIntegrationTest;
import io.restassured.response.ValidatableResponse;
import java.util.Comparator;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Verifies the reverse lookup endpoint of the packaged application against a fake Nominatim. The
 * backend cache lives as long as the app, so each request-asserting test uses its own coordinates.
 */
@QuarkusIntegrationTest
@WithTestResource(FakeNominatim.class)
class PlaceReverseIT {

    /** The fake Nominatim the application talks to. */
    @InjectFakeNominatim
    WireMockServer nominatim;

    /** Forgets requests of earlier tests. */
    @BeforeEach
    void resetRequestLog() {
        nominatim.resetRequests();
    }

    private static ValidatableResponse reverse(String lat, String lon) {
        return given().queryParam("lat", lat).queryParam("lon", lon).when().get("/api/places/reverse").then();
    }

    /** A position near a known place gives that place. */
    @Test
    void findsNearestPlace() {
        reverse("46.758", "7.628")
                .statusCode(200)
                .body("name", equalTo("Thun"))
                .body("area", equalTo("Bern, Switzerland"));
    }

    /** The request to Nominatim follows its usage policy: parameters and identifying User-Agent. */
    @Test
    void sendsPolicyConformRequest() {
        reverse("46.111", "7.222").statusCode(200);

        nominatim.verify(1, getRequestedFor(urlPathEqualTo("/reverse"))
                .withQueryParam("lat", WireMock.equalTo("46.111"))
                .withQueryParam("lon", WireMock.equalTo("7.222"))
                .withQueryParam("format", WireMock.equalTo("jsonv2"))
                .withQueryParam("zoom", WireMock.equalTo("13"))
                .withQueryParam("addressdetails", WireMock.equalTo("1"))
                .withQueryParam("accept-language", WireMock.equalTo("en"))
                .withHeader("User-Agent", WireMock.equalTo("TourPlaner/" + System.getProperty("tourplaner.version")
                        + " (+https://github.com/Padi-owasp/TourPlaner)")));
    }

    /** Nothing near the position gives 404. */
    @Test
    void nothingNearGives404() {
        reverse("46.9", "7.1").statusCode(404);
    }

    /** Missing, non-numeric or out-of-range coordinates are rejected without calling Nominatim. */
    @Test
    void invalidCoordinatesAreRejected() {
        reverse("abc", "7").statusCode(400);
        reverse("95", "7").statusCode(400);
        given().queryParam("lat", "46").when().get("/api/places/reverse").then().statusCode(400);

        assertEquals(0, nominatim.getAllServeEvents().size());
    }

    /** Nominatim failing gives 503. */
    @Test
    void unavailableGives503() {
        reverse("1.234", "1").statusCode(503);
    }

    /** Positions within the same 100 m cell share one Nominatim request. */
    @Test
    void cachesByRoundedCoordinates() {
        reverse("46.22201", "7.33299").statusCode(200);
        reverse("46.22199", "7.33301").statusCode(200);

        assertEquals(1, nominatim.getAllServeEvents().size());
    }

    /** A search and a reverse lookup reach Nominatim at least one second apart. */
    @Test
    void searchAndReverseShareTheThrottle() {
        given().queryParam("q", "throttle-check").when().get("/api/places").then().statusCode(200);
        reverse("46.333", "7.444").statusCode(200);

        List<LoggedRequest> requests = nominatim.getAllServeEvents().stream()
                .map(event -> event.getRequest())
                .sorted(Comparator.comparing(LoggedRequest::getLoggedDate))
                .toList();
        assertEquals(2, requests.size());
        long gap = requests.get(1).getLoggedDate().getTime() - requests.get(0).getLoggedDate().getTime();
        // The logged dates are truncated to milliseconds, so one second can show up as 999 ms.
        assertTrue(gap >= 990, "requests were only " + gap + " ms apart");
    }
}
