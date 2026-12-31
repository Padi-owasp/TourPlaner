package ch.tourplaner.waycalc.domain;

import ch.tourplaner.geo.Coordinates;
import java.util.List;

/** Answer to the question for a way between two points; asking again gives the same answer. */
public sealed interface RoutingResult {

    /**
     * A way was found.
     *
     * @param line the way from start to end, at least two points
     */
    record Path(List<Coordinates> line) implements RoutingResult {
    }

    /** There is no way for bikes between the points. */
    record NoPath() implements RoutingResult {
    }

    /** The points are further apart than the service calculates. */
    record TooFar() implements RoutingResult {
    }
}
