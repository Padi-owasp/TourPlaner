package ch.tourplaner.route.api;

import ch.tourplaner.route.domain.Route;
import ch.tourplaner.route.domain.RouteSummary;
import java.util.List;

/** JSON shapes of the route endpoints. */
final class RouteJson {

    private RouteJson() {
    }

    /**
     * A route as listed for an area.
     *
     * @param id    route id, {@code relation/<osm id>}
     * @param ref   short reference; may be null
     * @param name  route name
     * @param level {@code international}, {@code national}, {@code regional} or {@code local}
     */
    record Summary(String id, String ref, String name, String level) {

        static Summary of(RouteSummary summary) {
            return new Summary(summary.id(), summary.ref(), summary.name(), summary.level().key());
        }
    }

    /**
     * A route with its lines.
     *
     * @param id    route id, {@code relation/<osm id>}
     * @param ref   short reference; may be null
     * @param name  route name
     * @param level {@code international}, {@code national}, {@code regional} or {@code local}
     * @param lines disconnected parts, each a list of {@code [longitude, latitude]} points
     */
    record Detail(String id, String ref, String name, String level, List<List<double[]>> lines) {

        static Detail of(Route route) {
            return new Detail(route.id(), route.ref(), route.name(), route.level().key(), route.lines());
        }
    }
}
