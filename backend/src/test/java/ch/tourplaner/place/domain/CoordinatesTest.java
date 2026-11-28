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
}
