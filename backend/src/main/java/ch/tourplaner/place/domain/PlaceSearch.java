package ch.tourplaner.place.domain;

import ch.tourplaner.geo.Coordinates;
import ch.tourplaner.geo.DegreesText;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/** Finds places by name or position: validates the input, normalizes queries and limits the result size. */
public class PlaceSearch {

    /** Maximum number of places returned by {@link #find(String)}. */
    public static final int MAX_RESULTS = 5;

    private static final int LOOKUP_DECIMALS = 3;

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
     * Finds the place nearest to a position, rounded to about 100 m so that nearby lookups share one answer.
     *
     * @param latitude  latitude in degrees as text
     * @param longitude longitude in degrees as text
     * @return the nearest place; empty if nothing is near
     * @throws InvalidPlaceQueryException   if a coordinate is missing, not numeric or out of range
     * @throws GeocoderUnavailableException if the geocoder cannot answer
     */
    public Optional<Place> at(String latitude, String longitude) {
        return geocoder.reverse(lookupPosition(latitude, longitude));
    }

    private static Coordinates lookupPosition(String latitude, String longitude) {
        try {
            Coordinates exact = new Coordinates(
                    DegreesText.parse(latitude, "Latitude"), DegreesText.parse(longitude, "Longitude"));
            return new Coordinates(rounded(exact.latitude()), rounded(exact.longitude()));
        } catch (IllegalArgumentException e) {
            throw new InvalidPlaceQueryException(e.getMessage(), e);
        }
    }

    private static double rounded(double degrees) {
        return BigDecimal.valueOf(degrees).setScale(LOOKUP_DECIMALS, RoundingMode.HALF_UP).doubleValue();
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
