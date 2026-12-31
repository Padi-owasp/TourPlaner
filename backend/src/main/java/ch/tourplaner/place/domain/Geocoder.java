package ch.tourplaner.place.domain;

import ch.tourplaner.geo.Coordinates;
import java.util.List;
import java.util.Optional;

/** Port to a service that resolves place names to coordinates. */
public interface Geocoder {

    /**
     * Searches places matching a query.
     *
     * @param normalizedQuery query as produced by {@link PlaceSearch#normalize(String)}
     * @return matching places, best match first; empty if none
     * @throws GeocoderUnavailableException if the service cannot answer
     */
    List<Place> search(String normalizedQuery);

    /**
     * Finds the place nearest to a position.
     *
     * @param rounded position, already rounded to three decimals
     * @return the nearest place; empty if nothing is near
     * @throws GeocoderUnavailableException if the service cannot answer
     */
    Optional<Place> reverse(Coordinates rounded);
}
