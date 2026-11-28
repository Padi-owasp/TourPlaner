package ch.tourplaner.info;

/**
 * Identifies the running application.
 *
 * @param name    the application name
 * @param version the build version
 */
public record AppInfo(String name, String version) {
}
