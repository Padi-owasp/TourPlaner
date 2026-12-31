package ch.tourplaner.route.waymarked;

import ch.tourplaner.route.domain.RouteServiceUnavailableException;
import java.util.ArrayList;
import java.util.List;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import tools.jackson.databind.JsonNode;

/** Reads the ways of a route from the nested parts of a Waymarked Trails details answer. */
final class WaymarkedWayReader {

    private static final GeometryFactory GEOMETRY = new GeometryFactory();

    private WaymarkedWayReader() {
    }

    /**
     * Collects the ways of all parts: main line, both directions of splits and appendices.
     *
     * @param routeTree the route part of the details answer
     * @return the ways in Web Mercator metres; ways with fewer than two points are left out
     * @throws RouteServiceUnavailableException if a way has no or unreadable coordinates
     */
    static List<LineString> ways(JsonNode routeTree) {
        List<LineString> ways = new ArrayList<>();
        collect(routeTree, ways);
        return ways;
    }

    private static void collect(JsonNode node, List<LineString> ways) {
        if ("base".equals(node.path("route_type").asString(""))) {
            Coordinate[] points = coordinates(node.path("geometry").path("coordinates"));
            if (points.length >= 2) {
                ways.add(GEOMETRY.createLineString(points));
            }
            return;
        }
        if (node.isContainer()) {
            node.forEach(child -> collect(child, ways));
        }
    }

    private static Coordinate[] coordinates(JsonNode points) {
        if (!points.isArray()) {
            throw new RouteServiceUnavailableException("Waymarked Trails way has no coordinates");
        }
        Coordinate[] coordinates = new Coordinate[points.size()];
        for (int i = 0; i < coordinates.length; i++) {
            coordinates[i] = coordinate(points.get(i));
        }
        return coordinates;
    }

    private static Coordinate coordinate(JsonNode point) {
        if (!point.path(0).isNumber() || !point.path(1).isNumber()
                || !Double.isFinite(point.get(0).asDouble()) || !Double.isFinite(point.get(1).asDouble())) {
            throw new RouteServiceUnavailableException("Waymarked Trails way has an unreadable point");
        }
        return new Coordinate(point.get(0).asDouble(), point.get(1).asDouble());
    }
}
