package ch.tourplaner.info;

import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import org.eclipse.microprofile.config.inject.ConfigProperty;

/**
 * REST endpoint that tells clients which application and version they talk to.
 */
@Path("/api/info")
public class InfoResource {

    private static final String APP_NAME = "TourPlaner";

    /** Build version of the application. */
    @ConfigProperty(name = "quarkus.application.version")
    String version;

    /**
     * Returns the application name and version.
     *
     * @return the application info
     */
    @GET
    @Produces(MediaType.APPLICATION_JSON)
    public AppInfo info() {
        return new AppInfo(APP_NAME, version);
    }
}
