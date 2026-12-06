package ch.tourplaner.route.domain;

/** Thrown when the route service fails or times out. */
public class RouteServiceUnavailableException extends RuntimeException {

    /**
     * Creates the exception.
     *
     * @param message what went wrong
     */
    public RouteServiceUnavailableException(String message) {
        super(message);
    }

    /**
     * Creates the exception.
     *
     * @param message what went wrong
     * @param cause   underlying cause
     */
    public RouteServiceUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
