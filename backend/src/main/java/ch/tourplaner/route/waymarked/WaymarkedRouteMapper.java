package ch.tourplaner.route.waymarked;

import ch.tourplaner.geo.LineJoiner;
import ch.tourplaner.geo.LineSimplifier;
import ch.tourplaner.route.domain.Route;
import ch.tourplaner.route.domain.RouteLevel;
import ch.tourplaner.route.domain.RouteServiceUnavailableException;
import ch.tourplaner.route.domain.RouteSummary;
import java.util.List;
import tools.jackson.databind.JsonNode;

/** Maps Waymarked Trails answers to route summaries and routes with simplified lines. */
final class WaymarkedRouteMapper {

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
        String ref = text(details, "ref");
        try {
            return new Route(idOf(relationId), ref, nameOf(text(details, "name"), ref, relationId),
                    levelOf(text(details, "group")), lines(routeTree, toleranceMetres));
        } catch (RouteServiceUnavailableException e) {
            throw e;
        } catch (RuntimeException e) {
            throw new RouteServiceUnavailableException("Waymarked Trails way geometry cannot be processed", e);
        }
    }

    private static List<List<double[]>> lines(JsonNode routeTree, double toleranceMetres) {
        return LineJoiner.join(WaymarkedWayReader.ways(routeTree)).stream()
                .map(line -> LineSimplifier.simplify(line, toleranceMetres))
                .map(line -> line.stream().map(point -> new double[] {point.longitude(), point.latitude()}).toList())
                .toList();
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
