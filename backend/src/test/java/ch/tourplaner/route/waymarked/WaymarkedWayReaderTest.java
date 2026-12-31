package ch.tourplaner.route.waymarked;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ch.tourplaner.route.domain.RouteServiceUnavailableException;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.LineString;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Unit tests for {@link WaymarkedWayReader}. */
class WaymarkedWayReaderTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    private static JsonNode way(String geometry) {
        return JSON.readTree("{\"route_type\":\"base\",\"geometry\":" + geometry + "}");
    }

    @Test
    void readsTheWaysOfAllParts() {
        JsonNode tree = JSON.readTree("""
                {"route_type":"route","main":[
                  {"route_type":"base","geometry":{"coordinates":[[0,0],[1,1]]}},
                  {"route_type":"split","forward":[{"route_type":"base","geometry":{"coordinates":[[1,1],[2,0]]}}],
                   "backward":[{"route_type":"base","geometry":{"coordinates":[[1,1],[2,2],[3,3]]}}]}],
                 "appendices":[{"route_type":"base","geometry":{"coordinates":[[9,9],[8,8]]}}]}""");

        assertEquals(List.of(2, 2, 3, 2),
                WaymarkedWayReader.ways(tree).stream().map(LineString::getNumPoints).toList());
    }

    @Test
    void skipsWaysWithFewerThanTwoPoints() {
        assertEquals(List.of(), WaymarkedWayReader.ways(way("{\"coordinates\":[[0,0]]}")));
    }

    @Test
    void rejectsAWayWithoutCoordinates() {
        assertThrows(RouteServiceUnavailableException.class, () -> WaymarkedWayReader.ways(way("{}")));
    }

    @Test
    void rejectsANonFinitePoint() {
        assertThrows(RouteServiceUnavailableException.class,
                () -> WaymarkedWayReader.ways(way("{\"coordinates\":[[0,0],[1e999,0]]}")));
        assertThrows(RouteServiceUnavailableException.class,
                () -> WaymarkedWayReader.ways(way("{\"coordinates\":[[0,0],[\"x\",0]]}")));
    }
}
