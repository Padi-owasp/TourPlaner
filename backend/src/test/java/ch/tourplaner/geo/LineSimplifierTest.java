package ch.tourplaner.geo;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;

/** Unit tests for {@link LineSimplifier}. */
class LineSimplifierTest {

    private static final double TOLERANCE = 10;
    private static final Coordinates START = new Coordinates(46.948, 7.4474);
    private static final Coordinates END = new Coordinates(46.948, 7.4674);

    @Test
    void dropsPointsWithinTheTolerance() {
        Coordinates fiveMetresAside = new Coordinates(46.94803, 7.4574);

        assertEquals(List.of(START, END), LineSimplifier.simplify(List.of(START, fiveMetresAside, END), TOLERANCE));
    }

    @Test
    void keepsPointsBeyondTheTolerance() {
        Coordinates hundredMetresAside = new Coordinates(46.949, 7.4574);
        List<Coordinates> line = List.of(START, hundredMetresAside, END);

        assertEquals(line, LineSimplifier.simplify(line, TOLERANCE));
    }

    @Test
    void keepsBothEnds() {
        List<Coordinates> tiny = List.of(START, new Coordinates(46.94801, 7.4474));

        assertEquals(tiny, LineSimplifier.simplify(tiny, TOLERANCE));
    }

    @Test
    void roundsToFiveDecimals() {
        List<Coordinates> line = List.of(new Coordinates(46.9480049, 7.4474051), END);

        assertEquals(new Coordinates(46.948, 7.44741), LineSimplifier.simplify(line, TOLERANCE).getFirst());
    }

    @Test
    void convertsALineInMercatorMetres() {
        var mercator = new GeometryFactory().createLineString(new Coordinate[] {
            new Coordinate(0, 0), new Coordinate(500, 1), new Coordinate(111_319.4908, 0)});

        assertEquals(List.of(new Coordinates(0, 0), new Coordinates(0, 1)), LineSimplifier.simplify(mercator, TOLERANCE));
    }
}
