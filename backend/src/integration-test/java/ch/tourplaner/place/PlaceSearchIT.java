package ch.tourplaner.place;

import static com.github.tomakehurst.wiremock.client.WireMock.getRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ch.tourplaner.FakeNominatim;
import ch.tourplaner.InjectFakeNominatim;
import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.WireMock;
import com.github.tomakehurst.wiremock.verification.LoggedRequest;
import io.quarkus.test.common.WithTestResource;
import io.restassured.response.ValidatableResponse;
import io.quarkus.test.junit.QuarkusIntegrationTest;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Verifies the place search endpoint of the packaged application against a fake Nominatim. The
 * backend cache lives as long as the app, so each test asks for queries no other test uses.
 */
@QuarkusIntegrationTest
@WithTestResource(FakeNominatim.class)
class PlaceSearchIT {

    /** The fake Nominatim the application talks to. */
    @InjectFakeNominatim
    WireMockServer nominatim;

    /** Forgets requests of earlier tests. */
    @BeforeEach
    void resetRequestLog() {
        nominatim.resetRequests();
    }

    private static ValidatableResponse search(String query) {
        return given().queryParam("q", query).when().get("/api/places").then();
    }

    /** A known place is found with name and area. */
    @Test
    void findsPlaces() {
        search("Bern")
                .statusCode(200)
                .body("[0].name", equalTo("Bern"))
                .body("[0].area", equalTo("Switzerland"))
                .body("size()", lessThanOrEqualTo(5));
    }

    /** The request to Nominatim follows its usage policy: parameters and identifying User-Agent. */
    @Test
    void sendsPolicyConformRequest() {
        search("Sion").statusCode(200);

        nominatim.verify(1, getRequestedFor(urlPathEqualTo("/search"))
                .withQueryParam("format", WireMock.equalTo("jsonv2"))
                .withQueryParam("limit", WireMock.equalTo("5"))
                .withQueryParam("addressdetails", WireMock.equalTo("1"))
                .withQueryParam("accept-language", WireMock.equalTo("en"))
                .withQueryParam("viewbox", WireMock.equalTo("-25,72,60,34"))
                .withQueryParam("bounded", WireMock.equalTo("1"))
                .withHeader("User-Agent", WireMock.equalTo("TourPlaner/" + System.getProperty("tourplaner.version")
                        + " (+https://github.com/Padi-owasp/TourPlaner)")));
    }

    /** A query without match gives an empty list. */
    @Test
    void unknownPlaceGivesEmptyList() {
        search("Brnxq").statusCode(200).body("$", hasSize(0));
    }

    /** A blank query is rejected without calling Nominatim. */
    @Test
    void blankQueryIsRejected() {
        search(" ").statusCode(400);

        assertEquals(0, nominatim.getAllServeEvents().size());
    }

    /** Queries differing only in case and surrounding blanks share one Nominatim request. */
    @Test
    void cachesNormalizedQueries() {
        search("Lausanne").statusCode(200);
        search(" lausanne ").statusCode(200);

        assertEquals(1, nominatim.getAllServeEvents().size());
    }

    /** Two different searches reach Nominatim at least one second apart. */
    @Test
    void requestsAreAtLeastOneSecondApart() {
        search("Thun").statusCode(200);
        search("Biel").statusCode(200);

        List<LoggedRequest> requests = nominatim.findAll(getRequestedFor(urlPathEqualTo("/search")));
        assertEquals(2, requests.size());
        long first = requests.get(0).getLoggedDate().getTime();
        long second = requests.get(1).getLoggedDate().getTime();
        assertTrue(second - first >= 1000, "requests were only " + (second - first) + " ms apart");
    }

    /** Special characters survive the trip to Nominatim and back. */
    @Test
    void encodesSpecialCharacters() {
        search("Genève").statusCode(200).body("[0].name", equalTo("Genève"));

        nominatim.verify(1, getRequestedFor(urlPathEqualTo("/search")).withQueryParam("q", WireMock.equalTo("genève")));
    }

    /** Nominatim failing or answering too slowly gives 503. */
    @Test
    void unavailableNominatimGives503() {
        search("broken").statusCode(503);
        search("broken").statusCode(503);
        assertEquals(2, nominatim.getAllServeEvents().size(), "failures must not be cached");
        nominatim.resetRequests();
        search("slow").statusCode(503);
    }
}
