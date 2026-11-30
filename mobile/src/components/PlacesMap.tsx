import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Linking, StyleSheet } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { PlaceSummary } from '../domain/places';
import { mapDocument } from './mapDocument';

export type Coordinates = { latitude: number; longitude: number };
export type MapViewport = Coordinates & { zoom: number };
export type MapControls = {
  focus: (point: Coordinates, location?: boolean) => void;
  zoom: (delta: 1 | -1) => void;
  pick: () => void;
  retry: () => void;
};

export function hasCoordinates(place: PlaceSummary): place is PlaceSummary & Coordinates {
  return place.latitude !== null && place.longitude !== null;
}

type Props = {
  places?: PlaceSummary[];
  selectedId: string | null;
  initialViewport?: MapViewport;
  onViewport: (viewport: MapViewport) => void;
  onPoint: (point: Coordinates) => void;
  onSelect: (id: string) => void;
  onBackground: () => void;
  onTiles: (available: boolean) => void;
  onReady: (ready: boolean) => void;
  reducedMotion: boolean;
};

const source = { html: mapDocument };

export const PlacesMap = forwardRef<MapControls, Props>(function PlacesMap({
  places, selectedId, initialViewport, onViewport, onPoint, onSelect, onBackground, onTiles, onReady, reducedMotion,
}, ref) {
  const webView = useRef<WebView<object>>(null);
  const [ready, setReady] = useState(false);

  function command(method: string, argument?: unknown) {
    webView.current?.injectJavaScript(
      `window.myPlacesMap?.${method}(${argument === undefined ? '' : JSON.stringify(argument)}); true;`,
    );
  }

  useImperativeHandle(ref, () => ({
    focus: ({ latitude, longitude }, location) => command('focus', { latitude, longitude, location, animate: !reducedMotion }),
    zoom: (delta) => command('zoom', { delta, animate: !reducedMotion }),
    pick: () => command('pick'),
    retry: () => {
      if (ready) command('retry');
      else webView.current?.reload();
    },
  }));

  useEffect(() => {
    if (!ready) return;
    command('sync', {
      ready: Boolean(places),
      viewport: initialViewport,
      selectedId,
      markers: (places ?? []).filter(hasCoordinates).map((place) => ({
        id: place.id, name: place.name, latitude: place.latitude, longitude: place.longitude,
        rating: place.averageRating,
      })),
    });
  }, [initialViewport, places, ready, selectedId]);

  function receive(event: WebViewMessageEvent) {
    let message;
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (!message || typeof message !== 'object') return;
    switch (message.type) {
      case 'ready':
        setReady(true);
        onReady(true);
        break;
      case 'place': if (typeof message.id === 'string') onSelect(message.id); break;
      case 'background': onBackground(); break;
      case 'tiles': if (typeof message.available === 'boolean') onTiles(message.available); break;
      case 'attribution':
        void Linking.openURL('https://www.openstreetmap.org/copyright').catch(() => undefined);
        break;
      case 'point':
      case 'viewport': {
        const { latitude, longitude, zoom } = message;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
          Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return;
        if (message.type === 'point') onPoint({ latitude, longitude });
        else if (Number.isFinite(zoom) && zoom >= 2 && zoom <= 19) onViewport({ latitude, longitude, zoom });
        break;
      }
    }
  }

  return (
    <WebView<object>
      ref={webView}
      source={source}
      style={styles.map}
      containerStyle={styles.map}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={(request) => request.url === 'about:blank'}
      onMessage={receive}
      onLoadStart={() => {
        setReady(false);
        onReady(false);
      }}
      onError={() => onTiles(false)}
      userAgent="MyPlacesMobile/0.2 (+https://github.com/ITouch228/django-react-myplaces)"
      scrollEnabled={false}
      overScrollMode="never"
      setSupportMultipleWindows={false}
      allowFileAccess={false}
    />
  );
});

const styles = StyleSheet.create({
  map: { flex: 1, backgroundColor: '#e8eef5' },
});
