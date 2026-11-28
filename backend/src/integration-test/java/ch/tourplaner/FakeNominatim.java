package ch.tourplaner;

import static com.github.tomakehurst.wiremock.client.WireMock.aResponse;
import static com.github.tomakehurst.wiremock.client.WireMock.equalTo;
import static com.github.tomakehurst.wiremock.client.WireMock.get;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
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
 * Fake Nominatim for tests: a WireMock server answering {@code /search} with canned answers.
 * Known places ({@code zürich, bern, sion, genève, lausanne, thun, biel}) answer with their file in
 * {@code fake-nominatim/}, {@code broken} answers 500, {@code slow} answers after two seconds, every
 * other query answers an empty list. Points the application's Nominatim client at itself.
 */
public class FakeNominatim implements QuarkusTestResourceLifecycleManager {

    private static final Map<String, String> PLACES = Map.of(
            "zürich", "zurich", "bern", "bern", "sion", "sion", "genève", "geneve",
            "lausanne", "lausanne", "thun", "thun", "biel", "biel");

    private WireMockServer server;

    @Override
    public Map<String, String> start() {
        server = new WireMockServer(options().dynamicPort());
        server.start();
        server.stubFor(get(urlPathEqualTo("/search")).atPriority(10).willReturn(json("empty")));
        PLACES.forEach((query, file) -> server.stubFor(search(query).willReturn(json(file))));
        server.stubFor(search("broken").willReturn(aResponse().withStatus(500)));
        server.stubFor(search("slow").willReturn(json("empty").withFixedDelay(2000)));
        return Map.of(
                "quarkus.rest-client.nominatim.url", server.baseUrl(),
                "quarkus.rest-client.nominatim.read-timeout", "1000");
    }

    private static MappingBuilder search(String query) {
        return get(urlPathEqualTo("/search")).atPriority(1).withQueryParam("q", equalTo(query));
    }

    private static ResponseDefinitionBuilder json(String file) {
        return aResponse().withHeader("Content-Type", "application/json").withBody(read(file));
    }

    private static String read(String file) {
        try (InputStream in = FakeNominatim.class.getResourceAsStream("/fake-nominatim/" + file + ".json")) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException("Cannot read fake answer " + file, e);
        }
    }

    @Override
    public void inject(TestInjector testInjector) {
        testInjector.injectIntoFields(server,
                new TestInjector.AnnotatedAndMatchesType(InjectFakeNominatim.class, WireMockServer.class));
    }

    @Override
    public void stop() {
        if (server != null) {
            server.stop();
        }
    }
}
