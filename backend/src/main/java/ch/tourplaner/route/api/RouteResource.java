package ch.tourplaner.route.api;

import ch.tourplaner.route.domain.BoundingBox;
import ch.tourplaner.route.domain.RouteFinder;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import java.util.List;
import org.jboss.resteasy.reactive.RestResponse;

/** REST endpoint for listing the official routes in an area and loading a route with its lines. */
@Path("/api/routes")
public class RouteResource {

    private final RouteFinder routeFinder;

    /**
     * Creates the resource.
     *
     * @param routeFinder the route finder to use
     */
    @Inject
    RouteResource(RouteFinder routeFinder) {
        this.routeFinder = routeFinder;
    }

    /**
     * Lists the routes in an area.
     *
     * @param west  western longitude in degrees
     * @param south southern latitude in degrees
     * @param east  eastern longitude in degrees
     * @param north northern latitude in degrees
     * @return the routes, most important first; empty if none
     */
    @GET
    @Produces(MediaType.APPLICATION_JSON)
    public List<RouteJson.Summary> list(@QueryParam("west") String west, @QueryParam("south") String south,
            @QueryParam("east") String east, @QueryParam("north") String north) {
        return routeFinder.at(BoundingBox.parse(west, south, east, north)).stream()
                .map(RouteJson.Summary::of)
                .toList();
    }

    /**
     * Loads a route with its lines.
     *
     * @param osmId OpenStreetMap relation id
     * @return 200 with the route, or 404 if it does not exist
     */
    @GET
    @Path("/relation/{osmId}")
    @Produces(MediaType.APPLICATION_JSON)
    public RestResponse<RouteJson.Detail> route(@PathParam("osmId") String osmId) {
        return routeFinder.route("relation/" + osmId)
                .map(RouteJson.Detail::of)
                .map(RestResponse::ok)
                .orElseGet(RestResponse::notFound);
    }
}
