package ch.tourplaner.route.waymarked;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.List;

/**
 * Answer of the Waymarked Trails {@code list/by_area} endpoint; only the fields needed for a route summary are kept.
 *
 * @param results objects found in the area
 */
@JsonIgnoreProperties(ignoreUnknown = true)
record WaymarkedList(List<Result> results) {

    /**
     * One object of the list.
     *
     * @param type  {@code relation} for route relations, other values for other kinds of objects
     * @param id    OpenStreetMap id
     * @param ref   short reference, may be null
     * @param name  route name, may be null
     * @param group importance group such as {@code INT} or {@code NAT}
     */
    @JsonIgnoreProperties(ignoreUnknown = true)
    record Result(String type, long id, String ref, String name, String group) {
    }
}
