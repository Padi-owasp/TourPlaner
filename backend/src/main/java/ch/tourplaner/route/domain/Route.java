package ch.tourplaner.route.domain;

import java.util.List;

/**
 * A route with its lines.
 *
 * @param id    route id, {@code relation/<osm id>}
 * @param ref   short reference such as "EV6"; may be null
 * @param name  route name
 * @param level importance of the route
 * @param lines disconnected parts of the route, each a list of {@code [longitude, latitude]} points
 */
public record Route(String id, String ref, String name, RouteLevel level, List<List<double[]>> lines) {
}
