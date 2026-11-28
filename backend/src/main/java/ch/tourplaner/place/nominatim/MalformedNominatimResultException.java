package ch.tourplaner.place.nominatim;

/** A Nominatim result lacks data needed to build a place. */
class MalformedNominatimResultException extends RuntimeException {

    /**
     * Creates the exception.
     *
     * @param message what is wrong with the result
     * @param cause   underlying parse failure, may be null
     */
    MalformedNominatimResultException(String message, Throwable cause) {
        super(message, cause);
    }
}
