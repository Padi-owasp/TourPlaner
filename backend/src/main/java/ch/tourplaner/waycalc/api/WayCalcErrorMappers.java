package ch.tourplaner.waycalc.api;

import ch.tourplaner.waycalc.domain.BikeRouterUnavailableException;
import jakarta.ws.rs.core.Response;
import org.jboss.resteasy.reactive.server.ServerExceptionMapper;

/** Translates way calculation failures to HTTP answers. */
class WayCalcErrorMappers {

    /**
     * The routing service cannot answer right now.
     *
     * @param e the failure
     * @return 503 Service Unavailable
     */
    @ServerExceptionMapper
    Response routerUnavailable(BikeRouterUnavailableException e) {
        return Response.status(Response.Status.SERVICE_UNAVAILABLE).build();
    }
}
