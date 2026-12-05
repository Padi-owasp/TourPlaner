package ch.tourplaner.route.domain;

import java.util.Locale;

/** Importance of a route, from the longest international routes down to local ones; declaration order is display order. */
public enum RouteLevel {
    /** Routes crossing countries. */
    INTERNATIONAL,
    /** Routes of a country. */
    NATIONAL,
    /** Routes of a region. */
    REGIONAL,
    /** Local routes. */
    LOCAL;

    /**
     * Returns the level name used in the API.
     *
     * @return the lower-case name
     */
    public String key() {
        return name().toLowerCase(Locale.ROOT);
    }
}
