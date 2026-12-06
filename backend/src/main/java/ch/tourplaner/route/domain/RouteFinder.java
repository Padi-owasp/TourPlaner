package ch.tourplaner.route.domain;

import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Finds routes in an area and by id: validates the input and orders the results. */
public class RouteFinder {

    private static final Pattern ROUTE_ID = Pattern.compile("relation/(\\d+)");

    private static final Comparator<RouteSummary> DISPLAY_ORDER = Comparator
            .comparing(RouteSummary::level)
            .thenComparing(RouteSummary::ref, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(RouteSummary::name, Comparator.nullsLast(Comparator.naturalOrder()));

    private final RouteCatalog catalog;

    /**
     * Creates a finder backed by the given catalog.
     *
     * @param catalog service that knows the routes
     */
    public RouteFinder(RouteCatalog catalog) {
        this.catalog = catalog;
    }

    /**
     * Lists the routes in an area.
     *
     * @param box area to search
     * @return routes sorted by level, then ref (routes without ref last), then name
     * @throws RouteServiceUnavailableException if the catalog cannot answer
     */
    public List<RouteSummary> at(BoundingBox box) {
        return catalog.within(box).stream().sorted(DISPLAY_ORDER).toList();
    }

    /**
     * Fetches a route with its lines.
     *
     * @param id route id of the form {@code relation/<osm id>}
     * @return the route; empty if it does not exist
     * @throws InvalidRouteQueryException       if the id is null or not of that form
     * @throws RouteServiceUnavailableException if the catalog cannot answer
     */
    public Optional<Route> route(String id) {
        Matcher matcher = id == null ? null : ROUTE_ID.matcher(id);
        if (matcher == null || !matcher.matches()) {
            throw new InvalidRouteQueryException("Route id must look like relation/<number>: " + id);
        }
        try {
            return catalog.route(Long.parseLong(matcher.group(1)));
        } catch (NumberFormatException e) {
            throw new InvalidRouteQueryException("Route id is too large: " + id, e);
        }
    }
}
