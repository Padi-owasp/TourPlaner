package ch.tourplaner.waycalc;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ch.tourplaner.geo.Coordinates;
import ch.tourplaner.waycalc.domain.BikeRouter;
import ch.tourplaner.waycalc.domain.BikeRouterUnavailableException;
import ch.tourplaner.waycalc.domain.RoutingResult;
import java.util.List;
import org.junit.jupiter.api.Test;

/** What every {@link BikeRouter} must do. The test of an adapter extends this class. */
public abstract class BikeRouterContract {

    /** Start of the requested way. */
    protected static final Coordinates FROM = new Coordinates(46.948, 7.4474);
    /** End of the requested way. */
    protected static final Coordinates TO = new Coordinates(46.93, 7.5);

    /**
     * Creates a router whose service answers a way close to {@link #FROM} and {@link #TO}.
     *
     * @return the router
     */
    protected abstract BikeRouter routerFindingAWay();

    /**
     * Creates a router whose service says that no way exists.
     *
     * @return the router
     */
    protected abstract BikeRouter routerWithoutAWay();

    /**
     * Creates a router whose service cannot answer right now.
     *
     * @return the router
     */
    protected abstract BikeRouter routerWithBusyService();

    @Test
    void answersAWayFromStartToEnd() {
        RoutingResult result = routerFindingAWay().route(FROM, TO);

        List<Coordinates> line = assertInstanceOf(RoutingResult.Path.class, result).line();
        assertTrue(line.getFirst().distanceTo(FROM) < 500);
        assertTrue(line.getLast().distanceTo(TO) < 500);
    }

    @Test
    void answersNoPathForAPermanentFailure() {
        assertEquals(new RoutingResult.NoPath(), routerWithoutAWay().route(FROM, TO));
    }

    @Test
    void throwsUnavailableForATemporaryFailure() {
        BikeRouter router = routerWithBusyService();

        assertThrows(BikeRouterUnavailableException.class, () -> router.route(FROM, TO));
    }
}
