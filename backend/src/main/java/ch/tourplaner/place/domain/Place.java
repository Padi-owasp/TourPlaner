package ch.tourplaner.place.domain;

/**
 * A named place on the map.
 *
 * @param name      short display name
 * @param type      kind of place, e.g. "city" or "village"
 * @param area      surrounding region or country, for telling equal names apart
 * @param latitude  latitude in degrees (WGS84)
 * @param longitude longitude in degrees (WGS84)
 */
public record Place(String name, String type, String area, double latitude, double longitude) {
}
