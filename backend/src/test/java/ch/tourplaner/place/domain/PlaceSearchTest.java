package ch.tourplaner.place.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ch.tourplaner.geo.Coordinates;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

/** Unit tests for {@link PlaceSearch}. */
class PlaceSearchTest {

    private final List<String> received = new ArrayList<>();
    private final List<Coordinates> reversed = new ArrayList<>();

    /** Geocoder fake answering searches and reverse lookups with the given functions. */
    private record FakeGeocoder(
            Function<String, List<Place>> searcher,
            Function<Coordinates, Optional<Place>> reverser) implements Geocoder {

        static FakeGeocoder searching(Function<String, List<Place>> searcher) {
            return new FakeGeocoder(searcher, c -> Optional.empty());
        }

        static FakeGeocoder reversing(Function<Coordinates, Optional<Place>> reverser) {
            return new FakeGeocoder(q -> List.of(), reverser);
        }

        @Override
        public List<Place> search(String normalizedQuery) {
            return searcher.apply(normalizedQuery);
        }

        @Override
        public Optional<Place> reverse(Coordinates rounded) {
            return reverser.apply(rounded);
        }
    }

    private static Place place(int i) {
        return new Place("Place " + i, "city", "Area", 46.0 + i, 7.0 + i);
    }

    @Test
    void normalizesQueryBeforeSearching() {
        PlaceSearch search = new PlaceSearch(FakeGeocoder.searching(q -> {
            received.add(q);
            return List.of();
        }));

        search.find("  Bern   Bümpliz ");

        assertEquals(List.of("bern bümpliz"), received);
    }

    @Test
    void rejectsBlankQueryWithoutSearching() {
        PlaceSearch search = new PlaceSearch(FakeGeocoder.searching(q -> {
            received.add(q);
            return List.of();
        }));

        assertThrows(InvalidPlaceQueryException.class, () -> search.find("   "));
        assertThrows(InvalidPlaceQueryException.class, () -> search.find(null));
        assertTrue(received.isEmpty());
    }

    @Test
    void returnsAtMostFiveResults() {
        List<Place> seven = IntStream.range(0, 7).mapToObj(PlaceSearchTest::place).toList();
        PlaceSearch search = new PlaceSearch(FakeGeocoder.searching(q -> seven));

        assertEquals(seven.subList(0, 5), search.find("bern"));
    }

    @Test
    void passesUnavailabilityOn() {
        PlaceSearch search = new PlaceSearch(FakeGeocoder.searching(q -> {
            throw new GeocoderUnavailableException("down", null);
        }));

        assertThrows(GeocoderUnavailableException.class, () -> search.find("bern"));
    }

    @Test
    void atPassesRoundedCoordinates() {
        Place thun = place(1);
        PlaceSearch search = new PlaceSearch(FakeGeocoder.reversing(c -> {
            reversed.add(c);
            return Optional.of(thun);
        }));

        assertEquals(Optional.of(thun), search.at("46.68634", "7.66175"));
        search.at("46.686", "7.6615");
        assertEquals(List.of(new Coordinates(46.686, 7.662), new Coordinates(46.686, 7.662)), reversed);
    }

    @Test
    void atRejectsInvalidInputWithoutLookup() {
        PlaceSearch search = new PlaceSearch(FakeGeocoder.reversing(c -> {
            reversed.add(c);
            return Optional.empty();
        }));

        assertThrows(InvalidPlaceQueryException.class, () -> search.at("abc", "7"));
        assertThrows(InvalidPlaceQueryException.class, () -> search.at("95", "7"));
        assertThrows(InvalidPlaceQueryException.class, () -> search.at("46", null));
        assertTrue(reversed.isEmpty());
    }

    @Test
    void atReturnsEmptyWhenNothingNear() {
        PlaceSearch search = new PlaceSearch(FakeGeocoder.reversing(c -> Optional.empty()));

        assertEquals(Optional.empty(), search.at("46.9", "7.1"));
    }

    @Test
    void atPassesUnavailabilityOn() {
        PlaceSearch search = new PlaceSearch(FakeGeocoder.reversing(c -> {
            throw new GeocoderUnavailableException("down", null);
        }));

        assertThrows(GeocoderUnavailableException.class, () -> search.at("46.9", "7.1"));
    }
}
