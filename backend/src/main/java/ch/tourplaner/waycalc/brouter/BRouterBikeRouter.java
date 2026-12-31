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
 * {@link BikeRouter} backed by a BRouter server. The public server drops requests while it is busy, so a
 * failed call is repeated a few times with growing waits. Calls are spaced by a {@link RequestThrottle}
 * and answers are cached to keep the load on the server low.
 */
@ApplicationScoped
@Identifier("brouter")
public class BRouterBikeRouter implements BikeRouter {

    private static final Duration CALL_INTERVAL = Duration.ofSeconds(1);
    private static final Logger LOG = Logger.getLogger(BRouterBikeRouter.class);

    private final BRouterClient client;
    private final String profile;
    private final RequestThrottle throttle;
    private final RequestThrottle.Sleeper sleeper;
    private final int attempts;
    private final Duration firstRetryDelay;

    /**
     * Creates the router with the production throttle of one call per second.
     *
     * @param client          REST client of BRouter
     * @param profile         BRouter's rules that rate the roads
     * @param attempts        how often a call is made at most
     * @param firstRetryDelay wait before the second attempt; doubles with each further one
     */
    @Inject
    BRouterBikeRouter(@RestClient BRouterClient client,
            @ConfigProperty(name = "tourplaner.routing.brouter.profile") String profile,
            @ConfigProperty(name = "tourplaner.routing.brouter.attempts") int attempts,
            @ConfigProperty(name = "tourplaner.routing.brouter.first-retry-delay") Duration firstRetryDelay) {
        this(client, profile, RequestThrottle.every(CALL_INTERVAL, BRouterBikeRouter::interrupted),
                nanos -> Thread.sleep(Duration.ofNanos(nanos)), attempts, firstRetryDelay);
    }

    /**
     * Creates the router with a given throttle and way to wait.
     *
     * @param client          REST client of BRouter
     * @param profile         BRouter's rules that rate the roads
     * @param throttle        spaces the calls to BRouter
     * @param sleeper         used to wait between attempts
     * @param attempts        how often a call is made at most
     * @param firstRetryDelay wait before the second attempt; doubles with each further one
     */
    BRouterBikeRouter(BRouterClient client, String profile, RequestThrottle throttle, RequestThrottle.Sleeper sleeper,
            int attempts, Duration firstRetryDelay) {
        this.client = client;
        this.profile = profile;
        this.throttle = throttle;
        this.sleeper = sleeper;
        this.attempts = attempts;
        this.firstRetryDelay = firstRetryDelay;
    }

    /**
     * Asks BRouter for a way, repeatedly if it is busy.
     *
     * @param from where the way starts
     * @param to   where the way ends
     * @return the way, or that there is none
     * @throws BikeRouterUnavailableException if no attempt was answered
     */
    @Override
    @CacheResult(cacheName = "ways")
    public RoutingResult route(Coordinates from, Coordinates to) {
        Duration delay = firstRetryDelay;
        for (int attempt = 1; ; attempt++) {
            try {
                return ask(from, to);
            } catch (BikeRouterUnavailableException e) {
                LOG.infof("BRouter attempt %d of %d failed: %s", attempt, attempts, e.getMessage());
                if (attempt >= attempts) {
                    throw e;
                }
            }
            sleep(delay);
            delay = delay.multipliedBy(2);
        }
    }

    private RoutingResult ask(Coordinates from, Coordinates to) {
        String lonlats = lonLat(from) + "|" + lonLat(to);
        try {
            return BRouterMapper.path(throttle.run(() -> client.route(lonlats, profile, 0, "geojson")));
        } catch (WebApplicationException e) {
            String error = errorText(e);
            if (BRouterMapper.isPermanent(error)) {
                return new RoutingResult.NoPath();
            }
            throw new BikeRouterUnavailableException("BRouter answered: " + error.strip(), e);
        } catch (ProcessingException e) {
            throw new BikeRouterUnavailableException("BRouter cannot be reached", e);
        }
    }

    private void sleep(Duration delay) {
        try {
            sleeper.sleepNanos(delay.toNanos());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw interrupted(e);
        }
    }

    private static BikeRouterUnavailableException interrupted(InterruptedException e) {
        return new BikeRouterUnavailableException("Interrupted while waiting for BRouter", e);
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
