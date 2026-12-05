package ch.tourplaner.route;

import static com.github.tomakehurst.wiremock.client.WireMock.getRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.matching;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathMatching;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ch.tourplaner.FakeWaymarkedTrails;
import ch.tourplaner.InjectFakeWaymarkedTrails;
import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.WireMock;
import io.quarkus.test.common.WithTestResource;
import io.quarkus.test.junit.QuarkusIntegrationTest;
import io.restassured.config.DecoderConfig;
import io.restassured.config.RestAssuredConfig;
import io.restassured.response.ValidatableResponse;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Verifies the route endpoints of the packaged application against a fake Waymarked Trails. The route cache lives
 * as long as the app, so each test that loads a route uses a relation id no other test uses.
 */
@QuarkusIntegrationTest
@WithTestResource(FakeWaymarkedTrails.class)
class RoutesIT {

    /** The fake Waymarked Trails the application talks to. */
    @InjectFakeWaymarkedTrails
    WireMockServer waymarked;

    /** Resets the fake to its default stubs. */
    @BeforeEach
    void resetFake() {
        FakeWaymarkedTrails.reset(waymarked);
    }

    private static ValidatableResponse list() {
        return given().queryParam("west", 7).queryParam("south", 46).queryParam("east", 9).queryParam("north", 48)
                .when().get("/api/routes").then();
    }

    private static ValidatableResponse route(String id) {
        return given().when().get("/api/routes/relation/" + id).then();
    }

    /** Routes in the box are listed in display order with their level; the request follows the usage policy. */
    @Test
    void listsRoutesInTheBox() {
        waymarked.stubFor(FakeWaymarkedTrails.listAnswer("list-two.json"));

        list().statusCode(200)
                .body("[0].id", equalTo("relation/9002"))
                .body("[0].level", equalTo("international"))
                .body("[1].ref", equalTo("8"));

        waymarked.verify(1, getRequestedFor(urlPathEqualTo("/list/by_area"))
                .withQueryParam("bbox", matching("-?[\\d.]+,-?[\\d.]+,-?[\\d.]+,-?[\\d.]+"))
                .withQueryParam("limit", WireMock.equalTo("50"))
                .withHeader("User-Agent", matching("TourPlaner/.*"))
                .withHeader("Accept-Encoding", matching(".*gzip.*")));
    }

    /** A box whose west is not left of its east is the caller's mistake. */
    @Test
    void invalidBoxIsRejected() {
        given().queryParam("west", 8).queryParam("south", 46).queryParam("east", 7).queryParam("north", 48)
                .when().get("/api/routes").then().statusCode(400);
    }

    /** Waymarked Trails failing gives 503. */
    @Test
    void serviceFailureIs503() {
        waymarked.stubFor(WireMock.get(urlPathEqualTo("/list/by_area")).atPriority(1)
                .willReturn(WireMock.aResponse().withStatus(500)));

        list().statusCode(503);
    }

    /** A route comes with its disconnected parts as lines of longitude/latitude points. */
    @Test
    void loadsRouteLines() {
        waymarked.stubFor(FakeWaymarkedTrails.detailsAnswer(9003, "details-zurich-bern.json"));

        List<List<List<Float>>> lines = route("9003").statusCode(200)
                .body("id", equalTo("relation/9003"))
                .body("level", equalTo("national"))
                .body("lines", hasSize(2))
                .extract().path("lines");

        // The fixture's route ends about 3 km from the places Zurich and Bern.
        double[][] ends = {{8.5808, 47.3744}, {7.4127, 46.9485}};
        boolean nearAnEnd = false;
        for (double[] end : ends) {
            for (List<List<Float>> line : lines) {
                nearAnEnd |= Math.abs(line.getFirst().get(0) - end[0]) < 1e-4
                        && Math.abs(line.getFirst().get(1) - end[1]) < 1e-4;
            }
        }
        assertTrue(nearAnEnd, "first point of a line should be an end of the route: " + lines);
    }

    /** An unknown route is 404. */
    @Test
    void unknownRouteIs404() {
        route("9999").statusCode(404);
    }

    /** An id that is no number is the caller's mistake. */
    @Test
    void nonNumericIdIs400() {
        route("abc").statusCode(400);
    }

    /** A second request for the same route is answered from the cache. */
    @Test
    void routeIsCached() {
        waymarked.stubFor(FakeWaymarkedTrails.detailsAnswer(9004, "details-zurich-bern.json"));

        route("9004").statusCode(200);
        route("9004").statusCode(200);

        waymarked.verify(1, getRequestedFor(urlPathMatching("/details/relation/\\d+")));
        assertEquals(1, waymarked.getAllServeEvents().size());
    }

    /** The application asks Waymarked Trails for gzip and compresses its own answers. */
    @Test
    void compressesInBothDirections() {
        waymarked.stubFor(FakeWaymarkedTrails.detailsAnswer(9005, "details-zurich-bern.json"));

        given().config(RestAssuredConfig.config().decoderConfig(DecoderConfig.decoderConfig().noContentDecoders()))
                .header("Accept-Encoding", "gzip")
                .when().get("/api/routes/relation/9005").then()
                .statusCode(200).header("Content-Encoding", "gzip");

        waymarked.verify(1, getRequestedFor(urlPathEqualTo("/details/relation/9005"))
                .withHeader("Accept-Encoding", matching(".*gzip.*")));
    }
}
