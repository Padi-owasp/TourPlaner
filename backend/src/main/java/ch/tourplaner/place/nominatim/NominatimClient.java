package ch.tourplaner.place.nominatim;

import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import java.util.List;
import org.eclipse.microprofile.rest.client.inject.RegisterRestClient;
import org.jboss.resteasy.reactive.RestQuery;

/** REST client for the search and reverse endpoints of Nominatim. */
@RegisterRestClient(configKey = "nominatim")
interface NominatimClient {

    /**
     * Searches places by free text.
     *
     * @param q              the search text
     * @param format         answer format, {@code jsonv2}
     * @param limit          maximum number of results
     * @param addressdetails 1 to include address parts
     * @param acceptLanguage preferred language of the names
     * @param viewbox        area to prefer: {@code west,north,east,south}
     * @param bounded        1 to restrict results to the viewbox
     * @return the matching results, best first
     */
    @GET
    @Path("/search")
    List<NominatimResult> search(
            @RestQuery String q,
            @RestQuery String format,
            @RestQuery int limit,
            @RestQuery int addressdetails,
            @RestQuery("accept-language") String acceptLanguage,
            @RestQuery String viewbox,
            @RestQuery int bounded);

    /**
     * Finds the place nearest to a position.
     *
     * @param lat            latitude in degrees
     * @param lon            longitude in degrees
     * @param format         answer format, {@code jsonv2}
     * @param zoom           level of detail, 13 for villages and suburbs
     * @param addressdetails 1 to include address parts
     * @param acceptLanguage preferred language of the names
     * @return the nearest place, or an answer with {@code error} set if there is none
     */
    @GET
    @Path("/reverse")
    NominatimResult reverse(
            @RestQuery double lat,
            @RestQuery double lon,
            @RestQuery String format,
            @RestQuery int zoom,
            @RestQuery int addressdetails,
            @RestQuery("accept-language") String acceptLanguage);
}
