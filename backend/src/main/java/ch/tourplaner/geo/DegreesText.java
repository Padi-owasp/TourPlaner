package ch.tourplaner.geo;

import java.math.BigDecimal;

/** Reads degrees given as text, such as request parameters. */
public final class DegreesText {

    private DegreesText() {
    }

    /**
     * Parses degrees.
     *
     * @param text decimal number, may be null; spaces around it are ignored
     * @param name what the value is, for the error message
     * @return the degrees
     * @throws IllegalArgumentException if the text is missing or not a decimal number
     */
    public static double parse(String text, String name) {
        if (text == null || text.isBlank()) {
            throw new IllegalArgumentException(name + " must not be blank");
        }
        try {
            return new BigDecimal(text.strip()).doubleValue();
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(name + " must be a number", e);
        }
    }
}
