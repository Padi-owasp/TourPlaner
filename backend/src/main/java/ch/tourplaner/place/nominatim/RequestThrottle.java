package ch.tourplaner.place.nominatim;

import ch.tourplaner.place.domain.GeocoderUnavailableException;
import java.time.Duration;
import java.util.function.LongSupplier;
import java.util.function.Supplier;

/**
 * Spaces calls apart: each call starts at least one interval after the previous call ended.
 * Concurrent callers wait in line; nobody is rejected.
 */
class RequestThrottle {

    /** Blocks the current thread; replaceable so tests need not really wait. */
    @FunctionalInterface
    interface Sleeper {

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
    private boolean hasRun;
    private long lastEndNanos;

    /**
     * Creates a throttle.
     *
     * @param interval minimum time between the end of one call and the start of the next
     * @param nanoClock monotonic clock in nanoseconds
     * @param sleeper used to wait
     */
    RequestThrottle(Duration interval, LongSupplier nanoClock, Sleeper sleeper) {
        this.intervalNanos = interval.toNanos();
        this.nanoClock = nanoClock;
        this.sleeper = sleeper;
    }

    /**
     * Creates the throttle for the public Nominatim service: one call per second.
     *
     * @return a throttle using the system clock and {@link Thread#sleep}
     */
    static RequestThrottle oncePerSecond() {
        return new RequestThrottle(
                Duration.ofSeconds(1), System::nanoTime, nanos -> Thread.sleep(Duration.ofNanos(nanos)));
    }

    /**
     * Runs the call once the interval since the previous call's end has passed. A failed call
     * counts like a successful one.
     *
     * @param call the call to run
     * @param <T> result type
     * @return the call's result
     * @throws GeocoderUnavailableException if the wait is interrupted; the call is not made
     */
    synchronized <T> T run(Supplier<T> call) {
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
            throw new GeocoderUnavailableException("Interrupted while waiting for the place search", e);
        }
    }
}
