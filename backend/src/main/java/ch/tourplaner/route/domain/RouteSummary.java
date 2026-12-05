package ch.tourplaner.route.domain;

/**
 * A route as listed for an area, without its lines.
 *
 * @param id    route id, {@code relation/<osm id>}
 * @param ref   short reference such as "EV6"; may be null
 * @param name  route name
 * @param level importance of the route
 */
public record RouteSummary(String id, String ref, String name, RouteLevel level) {
}
