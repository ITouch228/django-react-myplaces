import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { hasCoordinates, type Coordinates, type MapViewport } from './src/components/PlacesMap';
import { ScreenEntrance, useReducedMotion } from './src/components/motion';
import { Button, colors, layout } from './src/components/ui';
import type { Check, PlaceSummary } from './src/domain/places';
import CheckFormScreen from './src/screens/CheckFormScreen';
import PlaceFormScreen from './src/screens/PlaceFormScreen';
import PlaceScreen from './src/screens/PlaceScreen';
import PlacesScreen from './src/screens/PlacesScreen';

type Route =
  | { screen: 'places'; placeToLocate?: PlaceSummary }
  | { screen: 'place'; place: PlaceSummary }
  | { screen: 'placeForm'; place?: never; coordinates: Coordinates }
  | { screen: 'placeForm'; place: PlaceSummary; coordinates?: Coordinates }
  | { screen: 'checkForm'; place: PlaceSummary; check?: Check };

export default function App() {
  const [route, setRoute] = useState<Route>({ screen: 'places' });
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const reducedMotion = useReducedMotion();
  const viewport = useRef<MapViewport>(undefined);

  const back = useCallback(() => {
    if (route.screen === 'places') {
      if (!route.placeToLocate) return false;
      setRoute({ screen: 'place', place: route.placeToLocate });
      return true;
    }
    if ((route.screen === 'placeForm' || route.screen === 'checkForm') && route.place) {
      setRoute({ screen: 'place', place: route.place });
    } else {
      setRoute({ screen: 'places' });
    }
    return true;
  }, [route]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', back);
    return () => subscription.remove();
  }, [back]);

  function finishAction(destination: Route) {
    setRoute((current) => current === route ? destination : current);
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="dark-content" />
        <View style={styles.header}>
          {(route.screen !== 'places' || route.placeToLocate) && <Button label="Назад" variant="secondary" onPress={back} />}
          <View style={styles.brandMark}><Text style={styles.brandIcon}>⌖</Text></View>
          <Text style={styles.brand}>MyPlaces</Text>
        </View>
        <KeyboardAvoidingView style={styles.content} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScreenEntrance key={route.screen} reduced={reducedMotion} style={styles.content}>
            {route.screen === 'places' && (
              <PlacesScreen query={query} onQuery={setQuery} reducedMotion={reducedMotion}
                selectedId={selectedId} onSelect={setSelectedId}
                initialViewport={viewport.current} onViewport={(position) => { viewport.current = position; }}
                placeToLocate={route.placeToLocate}
                onPointSelected={(coordinates) => {
                  const place = route.placeToLocate;
                  setRoute(place ? { screen: 'placeForm', place, coordinates } : { screen: 'placeForm', coordinates });
                }}
                onOpen={(place) => setRoute({ screen: 'place', place })}
                onCheck={(place) => setRoute({ screen: 'checkForm', place })} />
            )}
            {route.screen === 'place' && (
              <PlaceScreen place={route.place}
                onEdit={() => {
                  const { place } = route;
                  if (hasCoordinates(place)) {
                    setRoute({ screen: 'placeForm', place });
                  } else {
                    setSelectedId(null);
                    setRoute({ screen: 'places', placeToLocate: place });
                  }
                }}
                onCheck={(check) => setRoute({ screen: 'checkForm', place: route.place, check })}
                onShowMap={() => {
                  const { place } = route;
                  if (hasCoordinates(place)) {
                    viewport.current = { latitude: place.latitude, longitude: place.longitude, zoom: 16 };
                    setSelectedId(place.id);
                  }
                  setRoute({ screen: 'places' });
                }}
                onDeleted={() => {
                  setSelectedId((id) => id === route.place.id ? null : id);
                  finishAction({ screen: 'places' });
                }} />
            )}
            {route.screen === 'placeForm' && (
              <PlaceFormScreen place={route.place} coordinates={route.coordinates}
                onSaved={(place) => finishAction({ screen: 'place', place })} />
            )}
            {route.screen === 'checkForm' && (
              <CheckFormScreen placeId={route.place.id} check={route.check}
                onSaved={() => finishAction({ screen: 'place', place: route.place })} />
            )}
          </ScreenEntrance>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60,
    paddingVertical: 6, paddingHorizontal: 16, backgroundColor: colors.surface,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  brand: { ...layout.heading, color: colors.ink, fontWeight: '800' },
  brandMark: {
    width: 34, height: 34, borderRadius: 11, backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center',
  },
  brandIcon: { color: '#fff', fontSize: 24, lineHeight: 28 },
});
