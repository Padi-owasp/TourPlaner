package ch.tourplaner.waycalc.domain;

/** Thrown when the routing service cannot answer right now; asking again later may help. */
public class BikeRouterUnavailableException extends RuntimeException {

    /**
     * Creates the exception.
     *
     * @param message what went wrong
     */
    public BikeRouterUnavailableException(String message) {
        super(message);
    }

    /**
     * Creates the exception.
     *
     * @param message what went wrong
     * @param cause   underlying cause
     */
    public BikeRouterUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
