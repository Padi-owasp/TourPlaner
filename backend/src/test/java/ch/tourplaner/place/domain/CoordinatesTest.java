package ch.tourplaner.place.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

/** Unit tests for {@link Coordinates}. */
class CoordinatesTest {

    @Test
    void roundsToThreeDecimals() {
        assertEquals(new Coordinates(46.686, 7.662), new Coordinates(46.68634, 7.66175).rounded());
        assertEquals(new Coordinates(46.686, 7.662), new Coordinates(46.686, 7.6615).rounded());
    }

    @Test
    void rejectsOutOfRange() {
        assertThrows(InvalidPlaceQueryException.class, () -> new Coordinates(95, 0));
        assertThrows(InvalidPlaceQueryException.class, () -> new Coordinates(0, -181));
        assertThrows(InvalidPlaceQueryException.class, () -> new Coordinates(Double.NaN, 0));
    }

    @Test
    void parsesNumbers() {
        assertEquals(new Coordinates(46.5, -7.25), Coordinates.parse(" 46.5", "-7.25 "));
    }

    @Test
    void parseRejectsMissingOrNonNumeric() {
        assertThrows(InvalidPlaceQueryException.class, () -> Coordinates.parse(null, "7"));
        assertThrows(InvalidPlaceQueryException.class, () -> Coordinates.parse("46", ""));
        assertThrows(InvalidPlaceQueryException.class, () -> Coordinates.parse("abc", "7"));
    }

    @Test
    void acceptsBoundaries() {
        assertEquals(90, new Coordinates(90, 180).latitude());
        assertEquals(-180, new Coordinates(-90, -180).longitude());
    }

    @Test
    void rejectsJustOutsideBoundaries() {
        assertThrows(InvalidPlaceQueryException.class, () -> new Coordinates(-91, 0));
        assertThrows(InvalidPlaceQueryException.class, () -> new Coordinates(0, 181));
    }

    @Test
    void parseRejectsJavaSpecificNumberForms() {
        for (String text : new String[] {"NaN", "Infinity", "-Infinity", "46d", "1f", "0x1p3"}) {
            assertThrows(InvalidPlaceQueryException.class, () -> Coordinates.parse(text, "7"), text);
        }
    }
}
