package ch.tourplaner.waycalc;

import static com.github.tomakehurst.wiremock.client.WireMock.anyRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.anyUrl;
import static com.github.tomakehurst.wiremock.client.WireMock.getRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.matching;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.hasKey;

import ch.tourplaner.FakeBRouter;
import ch.tourplaner.InjectFakeBRouter;
import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.WireMock;
import io.quarkus.test.common.WithTestResource;
import io.quarkus.test.junit.QuarkusIntegrationTest;
import io.restassured.response.ValidatableResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Verifies the way calculation endpoint of the packaged application against a fake BRouter. The cache lives as
 * long as the app, so each test asks for a way from a latitude no other test uses.
 */
@QuarkusIntegrationTest
@WithTestResource(FakeBRouter.class)
class WayCalcIT {

    /** The fake BRouter the application talks to. */
    @InjectFakeBRouter
    WireMockServer brouter;

    /** Resets the fake to answering straight ways. */
    @BeforeEach
    void resetFake() {
        FakeBRouter.reset(brouter);
    }

    private static ValidatableResponse wayFrom(String latitude) {
        return given().queryParam("fromLat", latitude).queryParam("fromLon", "7.4474")
                .queryParam("toLat", "46.93").queryParam("toLon", "7.5")
                .when().get("/api/route-calc").then();
    }

    /** The way starts and ends at the requested points; the request asks for a quiet way and names the application. */
    @Test
    void answersTheWay() {
        wayFrom("46.948").statusCode(200)
                .body("result", equalTo("path"))
                .body("line", hasSize(3))
                .body("line[0]", contains(7.4474f, 46.948f))
                .body("line[2]", contains(7.5f, 46.93f));

        brouter.verify(1, getRequestedFor(urlPathEqualTo("/brouter"))
                .withQueryParam("lonlats", WireMock.equalTo("7.4474,46.948|7.5,46.93"))
                .withQueryParam("profile", WireMock.equalTo("trekking"))
                .withQueryParam("alternativeidx", WireMock.equalTo("0"))
                .withQueryParam("format", WireMock.equalTo("geojson"))
                .withHeader("User-Agent", matching("TourPlaner/.*")));
    }

    /** Without a way the answer says so and has no line. */
    @Test
    void answersNoPath() {
        brouter.stubFor(FakeBRouter.noPath());

        wayFrom("46.901").statusCode(200).body("result", equalTo("no-path")).body("$", not(hasKey("line")));

        brouter.verify(1, getRequestedFor(urlPathEqualTo("/brouter")));
    }

    /** A busy server is asked four times before the way is reported as unavailable. */
    @Test
    void busyServerIsUnavailable() {
        brouter.stubFor(FakeBRouter.busy());

        wayFrom("46.902").statusCode(503);

        brouter.verify(4, getRequestedFor(urlPathEqualTo("/brouter")));
    }

    /** The same way is calculated once. */
    @Test
    void sameWayIsAskedOnce() {
        wayFrom("46.903").statusCode(200);
        wayFrom("46.903").statusCode(200).body("result", equalTo("path"));

        brouter.verify(1, getRequestedFor(urlPathEqualTo("/brouter")));
    }

    /** After a failure the next request asks the server again. */
    @Test
    void anUnavailableAnswerIsNotKept() {
        brouter.stubFor(FakeBRouter.busy());
        wayFrom("46.904").statusCode(503);
        FakeBRouter.reset(brouter);

        wayFrom("46.904").statusCode(200).body("result", equalTo("path"));
    }

    /** Missing, unreadable and impossible coordinates are the caller's mistake. */
    @Test
    void invalidCoordinatesAreRejected() {
        wayFrom("abc").statusCode(400);
        wayFrom("91").statusCode(400);
        wayFrom("").statusCode(400);
        given().queryParam("fromLat", "46.9").when().get("/api/route-calc").then().statusCode(400);

        brouter.verify(0, anyRequestedFor(anyUrl()));
    }
}
