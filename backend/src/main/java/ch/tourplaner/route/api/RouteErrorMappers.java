package ch.tourplaner.route.api;

import ch.tourplaner.route.domain.InvalidRouteQueryException;
import ch.tourplaner.route.domain.RouteServiceUnavailableException;
import jakarta.ws.rs.core.Response;
import org.jboss.resteasy.reactive.server.ServerExceptionMapper;

/** Translates route failures to HTTP answers. */
class RouteErrorMappers {

    /**
     * An invalid box or route id is the caller's mistake.
     *
     * @param e the failure
     * @return 400 Bad Request
     */
    @ServerExceptionMapper
    Response invalidQuery(InvalidRouteQueryException e) {
        return Response.status(Response.Status.BAD_REQUEST).build();
    }

    /**
     * Waymarked Trails cannot answer right now.
     *
     * @param e the failure
     * @return 503 Service Unavailable
     */
    @ServerExceptionMapper
    Response serviceUnavailable(RouteServiceUnavailableException e) {
        return Response.status(Response.Status.SERVICE_UNAVAILABLE).build();
    }
}
