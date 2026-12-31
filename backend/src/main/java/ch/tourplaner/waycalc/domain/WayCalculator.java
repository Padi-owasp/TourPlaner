package ch.tourplaner.waycalc.domain;

import ch.tourplaner.geo.Coordinates;
import ch.tourplaner.geo.LineSimplifier;
import ch.tourplaner.waycalc.domain.RoutingResult.NoPath;
import ch.tourplaner.waycalc.domain.RoutingResult.Path;
import java.util.ArrayList;
import java.util.List;

/** Calculates the way between two points: simplified, and starting and ending exactly there. */
public class WayCalculator {

    /** How far in metres a routing service may move a point to the nearest road. */
    private static final double MAX_DISTANCE_TO_ROAD = 500;

    private final BikeRouter router;
    private final double toleranceMetres;

    /**
     * Creates a calculator.
     *
     * @param router          finds the ways
     * @param toleranceMetres maximum deviation of the simplified way, in Web Mercator metres
     */
    public WayCalculator(BikeRouter router, double toleranceMetres) {
        this.router = router;
        this.toleranceMetres = toleranceMetres;
    }

    /**
     * Calculates the way between two points.
     *
     * @param from where the way starts
     * @param to   where the way ends
     * @return the way from exactly {@code from} to exactly {@code to}, or why there is none; there is no path
     *         if the way found starts or ends far from the points, since that stretch would only look rideable
     * @throws BikeRouterUnavailableException if the routing service cannot answer right now
     */
    public RoutingResult way(Coordinates from, Coordinates to) {
        RoutingResult result = router.route(from, to);
        return result instanceof Path(List<Coordinates> line) ? attached(line, from, to) : result;
    }

    private RoutingResult attached(List<Coordinates> line, Coordinates from, Coordinates to) {
        if (line.getFirst().distanceTo(from) > MAX_DISTANCE_TO_ROAD
                || line.getLast().distanceTo(to) > MAX_DISTANCE_TO_ROAD) {
            return new NoPath();
        }
        List<Coordinates> way = new ArrayList<>(LineSimplifier.simplify(line, toleranceMetres));
        if (!way.getFirst().equals(from)) {
            way.addFirst(from);
        }
        if (!way.getLast().equals(to)) {
            way.addLast(to);
        }
        return new Path(List.copyOf(way));
    }
}
