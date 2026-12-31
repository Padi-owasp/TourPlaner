package ch.tourplaner.place.config;

import ch.tourplaner.place.domain.Geocoder;
import ch.tourplaner.place.domain.PlaceSearch;
import jakarta.enterprise.inject.Produces;
import jakarta.inject.Singleton;

/** Makes the framework-free {@link PlaceSearch} available for injection. */
class PlaceSearchProducer {

    /**
     * Creates the place search on top of the configured geocoder.
     *
     * @param geocoder service resolving names to places
     * @return the place search
     */
    @Produces
    @Singleton
    PlaceSearch placeSearch(Geocoder geocoder) {
        return new PlaceSearch(geocoder);
    }
}
