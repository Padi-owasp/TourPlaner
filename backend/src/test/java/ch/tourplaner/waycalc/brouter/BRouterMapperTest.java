package ch.tourplaner.waycalc.brouter;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ch.tourplaner.geo.Coordinates;
import ch.tourplaner.waycalc.domain.BikeRouterUnavailableException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** Unit tests for {@link BRouterMapper}. */
class BRouterMapperTest {

    @Test
    void readsTheLine() throws IOException {
        String answer = new String(getClass().getResourceAsStream("/brouter/way-small.json").readAllBytes(),
                StandardCharsets.UTF_8);

        var line = BRouterMapper.path(answer).line();

        assertEquals(6, line.size());
        assertEquals(new Coordinates(46.947972, 7.447417), line.getFirst());
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "", "null", "not json", "{}", "{\"features\":[]}",
        "{\"features\":[{\"geometry\":{\"type\":\"LineString\",\"coordinates\":[[7,46]]}}]}",
        "{\"features\":[{\"geometry\":{\"type\":\"LineString\",\"coordinates\":[[7,46],[\"x\",46]]}}]}",
        "{\"features\":[{\"geometry\":{\"type\":\"LineString\",\"coordinates\":[[7,46],[7,1e999]]}}]}"})
    void rejectsAnAnswerWithoutLine(String answer) {
        assertThrows(BikeRouterUnavailableException.class, () -> BRouterMapper.path(answer));
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "from-position not mapped in existing datafile", "to-position not mapped in existing datafile",
        "target island detected for section 0", "start island detected for section 0",
        "no track found at pass=0", "datafile W35_N45.rd5 not found\n"})
    void knowsPermanentFailures(String error) {
        assertTrue(BRouterMapper.isPermanent(error));
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "operation killed by thread-priority-watchdog after 0 seconds", "routing timeout after 60 seconds",
        "memory limit reached", "<html>Bad gateway</html>", ""})
    void treatsOtherFailuresAsTemporary(String error) {
        assertFalse(BRouterMapper.isPermanent(error));
    }
}
