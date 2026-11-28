import type { LngLatBoundsLike, Map as MapLibreMap, PaddingOptions } from 'maplibre-gl';
import type { Place } from '../plan/planStore';

/** Zoom level used when centring the map on a chosen place. */
const PLACE_ZOOM = 11;
/** Margin in pixels kept around the tour when zooming to it; wider at the top right, where the map controls are. */
const TOUR_PADDING: PaddingOptions = { top: 90, right: 100, bottom: 60, left: 60 };

/** A map view: centre as [longitude, latitude] and zoom level. */
export type MapView = { center: [number, number]; zoom: number };

/** The part of the MapLibre map the navigator needs. */
export type NavigableMap = Pick<MapLibreMap, 'getCenter' | 'getZoom' | 'easeTo' | 'fitBounds'>;

/**
 * The only code that moves the map by itself. Before each move it remembers the current view,
 * so the user can go back to it; it keeps one view, not a history.
 */
export interface MapNavigator {
  /** Centres the map on the place at city zoom. */
  centerOn(place: Place): void;
  /** Fits the map to all given places with a margin; does nothing without places. */
  zoomToTour(places: Place[]): void;
  /** Returns to the view remembered before the last move, if any. */
  back(): void;
  /** Tells whether there is a remembered view to go back to. */
  canGoBack(): boolean;
  /** Registers a listener for changes of {@link canGoBack}; returns a function that unregisters it. */
  onChange(listener: () => void): () => void;
}

/** Creates a navigator that moves the given map. */
export function createMapNavigator(map: NavigableMap): MapNavigator {
  let previous: MapView | undefined;
  const listeners = new Set<() => void>();

  const setPrevious = (view: MapView | undefined): void => {
    const changed = (previous === undefined) !== (view === undefined);
    previous = view;
    if (changed) {
      listeners.forEach((listener) => listener());
    }
  };
  const rememberCurrentView = (): void => {
    const { lng, lat } = map.getCenter();
    setPrevious({ center: [lng, lat], zoom: map.getZoom() });
  };

  return {
    centerOn: (place) => {
      rememberCurrentView();
      map.easeTo({ center: [place.longitude, place.latitude], zoom: PLACE_ZOOM });
    },
    zoomToTour: (places) => {
      if (places.length === 0) {
        return;
      }
      rememberCurrentView();
      map.fitBounds(boundsOf(places), { padding: TOUR_PADDING, maxZoom: PLACE_ZOOM });
    },
    back: () => {
      if (previous) {
        const view = previous;
        setPrevious(undefined);
        map.easeTo(view);
      }
    },
    canGoBack: () => previous !== undefined,
    onChange: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function boundsOf(places: Place[]): LngLatBoundsLike {
  const longitudes = places.map((place) => place.longitude);
  const latitudes = places.map((place) => place.latitude);
  return [
    [Math.min(...longitudes), Math.min(...latitudes)],
    [Math.max(...longitudes), Math.max(...latitudes)],
  ];
}
