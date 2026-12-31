package ch.tourplaner.route.waymarked;

import ch.tourplaner.geo.WebMercator;
import ch.tourplaner.route.domain.BoundingBox;
import ch.tourplaner.route.domain.Route;
import ch.tourplaner.route.domain.RouteCatalog;
import ch.tourplaner.route.domain.RouteServiceUnavailableException;
import ch.tourplaner.route.domain.RouteSummary;
import ch.tourplaner.throttle.RequestThrottle;
import io.quarkus.cache.CacheResult;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.ProcessingException;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.Response;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.function.Supplier;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.eclipse.microprofile.rest.client.inject.RestClient;
import org.jboss.logging.Logger;
import tools.jackson.core.JacksonException;

/**
 * {@link RouteCatalog} backed by the public Waymarked Trails cycling API. Route lines are cached per relation;
 * calls to Waymarked Trails are spaced by a {@link RequestThrottle} to keep the load on the service low.
 */
@ApplicationScoped
public class WaymarkedRouteCatalog implements RouteCatalog {

    private static final int LIST_LIMIT = 50;
    private static final Duration CALL_INTERVAL = Duration.ofMillis(250);

    private static final Logger LOG = Logger.getLogger(WaymarkedRouteCatalog.class);

    private final WaymarkedClient client;
    private final double toleranceMetres;
    private final RequestThrottle throttle;

    /**
     * Creates the catalog with the production throttle of one call per 250 ms.
     *
     * @param client          REST client of Waymarked Trails
     * @param toleranceMetres maximum deviation of simplified route lines, in Web Mercator metres
     */
    @Inject
    WaymarkedRouteCatalog(@RestClient WaymarkedClient client,
            @ConfigProperty(name = "tourplaner.routes.simplify-tolerance", defaultValue = "10") double toleranceMetres) {
        this(client, toleranceMetres, RequestThrottle.every(CALL_INTERVAL,
                e -> new RouteServiceUnavailableException("Interrupted while waiting for the route service", e)));
    }

    /**
     * Creates the catalog with a given throttle.
     *
     * @param client          REST client of Waymarked Trails
     * @param toleranceMetres maximum deviation of simplified route lines, in Web Mercator metres
     * @param throttle        spaces the calls to Waymarked Trails
     */
    WaymarkedRouteCatalog(WaymarkedClient client, double toleranceMetres, RequestThrottle throttle) {
        this.client = client;
        this.toleranceMetres = toleranceMetres;
        this.throttle = throttle;
    }

    /**
     * Asks Waymarked Trails for the routes in an area.
     *
     * @param box area to search
     * @return up to 50 routes, in no particular order
     * @throws RouteServiceUnavailableException if Waymarked Trails fails, times out or answers nonsense
     */
    @Override
    public List<RouteSummary> within(BoundingBox box) {
        double[] southWest = WebMercator.fromLonLat(box.west(), box.south());
        double[] northEast = WebMercator.fromLonLat(box.east(), box.north());
        String bbox = String.format(Locale.ROOT, "%.2f,%.2f,%.2f,%.2f",
                southWest[0], southWest[1], northEast[0], northEast[1]);
        return translatingFailures(() -> WaymarkedRouteMapper.summaries(throttle.run(() -> client.byArea(bbox, LIST_LIMIT))));
    }

    /**
     * Fetches a route with its simplified lines from Waymarked Trails.
     *
     * @param relationId OpenStreetMap relation id of the route
     * @return the route; empty if Waymarked Trails does not know it
     * @throws RouteServiceUnavailableException if Waymarked Trails fails, times out or answers nonsense
     */
    @Override
    @CacheResult(cacheName = "routes")
    public Optional<Route> route(long relationId) {
        return translatingFailures(() -> {
            try {
                return Optional.of(WaymarkedRouteMapper.route(
                        relationId, throttle.run(() -> client.details(relationId)), toleranceMetres));
            } catch (WebApplicationException e) {
                if (e.getResponse() != null && e.getResponse().getStatus() == Response.Status.NOT_FOUND.getStatusCode()) {
                    return Optional.empty();
                }
                throw e;
            }
        });
    }

    private static <T> T translatingFailures(Supplier<T> call) {
        try {
            return call.get();
        } catch (ProcessingException | WebApplicationException | JacksonException e) {
            LOG.warn("Waymarked Trails cannot answer", e);
            throw new RouteServiceUnavailableException("Waymarked Trails cannot answer", e);
        }
    }
}
