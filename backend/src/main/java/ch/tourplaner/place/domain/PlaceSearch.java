package ch.tourplaner.place.domain;

import java.util.List;
import java.util.Locale;

/** Finds places by name: validates and normalizes the query and limits the result size. */
public class PlaceSearch {

    /** Maximum number of places returned by {@link #find(String)}. */
    public static final int MAX_RESULTS = 5;

    private final Geocoder geocoder;

    /**
     * Creates a search backed by the given geocoder.
     *
     * @param geocoder service resolving names to places
     */
    public PlaceSearch(Geocoder geocoder) {
        this.geocoder = geocoder;
    }

    /**
     * Finds places matching the query.
     *
     * @param query free text typed by the user
     * @return at most {@link #MAX_RESULTS} places, best match first; empty if none
     * @throws InvalidPlaceQueryException   if the query is null or blank
     * @throws GeocoderUnavailableException if the geocoder cannot answer
     */
    public List<Place> find(String query) {
        String normalized = normalize(query);
        if (normalized.isEmpty()) {
            throw new InvalidPlaceQueryException("Place query must not be blank");
        }
        List<Place> places = geocoder.search(normalized);
        return places.size() <= MAX_RESULTS ? places : List.copyOf(places.subList(0, MAX_RESULTS));
    }

    /**
     * Normalizes a query: trimmed, lower case, inner whitespace collapsed to single spaces.
     *
     * @param query raw query, may be null
     * @return normalized query; empty for null or blank input
     */
    public static String normalize(String query) {
        if (query == null) {
            return "";
        }
        return query.strip().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    }
}
