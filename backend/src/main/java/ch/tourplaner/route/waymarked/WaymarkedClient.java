package ch.tourplaner.route.waymarked;

import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import org.eclipse.microprofile.rest.client.inject.RegisterRestClient;
import org.jboss.resteasy.reactive.RestPath;
import org.jboss.resteasy.reactive.RestQuery;
import tools.jackson.databind.JsonNode;

/** REST client for the cycling API of Waymarked Trails. */
@RegisterRestClient(configKey = "waymarked")
interface WaymarkedClient {

    /**
     * Lists the routes in an area.
     *
     * @param bbox  area in Web Mercator metres: {@code west,south,east,north}
     * @param limit maximum number of results
     * @return the routes and other route-like objects in the area
     */
    @GET
    @Path("/list/by_area")
    WaymarkedList byArea(@RestQuery String bbox, @RestQuery int limit);

    /**
     * Fetches a route relation with the geometry of its ways.
     *
     * @param relationId OpenStreetMap relation id
     * @return the details answer as a JSON tree
     */
    @GET
    @Path("/details/relation/{relationId}")
    JsonNode details(@RestPath long relationId);
}
