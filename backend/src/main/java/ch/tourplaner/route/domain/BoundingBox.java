package ch.tourplaner.route.domain;

/**
 * A geographic rectangle in degrees.
 *
 * @param west  minimum longitude
 * @param south minimum latitude
 * @param east  maximum longitude
 * @param north maximum latitude
 */
public record BoundingBox(double west, double south, double east, double north) {

    /**
     * Validates the box.
     *
     * @throws InvalidRouteQueryException if a value is NaN or out of range, or the box is empty or inverted
     */
    public BoundingBox {
        if (!inRange(west, 180) || !inRange(east, 180) || !inRange(south, 90) || !inRange(north, 90)) {
            throw new InvalidRouteQueryException("Bounding box coordinates are out of range");
        }
        if (west >= east || south >= north) {
            throw new InvalidRouteQueryException("Bounding box must have west < east and south < north");
        }
    }

    /**
     * Parses a box from text values.
     *
     * @param west  minimum longitude
     * @param south minimum latitude
     * @param east  maximum longitude
     * @param north maximum latitude
     * @return the box
     * @throws InvalidRouteQueryException if a value is blank, not a number or the box is invalid
     */
    public static BoundingBox parse(String west, String south, String east, String north) {
        return new BoundingBox(number(west), number(south), number(east), number(north));
    }

    private static boolean inRange(double value, double limit) {
        return value >= -limit && value <= limit;
    }

    private static double number(String text) {
        if (text == null || text.isBlank()) {
            throw new InvalidRouteQueryException("Bounding box value is missing");
        }
        try {
            return Double.parseDouble(text.trim());
        } catch (NumberFormatException e) {
            throw new InvalidRouteQueryException("Bounding box value is not a number: " + text, e);
        }
    }
}
