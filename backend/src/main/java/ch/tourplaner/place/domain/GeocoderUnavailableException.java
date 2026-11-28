package ch.tourplaner.place.domain;

/** Thrown when the geocoding service fails or times out. */
public class GeocoderUnavailableException extends RuntimeException {

    /**
     * Creates the exception.
     *
     * @param message what went wrong
     */
    public GeocoderUnavailableException(String message) {
        super(message);
    }

    /**
     * Creates the exception.
     *
     * @param message what went wrong
     * @param cause   underlying cause
     */
    public GeocoderUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
