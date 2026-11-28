package ch.tourplaner.place.domain;

/** Thrown when a place query is missing or blank. */
public class InvalidPlaceQueryException extends RuntimeException {

    /**
     * Creates the exception.
     *
     * @param message what is wrong with the query
     */
    public InvalidPlaceQueryException(String message) {
        super(message);
    }

    /**
     * Creates the exception.
     *
     * @param message what is wrong with the query
     * @param cause   underlying cause
     */
    public InvalidPlaceQueryException(String message, Throwable cause) {
        super(message, cause);
    }
}
