package ch.tourplaner.place.nominatim;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ch.tourplaner.place.domain.GeocoderUnavailableException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;

/** Tests {@link RequestThrottle} with a fake millisecond clock. */
class RequestThrottleTest {

    private static final long MS = 1_000_000L;

    private final AtomicLong clockMs = new AtomicLong();
    private final List<Long> sleepsMs = new ArrayList<>();
    private final RequestThrottle throttle = new RequestThrottle(
            Duration.ofSeconds(1),
            () -> clockMs.get() * MS,
            nanos -> {
                sleepsMs.add(nanos / MS);
                clockMs.addAndGet(nanos / MS);
            });

    @Test
    void firstCallDoesNotWait() {
        String result = throttle.run(() -> "ok");

        assertEquals("ok", result);
        assertEquals(List.of(), sleepsMs);
    }

    @Test
    void secondCallWaitsForIntervalAfterFirstEnded() {
        throttle.run(() -> clockMs.addAndGet(200));
        clockMs.set(500);

        throttle.run(() -> "second");

        assertEquals(List.of(700L), sleepsMs);
    }

    @Test
    void noWaitAfterIntervalPassed() {
        throttle.run(() -> clockMs.addAndGet(200));
        clockMs.set(1_300);

        throttle.run(() -> "second");

        assertEquals(List.of(), sleepsMs);
    }

    @Test
    void failedCallStillCounts() {
        assertThrows(IllegalStateException.class, () -> throttle.run(() -> {
            clockMs.addAndGet(200);
            throw new IllegalStateException("boom");
        }));
        clockMs.set(500);

        throttle.run(() -> "second");

        assertEquals(List.of(700L), sleepsMs);
    }

    @Test
    void interruptedWaitRestoresFlagAndFails() {
        RequestThrottle interrupted = new RequestThrottle(
                Duration.ofSeconds(1),
                () -> clockMs.get() * MS,
                nanos -> {
                    throw new InterruptedException();
                });
        interrupted.run(() -> "first");
        boolean[] called = {false};

        try {
            assertThrows(GeocoderUnavailableException.class, () -> interrupted.run(() -> called[0] = true));
            assertTrue(Thread.currentThread().isInterrupted());
            assertFalse(called[0]);
        } finally {
            Thread.interrupted();
        }
    }
}
