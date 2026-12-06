package ch.tourplaner.route.domain;

import java.util.List;
import java.util.Optional;

/** Port to a service that knows official bike routes. */
public interface RouteCatalog {

    /**
     * Lists the routes in an area.
     *
     * @param box area to search
     * @return routes found, in no particular order; empty if none
     * @throws RouteServiceUnavailableException if the service cannot answer
     */
    List<RouteSummary> within(BoundingBox box);

    /**
     * Fetches a route with its lines.
     *
     * @param relationId OpenStreetMap relation id of the route
     * @return the route; empty if it does not exist
     * @throws RouteServiceUnavailableException if the service cannot answer
     */
    Optional<Route> route(long relationId);
}
