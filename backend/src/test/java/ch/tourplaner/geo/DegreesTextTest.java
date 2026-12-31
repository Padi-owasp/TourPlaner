package ch.tourplaner.geo;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

/** Unit tests for {@link DegreesText}. */
class DegreesTextTest {

    @Test
    void parsesNumbers() {
        assertEquals(46.5, DegreesText.parse(" 46.5", "Latitude"));
        assertEquals(-7.25, DegreesText.parse("-7.25 ", "Longitude"));
    }

    @Test
    void rejectsMissingOrNonNumericNamingTheValue() {
        for (String text : new String[] {null, "", " ", "abc"}) {
            var e = assertThrows(IllegalArgumentException.class, () -> DegreesText.parse(text, "Latitude"), text);
            assertEquals("Latitude", e.getMessage().split(" ")[0]);
        }
    }

    @Test
    void rejectsJavaSpecificNumberForms() {
        for (String text : new String[] {"NaN", "Infinity", "-Infinity", "46d", "1f", "0x1p3"}) {
            assertThrows(IllegalArgumentException.class, () -> DegreesText.parse(text, "Latitude"), text);
        }
    }
}
