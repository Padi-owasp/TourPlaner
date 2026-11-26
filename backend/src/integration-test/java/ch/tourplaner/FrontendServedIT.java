package ch.tourplaner;

import io.quarkus.test.junit.QuarkusIntegrationTest;
import org.junit.jupiter.api.Test;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;

/**
 * Verifies that the packaged application serves the frontend.
 */
@QuarkusIntegrationTest
class FrontendServedIT {

    /**
     * The root path delivers the frontend's HTML page.
     */
    @Test
    void rootServesFrontendPage() {
        given()
                .when().get("/")
                .then()
                .statusCode(200)
                .contentType(containsString("text/html"))
                .body(containsString("<title>TourPlaner</title>"))
                .body(containsString("<div id=\"app\">"));
    }
}
