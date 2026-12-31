package ch.tourplaner.route.config;

import ch.tourplaner.route.domain.RouteCatalog;
import ch.tourplaner.route.domain.RouteFinder;
import jakarta.enterprise.inject.Produces;
import jakarta.inject.Singleton;

/** Makes the framework-free {@link RouteFinder} available for injection. */
class RouteFinderProducer {

    /**
     * Creates the route finder on top of the configured catalog.
     *
     * @param catalog service that knows the routes
     * @return the route finder
     */
    @Produces
    @Singleton
    RouteFinder routeFinder(RouteCatalog catalog) {
        return new RouteFinder(catalog);
    }
}
