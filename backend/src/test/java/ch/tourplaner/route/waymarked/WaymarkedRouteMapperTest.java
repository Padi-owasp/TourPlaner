package ch.tourplaner.route.waymarked;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ch.tourplaner.geo.WebMercator;
import ch.tourplaner.route.domain.Route;
import ch.tourplaner.route.domain.RouteLevel;
import ch.tourplaner.route.domain.RouteServiceUnavailableException;
import ch.tourplaner.route.domain.RouteSummary;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/** Unit tests for {@link WaymarkedRouteMapper}. */
class WaymarkedRouteMapperTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final double TOLERANCE = 10;

    @Test
    void mapsGroupsToLevels() {
        WaymarkedList list = new WaymarkedList(List.of(
                result("relation", 1, "INT"), result("relation", 2, "NAT"), result("relation", 3, "REG"),
                result("relation", 4, "LOC"), result("relation", 5, "XYZ"), result("wayset", 6, "NAT")));

        List<RouteSummary> summaries = WaymarkedRouteMapper.summaries(list);

        assertEquals(List.of(
                new RouteSummary("relation/1", "R1", "Route 1", RouteLevel.INTERNATIONAL),
                new RouteSummary("relation/2", "R2", "Route 2", RouteLevel.NATIONAL),
                new RouteSummary("relation/3", "R3", "Route 3", RouteLevel.REGIONAL),
                new RouteSummary("relation/4", "R4", "Route 4", RouteLevel.LOCAL),
                new RouteSummary("relation/5", "R5", "Route 5", RouteLevel.LOCAL)), summaries);
    }

    @Test
    void joinsWaysSharingEnds() {
        double[] a = {828000, 5933000};
        double[] b = {829000, 5934000};
        double[] c = {830000, 5933000};

        Route route = WaymarkedRouteMapper.route(7, details("8", "Aare", new double[][] {a, b}, new double[][] {b, c}),
                TOLERANCE);

        assertEquals(1, route.lines().size());
        List<double[]> line = route.lines().getFirst();
        assertEquals(3, line.size());
        assertEquals(List.of(lonLat(a), lonLat(b), lonLat(c)), asLists(line).getFirst().equals(lonLat(a))
                ? asLists(line) : asLists(line).reversed());
    }

    @Test
    void keepsSplitsAndAppendices() {
        JsonNode fixture = fixture();

        Route route = WaymarkedRouteMapper.route(12931, fixture, TOLERANCE);

        for (double[] end : wayEnds(fixture)) {
            double[] lonLat = WebMercator.toLonLat(end[0], end[1]);
            assertTrue(route.lines().stream().flatMap(List::stream).anyMatch(p -> metres(p, lonLat) < 1),
                    "no line vertex near " + lonLat[0] + "," + lonLat[1]);
        }
    }

    @Test
    void mapsTheRouteDetails() {
        Route route = WaymarkedRouteMapper.route(42, fixture(), TOLERANCE);

        assertEquals("relation/42", route.id());
        assertEquals("8", route.ref());
        assertEquals("Aare-Route", route.name());
        assertEquals(RouteLevel.NATIONAL, route.level());
    }

    @Test
    void simplifiesWithinTolerance() {
        double[][] way = new double[100][];
        for (int i = 0; i < way.length; i++) {
            way[i] = new double[] {828000 + i * 10, 5933000 + (i % 2 == 0 ? 0 : 1)};
        }

        Route route = WaymarkedRouteMapper.route(7, details("8", "Aare", way), TOLERANCE);

        assertEquals(1, route.lines().size());
        assertEquals(2, route.lines().getFirst().size());
    }

    @Test
    void roundsToFiveDecimals() {
        Route route = WaymarkedRouteMapper.route(7, details("8", "Aare",
                new double[][] {{828000.123, 5933000.456}, {829000.789, 5934000.321}}), TOLERANCE);

        for (double[] point : route.lines().getFirst()) {
            for (double value : point) {
                assertEquals(Math.round(value * 1e5) / 1e5, value, 0);
            }
        }
    }

    @Test
    void keepsAJunctionInTheMiddleOfAWay() {
        double[] junction = {829000, 5933003};
        double[][] main = {{828000, 5933000}, {828500, 5933004}, junction, {829500, 5933002}, {830000, 5933000}};
        double[] branchEnd = {829000, 5934000};

        Route route = WaymarkedRouteMapper.route(7, details("8", "Aare", main, new double[][] {junction, branchEnd}),
                TOLERANCE);

        double[] junctionLonLat = WebMercator.toLonLat(junction[0], junction[1]);
        double[] branchEndLonLat = WebMercator.toLonLat(branchEnd[0], branchEnd[1]);
        List<double[]> branch = route.lines().stream()
                .filter(line -> line.stream().anyMatch(p -> metres(p, branchEndLonLat) < 1)).findFirst().orElseThrow();
        assertTrue(metres(branch.getFirst(), junctionLonLat) < 1 || metres(branch.getLast(), junctionLonLat) < 1);
        assertTrue(route.lines().stream().filter(line -> line != branch).flatMap(List::stream)
                .anyMatch(p -> metres(p, junctionLonLat) < 1), "main line lost the junction");
    }

    @Test
    void namesARouteWithoutNameAfterItsRef() {
        double[][] way = {{828000, 5933000}, {829000, 5934000}};

        assertEquals("8", WaymarkedRouteMapper.route(7, details("8", null, way), TOLERANCE).name());
        assertEquals("relation/7", WaymarkedRouteMapper.route(7, details(null, null, way), TOLERANCE).name());
        assertEquals("8", WaymarkedRouteMapper.summaries(new WaymarkedList(List.of(
                new WaymarkedList.Result("relation", 3, "8", null, "NAT")))).getFirst().name());
        assertEquals("relation/3", WaymarkedRouteMapper.summaries(new WaymarkedList(List.of(
                new WaymarkedList.Result("relation", 3, null, " ", "NAT")))).getFirst().name());
    }

    private static WaymarkedList.Result result(String type, long id, String group) {
        return new WaymarkedList.Result(type, id, "R" + id, "Route " + id, group);
    }

    /** Builds a details answer whose main part is one linear piece with the given ways. */
    private static JsonNode details(String ref, String name, double[][]... ways) {
        ObjectNode root = JSON.createObjectNode().put("type", "relation").put("ref", ref).put("name", name)
                .put("group", "NAT");
        ArrayNode wayNodes = root.putObject("route").put("route_type", "route").putArray("main").addObject()
                .put("route_type", "linear").putArray("ways");
        for (double[][] way : ways) {
            ArrayNode coordinates = wayNodes.addObject().put("route_type", "base").putObject("geometry")
                    .put("type", "LineString").putArray("coordinates");
            for (double[] point : way) {
                coordinates.addArray().add(point[0]).add(point[1]);
            }
        }
        return root;
    }

    private static JsonNode fixture() {
        return JSON.readTree(WaymarkedRouteMapperTest.class.getResourceAsStream("/waymarked/details-small.json"));
    }

    private static List<double[]> wayEnds(JsonNode node) {
        List<double[]> ends = new ArrayList<>();
        if ("base".equals(node.path("route_type").asString())) {
            JsonNode coordinates = node.path("geometry").path("coordinates");
            for (JsonNode point : List.of(coordinates.get(0), coordinates.get(coordinates.size() - 1))) {
                ends.add(new double[] {point.get(0).asDouble(), point.get(1).asDouble()});
            }
        }
        node.forEach(child -> ends.addAll(wayEnds(child)));
        return ends;
    }

    private static List<Double> lonLat(double[] mercator) {
        double[] lonLat = WebMercator.toLonLat(mercator[0], mercator[1]);
        return List.of(Math.round(lonLat[0] * 1e5) / 1e5, Math.round(lonLat[1] * 1e5) / 1e5);
    }

    private static List<List<Double>> asLists(List<double[]> line) {
        return line.stream().map(p -> List.of(p[0], p[1])).toList();
    }

    /** Approximate ground distance in metres between two nearby lon/lat points. */
    private static double metres(double[] p, double[] q) {
        double dx = (p[0] - q[0]) * 111_320 * Math.cos(Math.toRadians(q[1]));
        double dy = (p[1] - q[1]) * 110_540;
        return Math.hypot(dx, dy);
    }

    @Test
    void nonFiniteCoordinatesBecomeUnavailable() {
        assertThrows(RouteServiceUnavailableException.class,
                () -> WaymarkedRouteMapper.route(1, twoPointRoute(Double.NaN, 5933000.0, 829000.0, 5933000.0), TOLERANCE));
    }

    private static JsonNode twoPointRoute(double x1, double y1, double x2, double y2) {
        ObjectNode way = JSON.createObjectNode().put("route_type", "base");
        ArrayNode points = way.putObject("geometry").putArray("coordinates");
        points.addArray().add(x1).add(y1);
        points.addArray().add(x2).add(y2);
        ObjectNode details = JSON.createObjectNode();
        details.putObject("route").putArray("main").add(way);
        return details;
    }
}
