package ch.tourplaner.place.api;

import ch.tourplaner.place.domain.GeocoderUnavailableException;
import ch.tourplaner.place.domain.InvalidPlaceQueryException;
import jakarta.ws.rs.core.Response;
import org.jboss.resteasy.reactive.server.ServerExceptionMapper;

/** Translates place search failures to HTTP answers. */
class PlaceErrorMappers {

    /**
     * A blank query is the caller's mistake.
     *
     * @param e the failure
     * @return 400 Bad Request
     */
    @ServerExceptionMapper
    Response invalidQuery(InvalidPlaceQueryException e) {
        return Response.status(Response.Status.BAD_REQUEST).build();
    }

    /**
     * Nominatim cannot answer right now.
     *
     * @param e the failure
     * @return 503 Service Unavailable
     */
    @ServerExceptionMapper
    Response geocoderUnavailable(GeocoderUnavailableException e) {
        return Response.status(Response.Status.SERVICE_UNAVAILABLE).build();
    }
}
