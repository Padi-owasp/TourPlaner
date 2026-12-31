package ch.tourplaner.waycalc.brouter;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ch.tourplaner.geo.Coordinates;
import ch.tourplaner.throttle.RequestThrottle;
import ch.tourplaner.waycalc.BikeRouterContract;
import ch.tourplaner.waycalc.domain.BikeRouter;
import ch.tourplaner.waycalc.domain.BikeRouterUnavailableException;
import ch.tourplaner.waycalc.domain.RoutingResult;
import jakarta.ws.rs.ProcessingException;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.Response;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;

/** Unit tests for {@link BRouterBikeRouter}. */
class BRouterBikeRouterTest extends BikeRouterContract {

    private static final String WAY = """
            {"features":[{"geometry":{"type":"LineString","coordinates":[[7.4474,46.948,540],[7.5,46.93,520]]}}]}""";

    private final List<String> asked = new ArrayList<>();
    private final List<Duration> waits = new ArrayList<>();

    /** Creates a router whose service gives the answers in order, the last one again and again. */
    @SafeVarargs
    private BikeRouter router(Supplier<String>... answers) {
        BRouterClient client = (lonlats, profile, alternative, format) -> {
            asked.add(lonlats);
            return answers[Math.min(asked.size(), answers.length) - 1].get();
        };
        RequestThrottle unthrottled = new RequestThrottle(Duration.ZERO, () -> 0, nanos -> { }, IllegalStateException::new);
        return new BRouterBikeRouter(client, "trekking", unthrottled, nanos -> waits.add(Duration.ofNanos(nanos)), 4,
                Duration.ofSeconds(2));
    }

    private static Supplier<String> way() {
        return () -> WAY;
    }

    private static Supplier<String> error(int status, String text) {
        return () -> {
            throw new WebApplicationException(Response.status(status).entity(text).build());
        };
    }

    private static Supplier<String> busy() {
        return error(400, "operation killed by thread-priority-watchdog after 0 seconds");
    }

    private static Supplier<String> noWay() {
        return error(400, "target island detected for section 0");
    }

    @Override
    protected BikeRouter routerFindingAWay() {
        return router(way());
    }

    @Override
    protected BikeRouter routerWithoutAWay() {
        return router(noWay());
    }

    @Override
    protected BikeRouter routerWithBusyService() {
        return router(busy());
    }

    @Test
    void triesAgainWhenTheServerIsBusy() {
        RoutingResult result = router(busy(), busy(), way()).route(FROM, TO);

        assertInstanceOf(RoutingResult.Path.class, result);
        assertEquals(3, asked.size());
        assertEquals(List.of(Duration.ofSeconds(2), Duration.ofSeconds(4)), waits);
    }

    @Test
    void triesAgainAfterATimeout() {
        Supplier<String> timeout = () -> {
            throw new ProcessingException("timeout");
        };

        assertInstanceOf(RoutingResult.Path.class, router(timeout, way()).route(FROM, TO));
    }

    @Test
    void givesUpAfterFourAttempts() {
        BikeRouter router = router(busy());

        assertThrows(BikeRouterUnavailableException.class, () -> router.route(FROM, TO));

        assertEquals(4, asked.size());
        assertEquals(List.of(Duration.ofSeconds(2), Duration.ofSeconds(4), Duration.ofSeconds(8)), waits);
    }

    @Test
    void doesNotTryAgainWithoutAPath() {
        router(noWay()).route(FROM, TO);

        assertEquals(1, asked.size());
    }

    @Test
    void asksInLongitudeLatitudeOrder() {
        Locale before = Locale.getDefault();
        Locale.setDefault(Locale.GERMANY);
        try {
            router(way()).route(FROM, TO);
        } finally {
            Locale.setDefault(before);
        }

        assertEquals(List.of("7.4474,46.948|7.5,46.93"), asked);
    }

    @Test
    void writesTinyCoordinatesWithoutExponent() {
        router(way()).route(new Coordinates(51.4779, 0.0005), TO);

        assertEquals(List.of("0.0005,51.4779|7.5,46.93"), asked);
    }
}
