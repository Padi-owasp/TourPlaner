package ch.tourplaner.route.waymarked;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ch.tourplaner.geo.WebMercator;
import ch.tourplaner.route.domain.BoundingBox;
import ch.tourplaner.route.domain.RouteServiceUnavailableException;
import ch.tourplaner.throttle.RequestThrottle;
import jakarta.ws.rs.ProcessingException;
import jakarta.ws.rs.WebApplicationException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.function.LongFunction;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Unit tests for {@link WaymarkedRouteCatalog} with a hand-written client fake. */
class WaymarkedRouteCatalogTest {

    private final List<String> listCalls = new ArrayList<>();

    /** Client fake: the list call is recorded and answers nothing, the details call is the given function. */
    private class FakeClient implements WaymarkedClient {

        private final LongFunction<JsonNode> details;

        FakeClient(LongFunction<JsonNode> details) {
            this.details = details;
        }

        @Override
        public WaymarkedList byArea(String bbox, int limit) {
            listCalls.add(bbox + "|" + limit);
            return new WaymarkedList(List.of());
        }

        @Override
        public JsonNode details(long relationId) {
            return details.apply(relationId);
        }
    }

    private static WaymarkedRouteCatalog catalog(WaymarkedClient client) {
        RequestThrottle noWait = new RequestThrottle(Duration.ZERO, () -> 0, nanos -> { },
                e -> new RouteServiceUnavailableException("interrupted", e));
        return new WaymarkedRouteCatalog(client, 10, noWait);
    }

    @Test
    void boxIsSentInMercator() {
        catalog(new FakeClient(id -> null)).within(new BoundingBox(7.0, 46.5, 8.0, 47.5));

        assertEquals(1, listCalls.size());
        String[] call = listCalls.getFirst().split("\\|");
        assertEquals("50", call[1]);
        double[] sent = Arrays.stream(call[0].split(",")).mapToDouble(Double::parseDouble).toArray();
        double[] southWest = WebMercator.fromLonLat(7.0, 46.5);
        double[] northEast = WebMercator.fromLonLat(8.0, 47.5);
        assertArrayEquals(new double[] {southWest[0], southWest[1], northEast[0], northEast[1]}, sent, 0.01);
    }

    @Test
    void failureBecomesUnavailable() {
        WaymarkedClient failingList = new FakeClient(id -> null) {
            @Override
            public WaymarkedList byArea(String bbox, int limit) {
                throw new ProcessingException("timeout");
            }
        };
        BoundingBox box = new BoundingBox(7.0, 46.5, 8.0, 47.5);

        assertThrows(RouteServiceUnavailableException.class, () -> catalog(failingList).within(box));
        assertThrows(RouteServiceUnavailableException.class, () -> catalog(new FakeClient(id -> {
            throw new WebApplicationException(500);
        })).route(1));
        assertThrows(RouteServiceUnavailableException.class,
                () -> catalog(new FakeClient(id -> new ObjectMapper().createObjectNode())).route(1));
    }

    @Test
    void notFoundBecomesEmpty() {
        WaymarkedRouteCatalog catalog = catalog(new FakeClient(id -> {
            throw new WebApplicationException(404);
        }));

        assertEquals(Optional.empty(), catalog.route(1));
    }

    @Test
    void emptyDetailsBodyBecomesUnavailable() {
        assertThrows(RouteServiceUnavailableException.class, () -> catalog(new FakeClient(id -> null)).route(1));
    }
}
