package ch.tourplaner.route.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/** Unit tests for {@link RouteFinder}. */
class RouteFinderTest {

    private static final BoundingBox BOX = new BoundingBox(7.0, 46.0, 8.0, 47.0);

    private final List<Long> requested = new ArrayList<>();

    private RouteFinder finderListing(List<RouteSummary> summaries) {
        return new RouteFinder(new RouteCatalog() {
            @Override
            public List<RouteSummary> within(BoundingBox box) {
                return summaries;
            }

            @Override
            public Optional<Route> route(long relationId) {
                requested.add(relationId);
                return Optional.empty();
            }
        });
    }

    @Test
    void sortsByLevelThenRefThenName() {
        RouteFinder finder = finderListing(List.of(
                new RouteSummary("relation/1", "74", "Regional", RouteLevel.REGIONAL),
                new RouteSummary("relation/2", "EV6", "Loire", RouteLevel.INTERNATIONAL),
                new RouteSummary("relation/3", "8", "Nat", RouteLevel.NATIONAL),
                new RouteSummary("relation/4", "EV15", "Rhein", RouteLevel.INTERNATIONAL)));

        List<String> ids = finder.at(BOX).stream().map(RouteSummary::id).toList();

        assertEquals(List.of("relation/4", "relation/2", "relation/3", "relation/1"), ids);
    }

    @Test
    void sortsRoutesWithoutRefLastThenByName() {
        RouteFinder finder = finderListing(List.of(
                new RouteSummary("relation/1", null, "B", RouteLevel.LOCAL),
                new RouteSummary("relation/2", null, "A", RouteLevel.LOCAL),
                new RouteSummary("relation/3", "5", "Z", RouteLevel.LOCAL)));

        List<String> ids = finder.at(BOX).stream().map(RouteSummary::id).toList();

        assertEquals(List.of("relation/3", "relation/2", "relation/1"), ids);
    }

    @Test
    void routeIdMustBeARelation() {
        RouteFinder finder = finderListing(List.of());

        assertThrows(InvalidRouteQueryException.class, () -> finder.route("way/12"));
        assertThrows(InvalidRouteQueryException.class, () -> finder.route("relation/abc"));
        assertThrows(InvalidRouteQueryException.class, () -> finder.route(null));
        assertEquals(List.of(), requested);
    }

    @Test
    void asksTheCatalogForTheRelationNumber() {
        finderListing(List.of()).route("relation/2938");

        assertEquals(List.of(2938L), requested);
    }

    @Test
    void routeIdWithHugeNumberIsInvalid() {
        RouteFinder finder = finderListing(List.of());

        assertThrows(InvalidRouteQueryException.class, () -> finder.route("relation/99999999999999999999"));
    }
}
