package ch.tourplaner.place.nominatim;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ch.tourplaner.place.domain.Coordinates;
import ch.tourplaner.place.domain.GeocoderUnavailableException;
import ch.tourplaner.place.domain.Place;
import ch.tourplaner.throttle.RequestThrottle;
import jakarta.ws.rs.ProcessingException;
import jakarta.ws.rs.WebApplicationException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;

/** Unit tests for {@link NominatimGeocoder}. */
class NominatimGeocoderTest {

    private static final NominatimResult BERN = new NominatimResult(
            "Bern", "Bern, Switzerland", "city", "46.9", "7.4", Map.of("country", "Switzerland"), null);

    private static final NominatimResult THUN = new NominatimResult(
            "Thun", "Thun, Bern, Switzerland", "city", "46.7579", "7.628", Map.of("state", "Bern", "country", "Switzerland"), null);

    private final List<String> requests = new ArrayList<>();
    private final List<Long> sleeps = new ArrayList<>();
    private final List<Integer> sleepsAtCall = new ArrayList<>();
    private final AtomicLong clock = new AtomicLong();

    private NominatimGeocoder geocoderAnswering(List<NominatimResult> results) {
        return geocoder((FakeClient.SearchCall) (q, format, limit, details, language, viewbox, bounded) -> {
            sleepsAtCall.add(sleeps.size());
            requests.add(String.join("|", q, format, String.valueOf(limit), String.valueOf(details), language,
                    viewbox, String.valueOf(bounded)));
            return results;
        });
    }

    /** Client fake whose search and reverse calls are the given functions. */
    private record FakeClient(SearchCall searcher, ReverseCall reverser) implements NominatimClient {

        /** A stand-in for {@link NominatimClient#search}. */
        @FunctionalInterface
        interface SearchCall {
            List<NominatimResult> call(String q, String format, int limit, int details, String language,
                    String viewbox, int bounded);
        }

        /** A stand-in for {@link NominatimClient#reverse}. */
        @FunctionalInterface
        interface ReverseCall {
            NominatimResult call(double lat, double lon, String format, int zoom, int details, String language);
        }

        @Override
        public List<NominatimResult> search(String q, String format, int limit, int addressdetails,
                String acceptLanguage, String viewbox, int bounded) {
            return searcher.call(q, format, limit, addressdetails, acceptLanguage, viewbox, bounded);
        }

        @Override
        public NominatimResult reverse(double lat, double lon, String format, int zoom, int addressdetails,
                String acceptLanguage) {
            return reverser.call(lat, lon, format, zoom, addressdetails, acceptLanguage);
        }
    }

    private NominatimGeocoder geocoder(FakeClient.SearchCall searcher) {
        return geocoder(new FakeClient(searcher, (lat, lon, f, z, d, l) -> {
            throw new AssertionError("unexpected reverse call");
        }));
    }

    private NominatimGeocoder geocoderReversing(FakeClient.ReverseCall reverser) {
        return geocoder(new FakeClient((q, f, l, d, a, v, b) -> {
            throw new AssertionError("unexpected search call");
        }, reverser));
    }

    private NominatimGeocoder geocoder(NominatimClient client) {
        RequestThrottle throttle = new RequestThrottle(Duration.ofSeconds(1), clock::get, sleeps::add,
                e -> new GeocoderUnavailableException("interrupted", e));
        return new NominatimGeocoder(client, throttle);
    }

    @Test
    void mapsResultsToPlaces() {
        List<Place> places = geocoderAnswering(List.of(BERN)).search("bern");

        assertEquals(List.of(new Place("Bern", "City", "Switzerland", 46.9, 7.4)), places);
    }

    @Test
    void sendsPolicyConformRequest() {
        geocoderAnswering(List.of()).search("bern");

        assertEquals(List.of("bern|jsonv2|5|1|en|-25,72,60,34|1"), requests);
    }

    @Test
    void processingExceptionIsUnavailable() {
        NominatimGeocoder geocoder = geocoder((FakeClient.SearchCall) (q, f, l, d, a, v, b) -> {
            throw new ProcessingException("timeout");
        });

        assertThrows(GeocoderUnavailableException.class, () -> geocoder.search("bern"));
    }

    @Test
    void webApplicationExceptionIsUnavailable() {
        NominatimGeocoder geocoder = geocoder((FakeClient.SearchCall) (q, f, l, d, a, v, b) -> {
            throw new WebApplicationException(500);
        });

        assertThrows(GeocoderUnavailableException.class, () -> geocoder.search("bern"));
    }

    @Test
    void malformedResultIsUnavailable() {
        NominatimResult withoutLatitude = new NominatimResult("X", "X", "city", null, "7.4", null, null);

        assertThrows(GeocoderUnavailableException.class,
                () -> geocoderAnswering(List.of(withoutLatitude)).search("x"));
    }

    @Test
    void callHappensInsideTheThrottle() {
        NominatimGeocoder geocoder = geocoderAnswering(List.of());

        geocoder.search("bern");
        geocoder.search("thun");

        assertEquals(List.of(0, 1), sleepsAtCall);
        assertEquals(List.of(Duration.ofSeconds(1).toNanos()), sleeps);
    }

    @Test
    void reverseSendsPolicyParameters() {
        List<String> sent = new ArrayList<>();
        NominatimGeocoder geocoder = geocoderReversing((lat, lon, format, zoom, details, language) -> {
            sent.add(String.join("|", String.valueOf(lat), String.valueOf(lon), format, String.valueOf(zoom),
                    String.valueOf(details), language));
            return THUN;
        });

        Optional<Place> place = geocoder.reverse(new Coordinates(46.758, 7.628));

        assertEquals(List.of("46.758|7.628|jsonv2|13|1|en"), sent);
        assertEquals(Optional.of(new Place("Thun", "City", "Bern, Switzerland", 46.7579, 7.628)), place);
    }

    @Test
    void reverseMapsErrorAnswerToEmpty() {
        NominatimResult none = new NominatimResult(null, null, null, null, null, null, "Unable to geocode");

        assertEquals(Optional.empty(),
                geocoderReversing((lat, lon, f, z, d, l) -> none).reverse(new Coordinates(46.9, 7.1)));
    }

    @Test
    void reverseFailureIsUnavailable() {
        NominatimGeocoder geocoder = geocoderReversing((lat, lon, f, z, d, l) -> {
            throw new WebApplicationException(500);
        });

        assertThrows(GeocoderUnavailableException.class, () -> geocoder.reverse(new Coordinates(1, 1)));
    }

    @Test
    void reverseSharesTheThrottleWithSearch() {
        NominatimGeocoder geocoder = geocoder(new FakeClient(
                (q, f, l, d, a, v, b) -> List.of(), (lat, lon, f, z, d, l) -> THUN));

        geocoder.search("bern");
        geocoder.reverse(new Coordinates(46.758, 7.628));

        assertEquals(List.of(Duration.ofSeconds(1).toNanos()), sleeps);
    }

    @Test
    void reverseMalformedAnswerIsUnavailable() {
        NominatimResult withoutLatitude = new NominatimResult("X", "X", "city", null, "7.4", null, null);
        NominatimGeocoder geocoder = geocoderReversing((lat, lon, f, z, d, l) -> withoutLatitude);

        assertThrows(GeocoderUnavailableException.class, () -> geocoder.reverse(new Coordinates(1, 1)));
    }

    @Test
    void reverseProcessingExceptionIsUnavailable() {
        NominatimGeocoder geocoder = geocoderReversing((lat, lon, f, z, d, l) -> {
            throw new ProcessingException("timeout");
        });

        assertThrows(GeocoderUnavailableException.class, () -> geocoder.reverse(new Coordinates(1, 1)));
    }
}
