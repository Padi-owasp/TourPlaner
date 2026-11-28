package ch.tourplaner.place.nominatim;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ch.tourplaner.place.domain.GeocoderUnavailableException;
import ch.tourplaner.place.domain.Place;
import jakarta.ws.rs.ProcessingException;
import jakarta.ws.rs.WebApplicationException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;

/** Unit tests for {@link NominatimGeocoder}. */
class NominatimGeocoderTest {

    private static final NominatimResult BERN = new NominatimResult(
            "Bern", "Bern, Switzerland", "city", "46.9", "7.4", Map.of("country", "Switzerland"));

    private final List<String> requests = new ArrayList<>();
    private final List<Long> sleeps = new ArrayList<>();
    private final List<Integer> sleepsAtCall = new ArrayList<>();
    private final AtomicLong clock = new AtomicLong();

    private NominatimGeocoder geocoderAnswering(List<NominatimResult> results) {
        return geocoder((q, format, limit, details, language, viewbox, bounded) -> {
            sleepsAtCall.add(sleeps.size());
            requests.add(String.join("|", q, format, String.valueOf(limit), String.valueOf(details), language,
                    viewbox, String.valueOf(bounded)));
            return results;
        });
    }

    private NominatimGeocoder geocoder(NominatimClient client) {
        RequestThrottle throttle = new RequestThrottle(Duration.ofSeconds(1), clock::get, sleeps::add);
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
        NominatimGeocoder geocoder = geocoder((q, f, l, d, a, v, b) -> {
            throw new ProcessingException("timeout");
        });

        assertThrows(GeocoderUnavailableException.class, () -> geocoder.search("bern"));
    }

    @Test
    void webApplicationExceptionIsUnavailable() {
        NominatimGeocoder geocoder = geocoder((q, f, l, d, a, v, b) -> {
            throw new WebApplicationException(500);
        });

        assertThrows(GeocoderUnavailableException.class, () -> geocoder.search("bern"));
    }

    @Test
    void malformedResultIsUnavailable() {
        NominatimResult withoutLatitude = new NominatimResult("X", "X", "city", null, "7.4", null);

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
}
