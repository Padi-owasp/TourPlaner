package ch.tourplaner.place.nominatim;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ch.tourplaner.place.domain.Place;
import tools.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

/** Unit tests for {@link NominatimPlaceMapper}. */
class NominatimPlaceMapperTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    private static Place map(String json) throws Exception {
        return NominatimPlaceMapper.toPlace(JSON.readValue(json, NominatimResult.class));
    }

    @Test
    void mapsCityToPlace() throws Exception {
        Place place = map("""
                {"place_id": 297117735, "licence": "Data OpenStreetMap contributors", "osm_type": "relation",
                 "lat": "46.9484742", "lon": "7.4521749", "category": "boundary", "type": "administrative",
                 "place_rank": 12, "addresstype": "city", "name": "Bern",
                 "display_name": "Bern, Bern-Mittelland, Bern, Switzerland",
                 "address": {"city": "Bern", "county": "Bern-Mittelland", "state": "Bern",
                             "ISO3166-2-lvl4": "CH-BE", "country": "Switzerland", "country_code": "ch"},
                 "boundingbox": ["46.8", "47.0", "7.3", "7.6"]}
                """);

        assertEquals(new Place("Bern", "City", "Switzerland", 46.9484742, 7.4521749), place);
    }

    @Test
    void typeIsCapitalizedAddressType() throws Exception {
        assertEquals("Village", map("""
                {"name": "X", "addresstype": "village", "lat": "1", "lon": "2"}
                """).type());
        assertEquals("Place", map("""
                {"name": "X", "lat": "1", "lon": "2"}
                """).type());
    }

    @Test
    void areaSkipsMissingParts() throws Exception {
        assertEquals("Switzerland", map("""
                {"name": "X", "lat": "1", "lon": "2", "address": {"country": "Switzerland"}}
                """).area());
        assertEquals("", map("""
                {"name": "X", "lat": "1", "lon": "2"}
                """).area());
    }

    @Test
    void areaJoinsStateAndCountry() throws Exception {
        assertEquals("Lower Saxony, Germany", map("""
                {"name": "X", "lat": "1", "lon": "2",
                 "address": {"state": "Lower Saxony", "country": "Germany"}}
                """).area());
    }

    @Test
    void nameFallsBackToFirstPartOfDisplayName() throws Exception {
        assertEquals("Col du Pillon", map("""
                {"name": " ", "display_name": "Col du Pillon, Ormont-Dessus, Vaud, Switzerland",
                 "lat": "1", "lon": "2"}
                """).name());
    }

    @Test
    void missingOrUnparseableCoordinatesAreMalformed() {
        assertThrows(MalformedNominatimResultException.class, () -> map("""
                {"name": "X", "lon": "2"}
                """));
        assertThrows(MalformedNominatimResultException.class, () -> map("""
                {"name": "X", "lat": "north", "lon": "2"}
                """));
    }

    @Test
    void missingNameAndDisplayNameIsMalformed() {
        assertThrows(MalformedNominatimResultException.class, () -> map("""
                {"lat": "1", "lon": "2"}
                """));
    }

    @Test
    void mapsReverseAnswer() throws Exception {
        Place place = map("""
                {"place_id": 1, "lat": "46.7579", "lon": "7.6280", "category": "boundary", "type": "administrative",
                 "addresstype": "city", "name": "Thun", "display_name": "Thun, Bern, Switzerland",
                 "address": {"city": "Thun", "state": "Bern", "country": "Switzerland"}}
                """);

        assertEquals(new Place("Thun", "City", "Bern, Switzerland", 46.7579, 7.628), place);
    }
}
