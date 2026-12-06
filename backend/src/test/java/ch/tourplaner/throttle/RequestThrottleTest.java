package ch.tourplaner.throttle;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;

/** Tests {@link RequestThrottle} with a fake millisecond clock. */
class RequestThrottleTest {

    private static final long MS = 1_000_000L;

    /** Exception the throttle under test throws when its wait is interrupted. */
    private static final class Interrupted extends RuntimeException {
        Interrupted(InterruptedException cause) {
            super(cause);
        }
    }

    private final AtomicLong clockMs = new AtomicLong();
    private final List<Long> sleepsMs = new ArrayList<>();
    private final RequestThrottle throttle = new RequestThrottle(
            Duration.ofSeconds(1),
            () -> clockMs.get() * MS,
            nanos -> {
                sleepsMs.add(nanos / MS);
                clockMs.addAndGet(nanos / MS);
            },
            Interrupted::new);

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
                },
                Interrupted::new);
        interrupted.run(() -> "first");
        boolean[] called = {false};

        try {
            Interrupted thrown = assertThrows(Interrupted.class, () -> interrupted.run(() -> called[0] = true));
            assertTrue(thrown.getCause() instanceof InterruptedException);
            assertTrue(Thread.currentThread().isInterrupted());
            assertFalse(called[0]);
        } finally {
            Thread.interrupted();
        }
    }
}
