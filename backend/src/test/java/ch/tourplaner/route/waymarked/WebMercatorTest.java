package ch.tourplaner.route.waymarked;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;

import org.junit.jupiter.api.Test;

/** Unit tests for {@link WebMercator}. */
class WebMercatorTest {

    @Test
    void originIsZero() {
        assertArrayEquals(new double[] {0, 0}, WebMercator.toLonLat(0, 0), 1e-12);
    }

    @Test
    void convertsBackAndForth() {
        double[] mercator = WebMercator.fromLonLat(7.4474, 46.948);

        assertArrayEquals(new double[] {7.4474, 46.948}, WebMercator.toLonLat(mercator[0], mercator[1]), 1e-9);
    }

    @Test
    void knowsBern() {
        assertArrayEquals(new double[] {7.447, 46.944}, WebMercator.toLonLat(829000, 5933000), 1e-3);
    }
}
