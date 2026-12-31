package ch.tourplaner.waycalc.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;

import ch.tourplaner.geo.Coordinates;
import ch.tourplaner.waycalc.domain.RoutingResult.NoPath;
import ch.tourplaner.waycalc.domain.RoutingResult.Path;
import ch.tourplaner.waycalc.domain.RoutingResult.TooFar;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Unit tests for {@link WayCalculator}. */
class WayCalculatorTest {

    private static final Coordinates FROM = new Coordinates(46.948, 7.4474);
    private static final Coordinates TO = new Coordinates(46.93, 7.5);
    private static final Coordinates CORNER = new Coordinates(46.948, 7.5);
    /** About 100 m north of FROM and TO. */
    private static final Coordinates NEAR_FROM = new Coordinates(46.9489, 7.4474);
    private static final Coordinates NEAR_TO = new Coordinates(46.9309, 7.5);

    private static RoutingResult calculate(RoutingResult answer) {
        return new WayCalculator((from, to) -> answer, 10).way(FROM, TO);
    }

    private static Path path(Coordinates... line) {
        return new Path(List.of(line));
    }

    @Test
    void attachesTheWayToBothEnds() {
        assertEquals(path(FROM, NEAR_FROM, CORNER, NEAR_TO, TO), calculate(path(NEAR_FROM, CORNER, NEAR_TO)));
    }

    @Test
    void addsNoPointWhereTheWayAlreadyStarts() {
        assertEquals(path(FROM, CORNER, TO), calculate(path(FROM, CORNER, TO)));
    }

    @Test
    void simplifiesTheWay() {
        Coordinates onTheWay = new Coordinates(46.94801, 7.47);

        assertEquals(path(FROM, CORNER, TO), calculate(path(FROM, onTheWay, CORNER, TO)));
    }

    @Test
    void aWayFarFromTheRequestedPointIsNoPath() {
        Coordinates sixHundredMetresFromStart = new Coordinates(46.9534, 7.4474);
        Coordinates sixHundredMetresFromEnd = new Coordinates(46.9354, 7.5);

        assertEquals(new NoPath(), calculate(path(sixHundredMetresFromStart, CORNER, TO)));
        assertEquals(new NoPath(), calculate(path(FROM, CORNER, sixHundredMetresFromEnd)));
    }

    @Test
    void passesOnThatThereIsNoWay() {
        assertEquals(new NoPath(), calculate(new NoPath()));
        assertEquals(new TooFar(), calculate(new TooFar()));
    }
}
