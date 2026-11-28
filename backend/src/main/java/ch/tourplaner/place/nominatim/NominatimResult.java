package ch.tourplaner.place.nominatim;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.Map;

/**
 * One entry of a Nominatim {@code jsonv2} search answer, or the answer to a reverse lookup, requested
 * with {@code addressdetails=1}.
 * Only the fields needed to build a place are kept.
 *
 * @param name        short name of the place, may be blank
 * @param displayName full comma separated name
 * @param addresstype kind of place, e.g. {@code city} or {@code village}
 * @param lat         latitude as text
 * @param lon         longitude as text
 * @param address     address parts such as {@code state} and {@code country}
 * @param error       reason given instead of a place when a reverse lookup finds nothing, otherwise null
 */
@JsonIgnoreProperties(ignoreUnknown = true)
record NominatimResult(
        String name,
        @JsonProperty("display_name") String displayName,
        String addresstype,
        String lat,
        String lon,
        Map<String, String> address,
        String error) {
}
