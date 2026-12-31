package ch.tourplaner;

import static com.github.tomakehurst.wiremock.client.WireMock.aResponse;
import static com.github.tomakehurst.wiremock.client.WireMock.any;
import static com.github.tomakehurst.wiremock.client.WireMock.anyUrl;
import static com.github.tomakehurst.wiremock.client.WireMock.get;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.options;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.MappingBuilder;
import com.github.tomakehurst.wiremock.extension.ResponseTransformerV2;
import com.github.tomakehurst.wiremock.http.Response;
import com.github.tomakehurst.wiremock.stubbing.ServeEvent;
import io.quarkus.test.common.QuarkusTestResourceLifecycleManager;
import java.time.Duration;
import java.util.Map;

/**
 * Fake BRouter for tests: a WireMock server that by default answers a way straight from the first to the
 * last requested point, with one point in the middle. Tests add {@link #busy} and {@link #noPath} stubs.
 * Points the application's BRouter client at itself and shortens the waits between attempts. The
 * application caches ways as long as it runs, so tests that count requests use points of their own.
 */
public class FakeBRouter implements QuarkusTestResourceLifecycleManager {

    private static final String STRAIGHT_WAY = "straight-way";

    private WireMockServer server;

    /** Answers the straight way between the requested points. */
    private static final class StraightWay implements ResponseTransformerV2 {

        @Override
        public String getName() {
            return STRAIGHT_WAY;
        }

        @Override
        public boolean applyGlobally() {
            return false;
        }

        @Override
        public Response transform(Response response, ServeEvent event) {
            String[] points = event.getRequest().queryParameter("lonlats").firstValue().split("\\|");
            double[] from = lonLat(points[0]);
            double[] to = lonLat(points[1]);
            double[] middle = {(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 0.01};
            String body = "{\"type\":\"FeatureCollection\",\"features\":[{\"type\":\"Feature\",\"geometry\":"
                    + "{\"type\":\"LineString\",\"coordinates\":[" + point(from) + "," + point(middle) + ","
                    + point(to) + "]}}]}";
            return Response.Builder.like(response).but().body(body).build();
        }

        private static double[] lonLat(String text) {
            String[] parts = text.split(",");
            return new double[] {Double.parseDouble(parts[0]), Double.parseDouble(parts[1])};
        }

        private static String point(double[] lonLat) {
            return "[" + lonLat[0] + "," + lonLat[1] + ",540.0]";
        }
    }

    @Override
    public Map<String, String> start() {
        server = new WireMockServer(options().dynamicPort().extensions(new StraightWay()));
        server.start();
        reset(server);
        return Map.of(
                "quarkus.rest-client.brouter.url", server.baseUrl(),
                "tourplaner.routing.brouter.first-retry-delay", "10ms");
    }

    /**
     * Forgets all stubs and requests of the server and answers straight ways again.
     *
     * @param server the fake server
     */
    public static void reset(WireMockServer server) {
        server.resetAll();
        server.stubFor(any(anyUrl()).atPriority(10).willReturn(aResponse().withStatus(404)));
        server.stubFor(slow(Duration.ZERO).atPriority(5));
    }

    /**
     * Stub answering the straight way after a delay.
     *
     * @param delay time until the answer
     * @return the stub
     */
    public static MappingBuilder slow(Duration delay) {
        return get(urlPathEqualTo("/brouter")).atPriority(1).willReturn(aResponse()
                .withHeader("Content-Type", "application/vnd.geo+json; charset=utf-8")
                .withFixedDelay((int) delay.toMillis())
                .withTransformers(STRAIGHT_WAY));
    }

    /**
     * Stub dropping every request, as the public server does under load.
     *
     * @return the stub
     */
    public static MappingBuilder busy() {
        return error("operation killed by thread-priority-watchdog after 0 seconds");
    }

    /**
     * Stub saying that no way exists.
     *
     * @return the stub
     */
    public static MappingBuilder noPath() {
        return error("target island detected for section 0");
    }

    private static MappingBuilder error(String text) {
        return get(urlPathEqualTo("/brouter")).atPriority(1).willReturn(aResponse().withStatus(400)
                .withHeader("Content-Type", "text/plain; charset=utf-8").withBody(text));
    }

    @Override
    public void inject(TestInjector testInjector) {
        testInjector.injectIntoFields(server,
                new TestInjector.AnnotatedAndMatchesType(InjectFakeBRouter.class, WireMockServer.class));
    }

    @Override
    public void stop() {
        if (server != null) {
            server.stop();
        }
    }
}
