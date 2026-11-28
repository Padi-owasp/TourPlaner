package ch.tourplaner.place.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

/** Unit tests for {@link PlaceSearch}. */
class PlaceSearchTest {

    private final List<String> received = new ArrayList<>();

    private static Place place(int i) {
        return new Place("Place " + i, "city", "Area", 46.0 + i, 7.0 + i);
    }

    @Test
    void normalizesQueryBeforeSearching() {
        PlaceSearch search = new PlaceSearch(q -> {
            received.add(q);
            return List.of();
        });

        search.find("  Bern   Bümpliz ");

        assertEquals(List.of("bern bümpliz"), received);
    }

    @Test
    void rejectsBlankQueryWithoutSearching() {
        PlaceSearch search = new PlaceSearch(q -> {
            received.add(q);
            return List.of();
        });

        assertThrows(InvalidPlaceQueryException.class, () -> search.find("   "));
        assertThrows(InvalidPlaceQueryException.class, () -> search.find(null));
        assertTrue(received.isEmpty());
    }

    @Test
    void returnsAtMostFiveResults() {
        List<Place> seven = IntStream.range(0, 7).mapToObj(PlaceSearchTest::place).toList();
        PlaceSearch search = new PlaceSearch(q -> seven);

        assertEquals(seven.subList(0, 5), search.find("bern"));
    }

    @Test
    void passesUnavailabilityOn() {
        PlaceSearch search = new PlaceSearch(q -> {
            throw new GeocoderUnavailableException("down", null);
        });

        assertThrows(GeocoderUnavailableException.class, () -> search.find("bern"));
    }
}
