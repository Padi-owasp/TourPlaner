package ch.tourplaner.waycalc.brouter;

import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import org.eclipse.microprofile.rest.client.inject.RegisterRestClient;
import org.jboss.resteasy.reactive.RestQuery;

/** REST client for BRouter. */
@RegisterRestClient(configKey = "brouter")
interface BRouterClient {

    /**
     * Calculates a route.
     *
     * @param lonlats        the points to visit: {@code lon,lat|lon,lat}
     * @param profile        name of the rules that rate the roads, e.g. {@code trekking}
     * @param alternativeidx 0 for the best route
     * @param format         format of the answer, e.g. {@code geojson}
     * @return the answer as text; errors come as status 400 with a plain text
     */
    @GET
    @Path("/brouter")
    String route(@RestQuery String lonlats, @RestQuery String profile, @RestQuery int alternativeidx,
            @RestQuery String format);
}
