package ch.tourplaner.waycalc.domain;

import ch.tourplaner.geo.Coordinates;

/** Port to a service that finds a quiet way by bike between two points. */
public interface BikeRouter {

    /**
     * Finds a quiet way, preferring signposted cycle routes and roads with little traffic as far as the
     * service can. The way may start and end at the nearest road instead of the exact points.
     *
     * @param from where the way starts
     * @param to   where the way ends
     * @return the way, or why there is none
     * @throws BikeRouterUnavailableException if the service cannot answer right now, e.g. busy or timeout
     */
    RoutingResult route(Coordinates from, Coordinates to);
}
