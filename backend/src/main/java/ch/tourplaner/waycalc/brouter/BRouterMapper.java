package ch.tourplaner.waycalc.brouter;

import ch.tourplaner.geo.Coordinates;
import ch.tourplaner.waycalc.domain.BikeRouterUnavailableException;
import ch.tourplaner.waycalc.domain.RoutingResult;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Understands the answers and error texts of BRouter. */
final class BRouterMapper {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Pattern PERMANENT = Pattern.compile(
            "not mapped in existing datafile|island detected|no track found|datafile .* not found");

    private BRouterMapper() {
    }

    /**
     * Reads the way from a GeoJSON answer.
     *
     * @param answer the answer
     * @return the way
     * @throws BikeRouterUnavailableException if the answer holds no line of at least two points
     */
    static RoutingResult.Path path(String answer) {
        List<Coordinates> line = new ArrayList<>();
        try {
            for (JsonNode point : JSON.readTree(answer).path("features").path(0).path("geometry").path("coordinates")) {
                line.add(coordinates(point));
            }
        } catch (JacksonException | IllegalArgumentException e) {
            throw new BikeRouterUnavailableException("BRouter answer is unreadable", e);
        }
        if (line.size() < 2) {
            throw new BikeRouterUnavailableException("BRouter answer has no line");
        }
        return new RoutingResult.Path(List.copyOf(line));
    }

    /**
     * Whether an error text means that there is no way, however often one asks.
     *
     * @param error text of the error answer
     * @return false if the failure is temporary or unknown
     */
    static boolean isPermanent(String error) {
        return PERMANENT.matcher(error).find();
    }

    private static Coordinates coordinates(JsonNode point) {
        if (!point.path(0).isNumber() || !point.path(1).isNumber()) {
            throw new IllegalArgumentException("Point has no numbers");
        }
        return new Coordinates(point.get(1).asDouble(), point.get(0).asDouble());
    }
}
