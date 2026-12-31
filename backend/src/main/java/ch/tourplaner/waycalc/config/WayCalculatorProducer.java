package ch.tourplaner.waycalc.config;

import ch.tourplaner.waycalc.domain.BikeRouter;
import ch.tourplaner.waycalc.domain.WayCalculator;
import io.smallrye.common.annotation.Identifier;
import jakarta.enterprise.inject.Any;
import jakarta.enterprise.inject.Instance;
import jakarta.enterprise.inject.Produces;
import jakarta.inject.Singleton;
import java.util.Optional;
import java.util.function.Function;
import org.eclipse.microprofile.config.inject.ConfigProperty;

/** Makes the framework-free {@link WayCalculator} available for injection. */
class WayCalculatorProducer {

    /**
     * Creates the way calculator on top of the configured routing engine.
     *
     * @param engine          name of the engine, the {@link Identifier} of its {@link BikeRouter}
     * @param toleranceMetres maximum deviation of simplified ways, in Web Mercator metres
     * @param routers         all routing engines
     * @return the way calculator
     * @throws IllegalStateException if there is no engine of that name
     */
    @Produces
    @Singleton
    WayCalculator wayCalculator(@ConfigProperty(name = "tourplaner.routing.engine") String engine,
            @ConfigProperty(name = "tourplaner.routing.simplify-tolerance") double toleranceMetres,
            @Any Instance<BikeRouter> routers) {
        return new WayCalculator(choose(engine, name -> {
            Instance<BikeRouter> named = routers.select(Identifier.Literal.of(name));
            return named.isResolvable() ? Optional.of(named.get()) : Optional.empty();
        }), toleranceMetres);
    }

    /**
     * Picks the routing engine by name.
     *
     * @param engine name of the engine
     * @param byName finds an engine
     * @return the engine
     * @throws IllegalStateException if there is no engine of that name
     */
    static BikeRouter choose(String engine, Function<String, Optional<BikeRouter>> byName) {
        return byName.apply(engine).orElseThrow(() -> new IllegalStateException("Unknown routing engine: " + engine));
    }
}
