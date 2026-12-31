package ch.tourplaner.geo;

/**
 * A position on Earth, validated on construction.
 *
 * @param latitude  latitude in degrees (WGS84), -90 to 90
 * @param longitude longitude in degrees (WGS84), -180 to 180
 * @throws IllegalArgumentException if a value is NaN or out of range
 */
public record Coordinates(double latitude, double longitude) {

    private static final double MEAN_EARTH_RADIUS_METRES = 6_371_008.8;

    /** Validates the ranges. */
    public Coordinates {
        if (!(latitude >= -90 && latitude <= 90)) {
            throw new IllegalArgumentException("Latitude must be between -90 and 90");
        }
        if (!(longitude >= -180 && longitude <= 180)) {
            throw new IllegalArgumentException("Longitude must be between -180 and 180");
        }
    }

    /**
     * Measures the straight-line distance over the Earth's surface.
     *
     * @param other the other position
     * @return the distance in metres
     */
    public double distanceTo(Coordinates other) {
        double sinLat = Math.sin(Math.toRadians(other.latitude - latitude) / 2);
        double sinLon = Math.sin(Math.toRadians(other.longitude - longitude) / 2);
        double haversine = sinLat * sinLat
                + Math.cos(Math.toRadians(latitude)) * Math.cos(Math.toRadians(other.latitude)) * sinLon * sinLon;
        return 2 * MEAN_EARTH_RADIUS_METRES * Math.asin(Math.min(1, Math.sqrt(haversine)));
    }
}
