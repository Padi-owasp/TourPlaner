package ch.tourplaner.place.api;

import ch.tourplaner.place.domain.Place;
import ch.tourplaner.place.domain.PlaceSearch;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import java.util.List;
import org.jboss.resteasy.reactive.RestResponse;

/** REST endpoint for searching places by name and finding the place near a position. */
@Path("/api/places")
public class PlaceResource {

    private final PlaceSearch placeSearch;

    /**
     * Creates the resource.
     *
     * @param placeSearch the place search to use
     */
    @Inject
    PlaceResource(PlaceSearch placeSearch) {
        this.placeSearch = placeSearch;
    }

    /**
     * Searches places matching the text.
     *
     * @param query free text, required
     * @return up to five matching places, best first; empty if none
     */
    @GET
    @Produces(MediaType.APPLICATION_JSON)
    public List<Place> search(@QueryParam("q") String query) {
        return placeSearch.find(query);
    }

    /**
     * Finds the place nearest to a position.
     *
     * @param lat latitude in degrees, -90 to 90
     * @param lon longitude in degrees, -180 to 180
     * @return 200 with the place, or 404 if nothing is near
     */
    @GET
    @Path("/reverse")
    @Produces(MediaType.APPLICATION_JSON)
    public RestResponse<Place> reverse(@QueryParam("lat") String lat, @QueryParam("lon") String lon) {
        return placeSearch.at(lat, lon)
                .map(RestResponse::ok)
                .orElseGet(RestResponse::notFound);
    }
}
