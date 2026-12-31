package ch.tourplaner.waycalc.api;

import ch.tourplaner.geo.Coordinates;
import ch.tourplaner.geo.DegreesText;
import ch.tourplaner.waycalc.domain.WayCalculator;
import jakarta.inject.Inject;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;

/** REST endpoint calculating a quiet way for bikes between two points. */
@Path("/api/route-calc")
public class WayCalcResource {

    private final WayCalculator wayCalculator;

    /**
     * Creates the resource.
     *
     * @param wayCalculator calculates the ways
     */
    @Inject
    WayCalcResource(WayCalculator wayCalculator) {
        this.wayCalculator = wayCalculator;
    }

    /**
     * Calculates a way. Invalid coordinates are answered with 400, a busy routing service with 503.
     *
     * @param fromLat latitude of the start in degrees
     * @param fromLon longitude of the start in degrees
     * @param toLat   latitude of the end in degrees
     * @param toLon   longitude of the end in degrees
     * @return the way, or why there is none
     */
    @GET
    @Produces(MediaType.APPLICATION_JSON)
    public WayJson way(@QueryParam("fromLat") String fromLat, @QueryParam("fromLon") String fromLon,
            @QueryParam("toLat") String toLat, @QueryParam("toLon") String toLon) {
        return WayJson.of(wayCalculator.way(position(fromLat, fromLon), position(toLat, toLon)));
    }

    private static Coordinates position(String latitude, String longitude) {
        try {
            return new Coordinates(DegreesText.parse(latitude, "Latitude"), DegreesText.parse(longitude, "Longitude"));
        } catch (IllegalArgumentException e) {
            throw new BadRequestException(e.getMessage(), e);
        }
    }
}
