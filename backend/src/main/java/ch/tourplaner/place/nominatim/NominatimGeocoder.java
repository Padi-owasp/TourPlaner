package ch.tourplaner.place.nominatim;

import ch.tourplaner.place.domain.Coordinates;
import ch.tourplaner.place.domain.Geocoder;
import ch.tourplaner.place.domain.GeocoderUnavailableException;
import ch.tourplaner.place.domain.Place;
import ch.tourplaner.throttle.RequestThrottle;
import io.quarkus.cache.CacheResult;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.ProcessingException;
import jakarta.ws.rs.WebApplicationException;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.function.Supplier;
import org.eclipse.microprofile.rest.client.inject.RestClient;
import org.jboss.logging.Logger;

/**
 * {@link Geocoder} backed by the public Nominatim service. Answers are cached per normalized query or rounded position;
 * calls to Nominatim are spaced by a {@link RequestThrottle}, as its usage policy demands.
 */
@ApplicationScoped
public class NominatimGeocoder implements Geocoder {

    private static final String FORMAT = "jsonv2";
    private static final String LANGUAGE = "en";
    /** Nominatim zoom level 13: villages and suburbs. */
    private static final int REVERSE_ZOOM = 13;
    /** Europe: west, north, east, south. */
    private static final String VIEWBOX = "-25,72,60,34";

    private static final Logger LOG = Logger.getLogger(NominatimGeocoder.class);

    private final NominatimClient client;
    private final RequestThrottle throttle;

    /**
     * Creates the geocoder with the production throttle of one request per second.
     *
     * @param client REST client of Nominatim
     */
    @Inject
    NominatimGeocoder(@RestClient NominatimClient client) {
        this(client, RequestThrottle.every(Duration.ofSeconds(1),
                e -> new GeocoderUnavailableException("Interrupted while waiting for the place search", e)));
    }

    /**
     * Creates the geocoder with a given throttle.
     *
     * @param client   REST client of Nominatim
     * @param throttle spaces the calls to Nominatim
     */
    NominatimGeocoder(NominatimClient client, RequestThrottle throttle) {
        this.client = client;
        this.throttle = throttle;
    }

    /**
     * Asks Nominatim for places in Europe matching the query.
     *
     * @param normalizedQuery query as produced by {@code PlaceSearch.normalize}
     * @return matching places, best match first
     * @throws GeocoderUnavailableException if Nominatim fails, times out or answers nonsense
     */
    @Override
    @CacheResult(cacheName = "places")
    public List<Place> search(String normalizedQuery) {
        return translatingFailures(() -> throttle.run(() -> client.search(normalizedQuery, FORMAT, 5, 1, LANGUAGE, VIEWBOX, 1))
                .stream().map(NominatimPlaceMapper::toPlace).toList());
    }

    /**
     * Asks Nominatim for the place nearest to a position.
     *
     * @param rounded position to look up, rounded so nearby lookups share one cached answer
     * @return the nearest place, empty if Nominatim knows none
     * @throws GeocoderUnavailableException if Nominatim fails, times out or answers nonsense
     */
    @Override
    @CacheResult(cacheName = "reverse-places")
    public Optional<Place> reverse(Coordinates rounded) {
        return translatingFailures(() -> {
            NominatimResult result = throttle.run(() -> client.reverse(
                    rounded.latitude(), rounded.longitude(), FORMAT, REVERSE_ZOOM, 1, LANGUAGE));
            return result.error() == null ? Optional.of(NominatimPlaceMapper.toPlace(result)) : Optional.empty();
        });
    }

    private static <T> T translatingFailures(Supplier<T> call) {
        try {
            return call.get();
        } catch (ProcessingException | WebApplicationException | MalformedNominatimResultException e) {
            LOG.warn("Nominatim cannot answer", e);
            throw new GeocoderUnavailableException("Nominatim cannot answer", e);
        }
    }
}
