package ch.tourplaner.waycalc.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ch.tourplaner.waycalc.domain.BikeRouter;
import ch.tourplaner.waycalc.domain.RoutingResult;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/** Unit tests for {@link WayCalculatorProducer}. */
class WayCalculatorProducerTest {

    private final BikeRouter first = (from, to) -> new RoutingResult.NoPath();
    private final BikeRouter second = (from, to) -> new RoutingResult.TooFar();
    private final Map<String, BikeRouter> engines = Map.of("first", first, "second", second);

    @Test
    void choosesTheEngineByName() {
        assertSame(second, WayCalculatorProducer.choose("second", name -> Optional.ofNullable(engines.get(name))));
    }

    @Test
    void rejectsAnUnknownEngine() {
        var e = assertThrows(IllegalStateException.class,
                () -> WayCalculatorProducer.choose("third", name -> Optional.ofNullable(engines.get(name))));

        assertEquals("Unknown routing engine: third", e.getMessage());
    }
}
