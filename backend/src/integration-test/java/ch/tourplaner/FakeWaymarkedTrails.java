package ch.tourplaner;

import static com.github.tomakehurst.wiremock.client.WireMock.aResponse;
import static com.github.tomakehurst.wiremock.client.WireMock.get;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathMatching;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.options;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.MappingBuilder;
import com.github.tomakehurst.wiremock.client.ResponseDefinitionBuilder;
import io.quarkus.test.common.QuarkusTestResourceLifecycleManager;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/**
 * Fake Waymarked Trails for tests: a WireMock server that by default lists no routes and knows no route
 * details (404). Tests add stubs with {@link #listAnswer} and {@link #detailsAnswer}; fixtures are in
 * {@code fake-waymarked/}. Points the application's Waymarked Trails client at itself. The application caches
 * routes as long as it runs, so tests that load a route use a relation id of their own.
 */
public class FakeWaymarkedTrails implements QuarkusTestResourceLifecycleManager {

    private WireMockServer server;

    @Override
    public Map<String, String> start() {
        server = new WireMockServer(options().dynamicPort());
        server.start();
        reset(server);
        return Map.of(
                "quarkus.rest-client.waymarked.url", server.baseUrl(),
                "quarkus.rest-client.waymarked.read-timeout", "2000");
    }

    /**
     * Forgets all stubs and requests of the server and installs the default stubs again.
     *
     * @param server the fake server
     */
    public static void reset(WireMockServer server) {
        server.resetAll();
        server.stubFor(get(urlPathEqualTo("/list/by_area")).atPriority(10).willReturn(json("{\"results\":[]}")));
        server.stubFor(get(urlPathMatching("/details/relation/\\d+")).atPriority(10)
                .willReturn(aResponse().withStatus(404)));
    }

    /**
     * Stub answering the area list with a fixture.
     *
     * @param file fixture name in {@code fake-waymarked/}, without directory
     * @return the stub
     */
    public static MappingBuilder listAnswer(String file) {
        return get(urlPathEqualTo("/list/by_area")).atPriority(1).willReturn(json(read(file)));
    }

    /**
     * Stub answering the details of one relation with a fixture.
     *
     * @param id   relation id asked for
     * @param file fixture name in {@code fake-waymarked/}, without directory
     * @return the stub
     */
    public static MappingBuilder detailsAnswer(long id, String file) {
        return get(urlPathEqualTo("/details/relation/" + id)).atPriority(1).willReturn(json(read(file)));
    }

    /**
     * Stub answering the area list with the single route "8 Aare-Route" under the relation id.
     *
     * @param id relation id of the listed route
     * @return the stub
     */
    public static MappingBuilder listAareRoute(long id) {
        return get(urlPathEqualTo("/list/by_area")).atPriority(1).willReturn(json(
                "{\"results\":[{\"type\":\"relation\",\"id\":" + id
                        + ",\"ref\":\"8\",\"name\":\"Aare-Route\",\"group\":\"NAT\"}]}"));
    }

    /**
     * Stub failing the area list with a server error.
     *
     * @return the stub
     */
    public static MappingBuilder listFailure() {
        return get(urlPathEqualTo("/list/by_area")).atPriority(1).willReturn(aResponse().withStatus(500));
    }

    private static ResponseDefinitionBuilder json(String body) {
        return aResponse().withHeader("Content-Type", "application/json").withBody(body);
    }

    private static String read(String file) {
        try (InputStream in = FakeWaymarkedTrails.class.getResourceAsStream("/fake-waymarked/" + file)) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException("Cannot read fake answer " + file, e);
        }
    }

    @Override
    public void inject(TestInjector testInjector) {
        testInjector.injectIntoFields(server,
                new TestInjector.AnnotatedAndMatchesType(InjectFakeWaymarkedTrails.class, WireMockServer.class));
    }

    @Override
    public void stop() {
        if (server != null) {
            server.stop();
        }
    }
}
