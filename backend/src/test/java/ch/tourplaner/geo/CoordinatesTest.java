package ch.tourplaner.geo;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

/** Unit tests for {@link Coordinates}. */
class CoordinatesTest {

    @Test
    void rejectsOutOfRange() {
        assertThrows(IllegalArgumentException.class, () -> new Coordinates(95, 0));
        assertThrows(IllegalArgumentException.class, () -> new Coordinates(0, -181));
        assertThrows(IllegalArgumentException.class, () -> new Coordinates(Double.NaN, 0));
    }

    @Test
    void acceptsBoundaries() {
        assertEquals(90, new Coordinates(90, 180).latitude());
        assertEquals(-180, new Coordinates(-90, -180).longitude());
    }

    @Test
    void rejectsJustOutsideBoundaries() {
        assertThrows(IllegalArgumentException.class, () -> new Coordinates(-91, 0));
        assertThrows(IllegalArgumentException.class, () -> new Coordinates(0, 181));
    }

    @Test
    void measuresTheDistance() {
        Coordinates zurich = new Coordinates(47.3769, 8.5417);
        Coordinates bern = new Coordinates(46.9480, 7.4474);

        assertEquals(95_000, zurich.distanceTo(bern), 1_000);
        assertEquals(0, bern.distanceTo(bern));
    }
}
