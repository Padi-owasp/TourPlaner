package ch.tourplaner.place.domain;

import java.util.List;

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
}
