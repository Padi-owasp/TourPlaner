package ch.tourplaner.place.nominatim;

import ch.tourplaner.place.domain.Place;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** Maps Nominatim answers to {@link Place}s. */
final class NominatimPlaceMapper {

    private static final String DEFAULT_TYPE = "Place";

    private NominatimPlaceMapper() {
    }

    /**
     * Converts a Nominatim result to a place.
     *
     * @param result the result to convert
     * @return the place; the type is the capitalized address type, the area is state and country
     * @throws MalformedNominatimResultException if the name or the coordinates are missing or unreadable
     */
    static Place toPlace(NominatimResult result) {
        String name = nameOf(result);
        return new Place(name, typeOf(result), areaOf(result, name),
                coordinate(result.lat(), "lat"), coordinate(result.lon(), "lon"));
    }

    private static double coordinate(String text, String field) {
        if (text == null) {
            throw new MalformedNominatimResultException("Nominatim result has no " + field, null);
        }
        try {
            return Double.parseDouble(text);
        } catch (NumberFormatException e) {
            throw new MalformedNominatimResultException("Nominatim result has unreadable " + field + ": " + text, e);
        }
    }

    private static String nameOf(NominatimResult result) {
        if (result.name() != null && !result.name().isBlank()) {
            return result.name();
        }
        if (result.displayName() == null) {
            throw new MalformedNominatimResultException("Nominatim result has neither name nor display_name", null);
        }
        return result.displayName().split(",")[0].trim();
    }

    private static String typeOf(NominatimResult result) {
        String type = result.addresstype();
        if (type == null || type.isBlank()) {
            return DEFAULT_TYPE;
        }
        return Character.toUpperCase(type.charAt(0)) + type.substring(1);
    }

    private static String areaOf(NominatimResult result, String name) {
        Map<String, String> address = result.address() == null ? Map.of() : result.address();
        String state = address.get("state");
        return Stream.of(Objects.equals(state, name) ? null : state, address.get("country"))
                .filter(part -> part != null && !part.isBlank())
                .collect(Collectors.joining(", "));
    }
}
