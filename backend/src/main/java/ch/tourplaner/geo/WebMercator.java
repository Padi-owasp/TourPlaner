package ch.tourplaner.geo;

/** Converts between longitude/latitude in degrees and Web Mercator (EPSG:3857) metres. */
public final class WebMercator {

    private static final double EARTH_RADIUS = 6_378_137;
    /** Latitude where Web Mercator ends; the projection is a square there. */
    private static final double MAX_LATITUDE = 85.051_128_78;

    private WebMercator() {
    }

    /**
     * Converts a Web Mercator point to degrees.
     *
     * @param x easting in metres
     * @param y northing in metres
     * @return {@code [longitude, latitude]}
     */
    public static double[] toLonLat(double x, double y) {
        double lon = Math.toDegrees(x / EARTH_RADIUS);
        double lat = Math.toDegrees(2 * Math.atan(Math.exp(y / EARTH_RADIUS)) - Math.PI / 2);
        return new double[] {lon, lat};
    }

    /**
     * Converts degrees to a Web Mercator point.
     *
     * @param lon longitude in degrees
     * @param lat latitude in degrees, clamped to the range Web Mercator covers
     * @return {@code [x, y]} in metres
     */
    public static double[] fromLonLat(double lon, double lat) {
        double clamped = Math.clamp(lat, -MAX_LATITUDE, MAX_LATITUDE);
        double x = EARTH_RADIUS * Math.toRadians(lon);
        double y = EARTH_RADIUS * Math.log(Math.tan(Math.PI / 4 + Math.toRadians(clamped) / 2));
        return new double[] {x, y};
    }
}
