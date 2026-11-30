import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, BackHandler, FlatList, Pressable, StyleSheet, Text, View,
} from 'react-native';
import * as Location from 'expo-location';
import { Button, colors, ErrorText, Field, layout } from '../components/ui';
import {
  hasCoordinates, PlacesMap, type Coordinates, type MapControls, type MapViewport,
} from '../components/PlacesMap';
import type { PlaceSummary } from '../domain/places';
import { listPlaces } from '../storage/placesRepository';
import { useRead } from './useRead';

type Props = {
  onAdd: (coordinates?: Coordinates) => void;
  onOpen: (place: PlaceSummary) => void;
  onCheck: (place: PlaceSummary) => void;
  query: string;
  onQuery: (query: string) => void;
  initialViewport?: MapViewport;
  onViewport: (viewport: MapViewport) => void;
};

export default function PlacesScreen({
  onAdd, onOpen, onCheck, query, onQuery, initialViewport, onViewport,
}: Props) {
  const { data, failed, reload } = useRead(listPlaces);
  const map = useRef<MapControls>(null);
  const start = useRef(initialViewport);
  const active = useRef(true);
  const [listOpen, setListOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [tilesAvailable, setTilesAvailable] = useState<boolean>();
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string>();
  const selected = data?.find((place) => place.id === selectedId);
  const term = query.trim().toLocaleLowerCase('ru-RU');
  const places = data?.filter((place) => [place.name, place.address]
    .some((value) => value.toLocaleLowerCase('ru-RU').includes(term)));

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (listOpen) setListOpen(false);
      else if (picking) setPicking(false);
      else if (selectedId) setSelectedId(null);
      else return false;
      return true;
    });
    return () => subscription.remove();
  }, [listOpen, picking, selectedId]);

  async function locate() {
    setLocationError(undefined);
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        if (active.current) setLocationError('Разреши геолокацию в настройках телефона или выбери точку вручную.');
        return;
      }
      const position = await Location.getLastKnownPositionAsync({ maxAge: 60_000, requiredAccuracy: 100 })
        ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      if (!active.current) return;
      setSelectedId(null);
      map.current?.focus(position.coords, true);
    } catch {
      if (active.current) setLocationError('Не удалось определить местоположение. Проверь GPS и повтори.');
    } finally {
      if (active.current) setLocating(false);
    }
  }

  function startPicking() {
    setListOpen(false);
    setSelectedId(null);
    setPicking(true);
  }

  function selectPlace(place: PlaceSummary) {
    if (!hasCoordinates(place)) {
      onOpen(place);
      return;
    }
    setListOpen(false);
    setSelectedId(place.id);
    map.current?.focus(place);
  }

  const closeList = () => setListOpen(false);

  return (
    <View style={styles.screen}>
      <View style={[styles.mapFrame, listOpen && styles.mapWithList]}>
        <PlacesMap ref={map} places={data ?? (failed ? [] : undefined)} selectedId={selectedId}
          initialViewport={start.current} onViewport={onViewport}
          onSelect={(id) => { if (!picking && !listOpen) setSelectedId(id); }}
          onBackground={() => setSelectedId(null)}
          onPoint={(point) => { if (picking) onAdd(point); }}
          onTiles={setTilesAvailable} onReady={setMapReady} />
        {!listOpen && (
          <View pointerEvents="box-none" style={styles.mapTop}>
            <View style={styles.mapActions}>
              <View style={styles.action}>
                <Button label={locating ? 'Определяем…' : '◎ Моё местоположение'}
                  variant="surface" onPress={() => void locate()} disabled={locating || !mapReady} />
              </View>
            </View>
            {locationError && (
              <View style={styles.notice}>
                <View style={styles.noticeText}><ErrorText message={locationError} /></View>
                <Pressable accessibilityRole="button" accessibilityLabel="Закрыть уведомление"
                  onPress={() => setLocationError(undefined)} style={styles.dismiss}>
                  <Text style={styles.closeText}>×</Text>
                </Pressable>
              </View>
            )}
            {tilesAvailable === false && (
              <View style={styles.notice}>
                <Text style={[layout.muted, styles.noticeText]}>Подложка карты недоступна</Text>
                <Pressable accessibilityRole="button" onPress={() => map.current?.retry()} style={styles.retry}>
                  <Text style={styles.link}>Повторить</Text>
                </Pressable>
              </View>
            )}
          </View>
        )}
        {picking && mapReady && (
          <View pointerEvents="none" style={styles.crosshair}>
            <View style={styles.crosshairHorizontal} />
            <View style={styles.crosshairVertical} />
          </View>
        )}
        {!listOpen && !selected && mapReady && (
          <View style={styles.zoomControls}>
            <Pressable accessibilityRole="button" accessibilityLabel="Приблизить карту"
              onPress={() => map.current?.zoom(1)} style={[styles.dismiss, styles.zoomIn]}>
              <Text style={styles.zoomLabel}>+</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Отдалить карту"
              onPress={() => map.current?.zoom(-1)} style={styles.dismiss}>
              <Text style={styles.zoomLabel}>−</Text>
            </Pressable>
          </View>
        )}
        {!listOpen && !picking && selected && (
          <View style={[layout.card, styles.preview]}>
            <View style={styles.sectionHeader}>
              <View style={styles.placeText}>
                <Text accessibilityRole="header" numberOfLines={2} style={layout.heading}>{selected.name}</Text>
                {!!selected.address && <Text numberOfLines={2} style={layout.muted}>{selected.address}</Text>}
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Закрыть карточку"
                onPress={() => setSelectedId(null)} style={styles.dismiss}>
                <Text style={styles.closeText}>×</Text>
              </Pressable>
            </View>
            <View style={layout.row}>
              <Button label="Подробнее" variant="secondary" onPress={() => onOpen(selected)} />
              <Button label="+ Чек" onPress={() => onCheck(selected)} />
            </View>
          </View>
        )}
      </View>

      {listOpen ? (
        <View style={styles.sheet}>
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={layout.heading}>Мои места</Text>
            <Button label="К карте" variant="secondary" onPress={closeList} />
          </View>
          {Boolean(data?.length) && (
            <Field label="Поиск по местам" placeholder="Название или адрес" value={query}
              onChangeText={onQuery} returnKeyType="search" />
          )}
          {failed && (
            <>
              <ErrorText message="Не удалось открыть список мест." />
              <Button variant="secondary" label="Повторить" onPress={reload} />
            </>
          )}
          {!data && !failed && <ActivityIndicator color={colors.accent} />}
          {places?.length === 0 && (
            <Text style={layout.muted}>{term ? 'Места не найдены по этому запросу.' : 'Здесь будут твои сохранённые места.'}</Text>
          )}
          {!!query && <Button label="Очистить поиск" variant="secondary" onPress={() => onQuery('')} />}
          <FlatList data={places ?? []} keyExtractor={(place) => place.id}
            keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
            contentContainerStyle={styles.list}
            renderItem={({ item: place }) => (
              <Pressable accessibilityRole="button" onPress={() => selectPlace(place)}
                style={({ pressed }) => [styles.listItem, pressed && styles.pressed]}>
                <View style={styles.pinBadge}><Text style={styles.pinLabel}>⌖</Text></View>
                <View style={styles.placeText}>
                  <Text style={styles.placeName} numberOfLines={2}>{place.name}</Text>
                  {!!place.address && <Text style={layout.muted} numberOfLines={2}>{place.address}</Text>}
                  <Text style={layout.muted}>
                    Чеков: {place.checkCount}
                    {place.averageRating !== null && `  ·  ★ ${place.averageRating.toFixed(1)}`}
                    {!hasCoordinates(place) && '  ·  Без точки'}
                  </Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            )}
          />
          <Button label="+ Добавить место" onPress={startPicking} disabled={!data} />
        </View>
      ) : picking ? (
        <View style={styles.dock}>
          <Text accessibilityRole="header" style={layout.heading}>Новое место</Text>
          <Text style={layout.muted}>
            {mapReady ? 'Передвинь карту, чтобы совместить крестик с точкой.' : 'Можно сохранить место без точки.'}
          </Text>
          <View style={layout.row}>
            <Button label="Отмена" variant="secondary" onPress={() => setPicking(false)} />
            <Button label="Без точки" variant="secondary" onPress={() => onAdd()} />
            <Button label="Выбрать точку" onPress={() => map.current?.pick()} disabled={!mapReady} />
          </View>
        </View>
      ) : (
        <View style={[styles.dock, styles.dockActions]}>
          <View style={styles.dockButton}>
            <Button label={`Мои места${data ? ` (${data.length})` : ''}`}
              variant="secondary" onPress={() => setListOpen(true)} />
          </View>
          <View style={styles.dockButton}>
            <Button label="+ Добавить место" onPress={startPicking} disabled={!data} />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  mapFrame: { flex: 1, position: 'relative', backgroundColor: colors.background },
  mapWithList: { flex: 0.42, minHeight: 92 },
  mapTop: { position: 'absolute', left: 12, top: 12, right: 12, gap: 8 },
  mapActions: { flexDirection: 'row', justifyContent: 'flex-end' },
  action: { flexShrink: 1 },
  notice: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: 6, borderRadius: 12, backgroundColor: colors.surface, paddingLeft: 12, elevation: 1,
  },
  noticeText: { flex: 1 },
  dismiss: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  link: { fontWeight: '700', color: colors.accent },
  closeText: { color: colors.muted, fontSize: 24 },
  zoomControls: {
    position: 'absolute', right: 12, bottom: 28, borderRadius: 12,
    backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, elevation: 2,
  },
  zoomIn: { borderBottomColor: colors.border, borderBottomWidth: 1 },
  zoomLabel: { color: colors.ink, fontSize: 24, fontWeight: '600' },
  preview: { position: 'absolute', left: 12, right: 12, bottom: 28, elevation: 3 },
  crosshair: {
    position: 'absolute', top: '50%', left: '50%', width: 32, height: 32,
    marginLeft: -16, marginTop: -16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#ffffffda', borderRadius: 16, borderWidth: 2, borderColor: colors.accent,
  },
  crosshairHorizontal: { position: 'absolute', width: 18, height: 2, backgroundColor: colors.accent },
  crosshairVertical: { position: 'absolute', width: 2, height: 18, backgroundColor: colors.accent },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sheet: { flex: 1, gap: 9, paddingTop: 8, paddingHorizontal: 16, paddingBottom: 10 },
  list: { gap: 7, paddingBottom: 4 },
  listItem: {
    flexDirection: 'row', alignItems: 'center', gap: 11, padding: 10, borderRadius: 13,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  pinBadge: {
    width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center',
    backgroundColor: colors.tint,
  },
  pinLabel: { color: colors.accent, fontSize: 21, fontWeight: '700' },
  placeText: { flex: 1, gap: 2 },
  placeName: { color: colors.ink, fontWeight: '700', fontSize: 16 },
  chevron: { color: colors.muted, fontSize: 24 },
  pressed: { backgroundColor: colors.tint },
  dock: { paddingHorizontal: 12, paddingVertical: 10, gap: 6, borderTopWidth: 1, borderColor: colors.border },
  dockActions: { flexDirection: 'row', gap: 8 },
  dockButton: { flex: 1 },
});
