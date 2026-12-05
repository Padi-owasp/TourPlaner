package ch.tourplaner.route.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

/** Unit tests for {@link BoundingBox}. */
class BoundingBoxTest {

    @Test
    void parsesAValidBox() {
        BoundingBox box = BoundingBox.parse("7.4", "46.9", "7.5", "47.0");

        assertEquals(new BoundingBox(7.4, 46.9, 7.5, 47.0), box);
    }

    @Test
    void rejectsWestNotBeforeEast() {
        assertThrows(InvalidRouteQueryException.class, () -> BoundingBox.parse("7.5", "46.9", "7.5", "47.0"));
    }

    @Test
    void rejectsSouthNotBeforeNorth() {
        assertThrows(InvalidRouteQueryException.class, () -> BoundingBox.parse("7.4", "47.0", "7.5", "46.9"));
    }

    @Test
    void rejectsLatitudeOutOfRange() {
        assertThrows(InvalidRouteQueryException.class, () -> BoundingBox.parse("7.4", "46.9", "7.5", "91"));
    }

    @Test
    void rejectsLongitudeOutOfRange() {
        assertThrows(InvalidRouteQueryException.class, () -> BoundingBox.parse("-181", "46.9", "7.5", "47"));
    }

    @Test
    void rejectsNonNumericBlankAndNull() {
        assertThrows(InvalidRouteQueryException.class, () -> BoundingBox.parse("x", "46.9", "7.5", "47.0"));
        assertThrows(InvalidRouteQueryException.class, () -> BoundingBox.parse("7.4", " ", "7.5", "47.0"));
        assertThrows(InvalidRouteQueryException.class, () -> BoundingBox.parse(null, "46.9", "7.5", "47.0"));
        assertThrows(InvalidRouteQueryException.class, () -> BoundingBox.parse("NaN", "46.9", "7.5", "47.0"));
    }
}
