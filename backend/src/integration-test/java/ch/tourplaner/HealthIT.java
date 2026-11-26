package ch.tourplaner;

import io.quarkus.test.junit.QuarkusIntegrationTest;
import org.junit.jupiter.api.Test;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;

/**
 * Verifies that the packaged application reports itself healthy.
 */
@QuarkusIntegrationTest
class HealthIT {

    /**
     * The health endpoint answers with status UP.
     */
    @Test
    void healthEndpointReportsUp() {
        given()
                .when().get("/q/health")
                .then()
                .statusCode(200)
                .body("status", equalTo("UP"));
    }
}
