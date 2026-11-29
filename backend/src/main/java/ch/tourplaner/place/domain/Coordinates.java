package ch.tourplaner.place.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * A position on Earth, validated on construction.
 *
 * @param latitude  latitude in degrees (WGS84), -90 to 90
 * @param longitude longitude in degrees (WGS84), -180 to 180
 * @throws InvalidPlaceQueryException if a value is NaN or out of range
 */
public record Coordinates(double latitude, double longitude) {

    private static final int ROUNDED_DECIMALS = 3;

    /** Validates the ranges. */
    public Coordinates {
        if (!(latitude >= -90 && latitude <= 90)) {
            throw new InvalidPlaceQueryException("Latitude must be between -90 and 90");
        }
        if (!(longitude >= -180 && longitude <= 180)) {
            throw new InvalidPlaceQueryException("Longitude must be between -180 and 180");
        }
    }

    /**
     * Parses coordinates given as text.
     *
     * @param latitude  latitude in degrees, may be null
     * @param longitude longitude in degrees, may be null
     * @return the coordinates
     * @throws InvalidPlaceQueryException if a value is missing, not numeric or out of range
     */
    public static Coordinates parse(String latitude, String longitude) {
        return new Coordinates(parseDegrees(latitude, "Latitude"), parseDegrees(longitude, "Longitude"));
    }

    /**
     * Rounds both values to three decimals (about 100 m), so nearby lookups share one answer.
     *
     * @return the rounded coordinates
     */
    public Coordinates rounded() {
        return new Coordinates(round(latitude), round(longitude));
    }

    private static double round(double degrees) {
        return BigDecimal.valueOf(degrees).setScale(ROUNDED_DECIMALS, RoundingMode.HALF_UP).doubleValue();
    }

    private static double parseDegrees(String text, String name) {
        if (text == null || text.isBlank()) {
            throw new InvalidPlaceQueryException(name + " must not be blank");
        }
        try {
            return new BigDecimal(text.strip()).doubleValue();
        } catch (NumberFormatException e) {
            throw new InvalidPlaceQueryException(name + " must be a number", e);
        }
    }
}
