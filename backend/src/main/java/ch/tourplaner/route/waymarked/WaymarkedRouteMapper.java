package ch.tourplaner.route.waymarked;

import ch.tourplaner.geo.WebMercator;
import ch.tourplaner.route.domain.Route;
import ch.tourplaner.route.domain.RouteLevel;
import ch.tourplaner.route.domain.RouteServiceUnavailableException;
import ch.tourplaner.route.domain.RouteSummary;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.operation.linemerge.LineMerger;
import org.locationtech.jts.operation.union.UnaryUnionOp;
import org.locationtech.jts.simplify.DouglasPeuckerSimplifier;
import tools.jackson.databind.JsonNode;

/** Maps Waymarked Trails answers to route summaries and routes with simplified lines. */
final class WaymarkedRouteMapper {

    private static final GeometryFactory GEOMETRY = new GeometryFactory();
    private static final double DECIMALS = 1e5;

    private WaymarkedRouteMapper() {
    }

    /**
     * Converts a list answer to route summaries.
     *
     * @param list the list answer
     * @return one summary per route relation; other kinds of objects are dropped
     * @throws RouteServiceUnavailableException if the answer has no results
     */
    static List<RouteSummary> summaries(WaymarkedList list) {
        if (list == null || list.results() == null) {
            throw new RouteServiceUnavailableException("Waymarked Trails list has no results");
        }
        return list.results().stream()
                .filter(result -> "relation".equals(result.type()))
                .map(result -> new RouteSummary(idOf(result.id()), result.ref(),
                        nameOf(result.name(), result.ref(), result.id()), levelOf(result.group())))
                .toList();
    }

    /**
     * Converts a details answer to a route. The ways of all parts (main line, both directions of splits,
     * appendices) are cut at junctions, joined where they share an end, simplified and converted to degrees.
     *
     * @param relationId      relation id the details were requested for
     * @param details         the details answer
     * @param toleranceMetres maximum deviation of the simplified lines, in Web Mercator metres
     * @return the route; its lines are lists of {@code [longitude, latitude]} rounded to 5 decimals
     * @throws RouteServiceUnavailableException if the answer is empty, has no route or unprocessable geometry
     */
    static Route route(long relationId, JsonNode details, double toleranceMetres) {
        JsonNode routeTree = details == null ? null : details.path("route");
        if (routeTree == null || !routeTree.isObject()) {
            throw new RouteServiceUnavailableException("Waymarked Trails details have no route");
        }
        List<LineString> ways = new ArrayList<>();
        collectWays(routeTree, ways);
        String ref = text(details, "ref");
        try {
            return new Route(idOf(relationId), ref, nameOf(text(details, "name"), ref, relationId),
                    levelOf(text(details, "group")), lines(ways, toleranceMetres));
        } catch (RouteServiceUnavailableException e) {
            throw e;
        } catch (RuntimeException e) {
            throw new RouteServiceUnavailableException("Waymarked Trails way geometry cannot be processed", e);
        }
    }

    private static void collectWays(JsonNode node, List<LineString> ways) {
        if ("base".equals(text(node, "route_type"))) {
            Coordinate[] points = coordinates(node.path("geometry").path("coordinates"));
            if (points.length >= 2) {
                ways.add(GEOMETRY.createLineString(points));
            }
            return;
        }
        if (node.isContainer()) {
            node.forEach(child -> collectWays(child, ways));
        }
    }

    private static Coordinate[] coordinates(JsonNode points) {
        if (!points.isArray()) {
            throw new RouteServiceUnavailableException("Waymarked Trails way has no coordinates");
        }
        Coordinate[] coordinates = new Coordinate[points.size()];
        for (int i = 0; i < coordinates.length; i++) {
            JsonNode point = points.get(i);
            if (!point.path(0).isNumber() || !point.path(1).isNumber()
                    || !Double.isFinite(point.get(0).asDouble()) || !Double.isFinite(point.get(1).asDouble())) {
                throw new RouteServiceUnavailableException("Waymarked Trails way has an unreadable point");
            }
            coordinates[i] = new Coordinate(point.get(0).asDouble(), point.get(1).asDouble());
        }
        return coordinates;
    }

    private static List<List<double[]>> lines(List<LineString> ways, double toleranceMetres) {
        if (ways.isEmpty()) {
            return List.of();
        }
        // Noding splits ways where another way starts in their middle, so junctions stay line ends
        // and survive the simplification.
        Geometry noded = UnaryUnionOp.union(ways);
        LineMerger merger = new LineMerger();
        merger.add(noded);
        @SuppressWarnings("unchecked")
        Collection<LineString> merged = merger.getMergedLineStrings();
        return merged.stream()
                .map(line -> DouglasPeuckerSimplifier.simplify(line, toleranceMetres))
                .map(line -> Arrays.stream(line.getCoordinates()).map(WaymarkedRouteMapper::lonLat).toList())
                .toList();
    }

    private static double[] lonLat(Coordinate mercator) {
        double[] lonLat = WebMercator.toLonLat(mercator.x, mercator.y);
        return new double[] {round(lonLat[0]), round(lonLat[1])};
    }

    private static double round(double degrees) {
        return Math.round(degrees * DECIMALS) / DECIMALS;
    }

    private static String idOf(long relationId) {
        return "relation/" + relationId;
    }

    private static String nameOf(String name, String ref, long relationId) {
        if (name != null && !name.isBlank()) {
            return name;
        }
        return ref != null && !ref.isBlank() ? ref : idOf(relationId);
    }

    private static RouteLevel levelOf(String group) {
        return switch (group == null ? "" : group) {
            case "INT" -> RouteLevel.INTERNATIONAL;
            case "NAT" -> RouteLevel.NATIONAL;
            case "REG" -> RouteLevel.REGIONAL;
            default -> RouteLevel.LOCAL;
        };
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value != null && value.isString() ? value.asString() : null;
    }
}
