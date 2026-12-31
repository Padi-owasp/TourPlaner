package ch.tourplaner.geo;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;

/** Unit tests for {@link LineJoiner}. */
class LineJoinerTest {

    private static LineString line(double... xy) {
        Coordinate[] points = new Coordinate[xy.length / 2];
        for (int i = 0; i < points.length; i++) {
            points[i] = new Coordinate(xy[2 * i], xy[2 * i + 1]);
        }
        return new GeometryFactory().createLineString(points);
    }

    @Test
    void joinsLinesSharingEnds() {
        List<LineString> joined = LineJoiner.join(List.of(line(0, 0, 100, 100), line(100, 100, 200, 0)));

        assertEquals(1, joined.size());
        assertEquals(3, joined.getFirst().getNumPoints());
    }

    @Test
    void cutsALineWhereAnotherStarts() {
        Coordinate junction = new Coordinate(100, 0);

        List<LineString> joined = LineJoiner.join(List.of(line(0, 0, 100, 0, 200, 0), line(100, 0, 100, 100)));

        assertEquals(3, joined.size());
        assertTrue(joined.stream().allMatch(part -> part.getStartPoint().getCoordinate().equals2D(junction)
                || part.getEndPoint().getCoordinate().equals2D(junction)));
    }

    @Test
    void joinsNothingFromNothing() {
        assertEquals(List.of(), LineJoiner.join(List.of()));
    }
}
