package ch.tourplaner.route.domain;

/** Thrown when a route query is malformed. */
public class InvalidRouteQueryException extends RuntimeException {

    /**
     * Creates the exception.
     *
     * @param message what went wrong
     */
    public InvalidRouteQueryException(String message) {
        super(message);
    }

    /**
     * Creates the exception.
     *
     * @param message what went wrong
     * @param cause   underlying cause
     */
    public InvalidRouteQueryException(String message, Throwable cause) {
        super(message, cause);
    }
}
