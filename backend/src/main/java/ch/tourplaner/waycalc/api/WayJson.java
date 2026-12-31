package ch.tourplaner.waycalc.api;

import ch.tourplaner.geo.Coordinates;
import ch.tourplaner.waycalc.domain.RoutingResult;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * JSON answer to the question for a way.
 *
 * @param result {@code path}, {@code no-path} or {@code too-far}
 * @param line   the way as {@code [longitude, latitude]} points; left out without a path
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record WayJson(String result, List<double[]> line) {

    /**
     * Converts a routing result.
     *
     * @param result the result
     * @return its JSON form
     */
    static WayJson of(RoutingResult result) {
        return switch (result) {
            case RoutingResult.Path(List<Coordinates> line) -> new WayJson("path",
                    line.stream().map(point -> new double[] {point.longitude(), point.latitude()}).toList());
            case RoutingResult.NoPath() -> new WayJson("no-path", null);
            case RoutingResult.TooFar() -> new WayJson("too-far", null);
        };
    }
}
