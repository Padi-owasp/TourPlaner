package ch.tourplaner.info;

import io.quarkus.test.junit.QuarkusIntegrationTest;
import org.junit.jupiter.api.Test;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;

/**
 * Verifies the info endpoint of the packaged application.
 */
@QuarkusIntegrationTest
class InfoIT {

    /**
     * The info endpoint reports the application name and the build version.
     */
    @Test
    void reportsNameAndVersion() {
        given()
                .when().get("/api/info")
                .then()
                .statusCode(200)
                .body("name", equalTo("TourPlaner"))
                .body("version", equalTo(System.getProperty("tourplaner.version")));
    }
}
