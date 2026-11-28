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
 * Fake Nominatim for tests: a WireMock server answering {@code /search} and {@code /reverse} with
 * canned answers. Known search places ({@code zürich, bern, sion, genève, lausanne, thun, biel})
 * answer with their file in {@code fake-nominatim/}, {@code broken} answers 500, {@code slow} answers
 * after two seconds, every other query answers an empty list. {@code /reverse} answers Spiez for any
 * position, except {@code 46.758,7.628} (Thun), {@code 46.9,7.1} (nothing found) and latitude
 * {@code 1.234} (500). Points the application's Nominatim client at itself.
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
        server.stubFor(get(urlPathEqualTo("/reverse")).atPriority(10).willReturn(json("reverse-spiez")));
        server.stubFor(reverse("46.758", "7.628").willReturn(json("reverse-thun")));
        server.stubFor(reverse("46.9", "7.1").willReturn(json("reverse-none")));
        server.stubFor(get(urlPathEqualTo("/reverse")).atPriority(1)
                .withQueryParam("lat", equalTo("1.234")).willReturn(aResponse().withStatus(500)));
        return Map.of(
                "quarkus.rest-client.nominatim.url", server.baseUrl(),
                "quarkus.rest-client.nominatim.read-timeout", "1000");
    }

    private static MappingBuilder search(String query) {
        return get(urlPathEqualTo("/search")).atPriority(1).withQueryParam("q", equalTo(query));
    }

    private static MappingBuilder reverse(String lat, String lon) {
        return get(urlPathEqualTo("/reverse")).atPriority(1)
                .withQueryParam("lat", equalTo(lat)).withQueryParam("lon", equalTo(lon));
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
