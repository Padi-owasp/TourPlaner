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
     */
    static Place toPlace(NominatimResult result) {
        String name = nameOf(result);
        return new Place(name, typeOf(result), areaOf(result, name),
                Double.parseDouble(result.lat()), Double.parseDouble(result.lon()));
    }

    private static String nameOf(NominatimResult result) {
        if (result.name() != null && !result.name().isBlank()) {
            return result.name();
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
