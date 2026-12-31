package ch.tourplaner.waycalc.brouter;

import ch.tourplaner.geo.Coordinates;
import ch.tourplaner.throttle.RequestThrottle;
import ch.tourplaner.waycalc.domain.BikeRouter;
import ch.tourplaner.waycalc.domain.BikeRouterUnavailableException;
import ch.tourplaner.waycalc.domain.RoutingResult;
import io.quarkus.cache.CacheResult;
import io.smallrye.common.annotation.Identifier;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.ProcessingException;
import jakarta.ws.rs.WebApplicationException;
import java.math.BigDecimal;
import java.time.Duration;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.eclipse.microprofile.rest.client.inject.RestClient;
import org.jboss.logging.Logger;

/**
 * {@link BikeRouter} backed by a BRouter server. Calls are spaced by a {@link RequestThrottle} and answers are
 * cached to keep the load on the public server low. That server drops requests while it is busy; whether to
 * ask again is left to the caller, who knows if the way is still needed.
 */
@ApplicationScoped
@Identifier("brouter")
public class BRouterBikeRouter implements BikeRouter {

    private static final Duration CALL_INTERVAL = Duration.ofSeconds(1);
    private static final Logger LOG = Logger.getLogger(BRouterBikeRouter.class);

    private final BRouterClient client;
    private final String profile;
    private final RequestThrottle throttle;

    /**
     * Creates the router with the production throttle of one call per second.
     *
     * @param client   REST client of BRouter
     * @param profile  BRouter's rules that rate the roads
     */
    @Inject
    BRouterBikeRouter(@RestClient BRouterClient client,
            @ConfigProperty(name = "tourplaner.routing.brouter.profile") String profile) {
        this(client, profile, RequestThrottle.every(CALL_INTERVAL,
                e -> new BikeRouterUnavailableException("Interrupted while waiting for BRouter", e)));
    }

    /**
     * Creates the router with a given throttle.
     *
     * @param client   REST client of BRouter
     * @param profile  BRouter's rules that rate the roads
     * @param throttle spaces the calls to BRouter
     */
    BRouterBikeRouter(BRouterClient client, String profile, RequestThrottle throttle) {
        this.client = client;
        this.profile = profile;
        this.throttle = throttle;
    }

    /**
     * Asks BRouter for a way.
     *
     * @param from where the way starts
     * @param to   where the way ends
     * @return the way, or that there is none
     * @throws BikeRouterUnavailableException if BRouter is busy or cannot be reached
     */
    @Override
    @CacheResult(cacheName = "ways")
    public RoutingResult route(Coordinates from, Coordinates to) {
        String lonlats = lonLat(from) + "|" + lonLat(to);
        try {
            return BRouterMapper.path(throttle.run(() -> client.route(lonlats, profile, 0, "geojson")));
        } catch (WebApplicationException e) {
            String error = errorText(e);
            if (BRouterMapper.isPermanent(error)) {
                return new RoutingResult.NoPath();
            }
            LOG.infof("BRouter is unavailable: %s", error.strip());
            throw new BikeRouterUnavailableException("BRouter answered: " + error.strip(), e);
        } catch (ProcessingException e) {
            LOG.infof("BRouter cannot be reached: %s", e.getMessage());
            throw new BikeRouterUnavailableException("BRouter cannot be reached", e);
        }
    }

    private static String errorText(WebApplicationException e) {
        try {
            return e.getResponse().readEntity(String.class);
        } catch (ProcessingException | IllegalStateException unreadable) {
            return "status " + e.getResponse().getStatus();
        }
    }

    private static String lonLat(Coordinates point) {
        return plain(point.longitude()) + "," + plain(point.latitude());
    }

    private static String plain(double degrees) {
        return BigDecimal.valueOf(degrees).stripTrailingZeros().toPlainString();
    }
}
