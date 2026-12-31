package ch.tourplaner.geo;

import java.util.Arrays;
import java.util.List;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.simplify.DouglasPeuckerSimplifier;

/** Drops the points of a line that hardly change its course. Both ends always stay. */
public final class LineSimplifier {

    private static final GeometryFactory GEOMETRY = new GeometryFactory();
    private static final double DECIMALS = 1e5;

    private LineSimplifier() {
    }

    /**
     * Simplifies a line given in degrees.
     *
     * @param line            the line, at least two points
     * @param toleranceMetres maximum deviation, in Web Mercator metres
     * @return the simplified line, rounded to 5 decimals
     */
    public static List<Coordinates> simplify(List<Coordinates> line, double toleranceMetres) {
        Coordinate[] mercator = line.stream().map(LineSimplifier::toMercator).toArray(Coordinate[]::new);
        return simplify(GEOMETRY.createLineString(mercator), toleranceMetres);
    }

    /**
     * Simplifies a line given in Web Mercator metres and converts it to degrees.
     *
     * @param mercator        the line
     * @param toleranceMetres maximum deviation, in Web Mercator metres
     * @return the simplified line, rounded to 5 decimals
     */
    public static List<Coordinates> simplify(LineString mercator, double toleranceMetres) {
        return Arrays.stream(DouglasPeuckerSimplifier.simplify(mercator, toleranceMetres).getCoordinates())
                .map(LineSimplifier::toDegrees)
                .toList();
    }

    private static Coordinate toMercator(Coordinates point) {
        double[] xy = WebMercator.fromLonLat(point.longitude(), point.latitude());
        return new Coordinate(xy[0], xy[1]);
    }

    private static Coordinates toDegrees(Coordinate mercator) {
        double[] lonLat = WebMercator.toLonLat(mercator.x, mercator.y);
        return new Coordinates(round(lonLat[1]), round(lonLat[0]));
    }

    private static double round(double degrees) {
        return Math.round(degrees * DECIMALS) / DECIMALS;
    }
}
