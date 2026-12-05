package ch.tourplaner.throttle;

import java.time.Duration;
import java.util.function.Function;
import java.util.function.LongSupplier;
import java.util.function.Supplier;

/**
 * Spaces calls apart: each call starts at least one interval after the previous call ended.
 * Concurrent callers wait in line; nobody is rejected.
 */
public class RequestThrottle {

    /** Blocks the current thread; replaceable so tests need not really wait. */
    @FunctionalInterface
    public interface Sleeper {

        /**
         * Sleeps for the given time.
         *
         * @param nanos time to sleep in nanoseconds
         * @throws InterruptedException if the thread is interrupted while sleeping
         */
        void sleepNanos(long nanos) throws InterruptedException;
    }

    private final long intervalNanos;
    private final LongSupplier nanoClock;
    private final Sleeper sleeper;
    private final Function<InterruptedException, RuntimeException> onInterrupt;
    private boolean hasRun;
    private long lastEndNanos;

    /**
     * Creates a throttle.
     *
     * @param interval    minimum time between the end of one call and the start of the next
     * @param nanoClock   monotonic clock in nanoseconds
     * @param sleeper     used to wait
     * @param onInterrupt creates the exception thrown when the wait is interrupted
     */
    public RequestThrottle(Duration interval, LongSupplier nanoClock, Sleeper sleeper,
            Function<InterruptedException, RuntimeException> onInterrupt) {
        this.intervalNanos = interval.toNanos();
        this.nanoClock = nanoClock;
        this.sleeper = sleeper;
        this.onInterrupt = onInterrupt;
    }

    /**
     * Creates a throttle using the system clock and {@link Thread#sleep}.
     *
     * @param interval    minimum time between the end of one call and the start of the next
     * @param onInterrupt creates the exception thrown when the wait is interrupted
     * @return the throttle
     */
    public static RequestThrottle every(Duration interval, Function<InterruptedException, RuntimeException> onInterrupt) {
        return new RequestThrottle(interval, System::nanoTime, nanos -> Thread.sleep(Duration.ofNanos(nanos)), onInterrupt);
    }

    /**
     * Runs the call once the interval since the previous call's end has passed. A failed call
     * counts like a successful one.
     *
     * @param call the call to run
     * @param <T> result type
     * @return the call's result
     * @throws RuntimeException the exception made by {@code onInterrupt} if the wait is interrupted; the call is not made
     */
    public synchronized <T> T run(Supplier<T> call) {
        waitForTurn();
        try {
            return call.get();
        } finally {
            lastEndNanos = nanoClock.getAsLong();
            hasRun = true;
        }
    }

    private void waitForTurn() {
        if (!hasRun) {
            return;
        }
        long waitNanos = lastEndNanos + intervalNanos - nanoClock.getAsLong();
        if (waitNanos <= 0) {
            return;
        }
        try {
            sleeper.sleepNanos(waitNanos);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw onInterrupt.apply(e);
        }
    }
}
