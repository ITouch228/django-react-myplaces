import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, BackHandler, FlatList, Keyboard, Pressable, StyleSheet, Text, View,
} from 'react-native';
import * as Location from 'expo-location';
import { BottomSheet, ScreenEntrance } from '../components/motion';
import { Button, colors, ErrorText, Field, layout } from '../components/ui';
import {
  hasCoordinates, PlacesMap, type Coordinates, type MapControls, type MapViewport,
} from '../components/PlacesMap';
import type { PlaceSummary } from '../domain/places';
import { listPlaces } from '../storage/placesRepository';
import { useRead } from './useRead';

type Props = {
  placeToLocate?: PlaceSummary;
  onPointSelected: (coordinates: Coordinates) => void;
  onOpen: (place: PlaceSummary) => void;
  onCheck: (place: PlaceSummary) => void;
  query: string;
  onQuery: (query: string) => void;
  initialViewport?: MapViewport;
  onViewport: (viewport: MapViewport) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  reducedMotion: boolean;
};

export default function PlacesScreen({
  placeToLocate, onPointSelected, onOpen, onCheck, query, onQuery, initialViewport, onViewport,
  selectedId, onSelect, reducedMotion,
}: Props) {
  const { data, failed, reload } = useRead(listPlaces);
  const map = useRef<MapControls>(null);
  const start = useRef(initialViewport);
  const active = useRef(true);
  const [listOpen, setListOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const picking = creating || Boolean(placeToLocate);
  const [mapReady, setMapReady] = useState(false);
  const [tilesAvailable, setTilesAvailable] = useState<boolean>();
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string>();
  const selected = data?.find((place) => place.id === selectedId && hasCoordinates(place));
  const term = query.trim().toLocaleLowerCase('ru-RU');
  const places = data?.filter((place) => [place.name, place.address]
    .some((value) => value.toLocaleLowerCase('ru-RU').includes(term)));

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (listOpen) closeList();
      else if (placeToLocate) return false;
      else if (picking) setCreating(false);
      else if (selected) onSelect(null);
      else return false;
      return true;
    });
    return () => subscription.remove();
  }, [listOpen, picking, placeToLocate, selected, onSelect]);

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
      onSelect(null);
      map.current?.focus(position.coords, true);
    } catch {
      if (active.current) setLocationError('Не удалось определить местоположение. Проверь GPS и повтори.');
    } finally {
      if (active.current) setLocating(false);
    }
  }

  function closeList() {
    Keyboard.dismiss();
    setListOpen(false);
  }

  function startPicking() {
    closeList();
    onSelect(null);
    setCreating(true);
  }

  function selectPlace(place: PlaceSummary) {
    closeList();
    if (!hasCoordinates(place)) {
      onSelect(null);
      onOpen(place);
      return;
    }
    onSelect(place.id);
    map.current?.focus(place);
  }

  return (
    <View style={styles.screen}>
      <View style={styles.mapFrame} accessible={false} accessibilityElementsHidden={listOpen}
        importantForAccessibility={listOpen ? 'no-hide-descendants' : 'auto'}>
        <PlacesMap ref={map} places={data ?? (failed ? [] : undefined)} selectedId={selectedId}
          initialViewport={start.current} onViewport={onViewport} reducedMotion={reducedMotion}
          onSelect={(id) => { if (!picking && !listOpen) onSelect(id); }}
          onBackground={() => onSelect(null)}
          onPoint={(point) => { if (picking) onPointSelected(point); }}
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
          <View style={styles.preview}>
            <ScreenEntrance key={selected.id} reduced={reducedMotion}>
              <View style={[layout.card, styles.previewCard]}>
                <View style={styles.sectionHeader}>
                  <View style={styles.pinBadge}><Text style={styles.pinLabel}>⌖</Text></View>
                  <View style={styles.placeText}>
                    <Text accessibilityRole="header" numberOfLines={2} style={layout.heading}>{selected.name}</Text>
                    {!!selected.address && <Text numberOfLines={2} style={layout.muted}>{selected.address}</Text>}
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel="Закрыть карточку"
                    onPress={() => onSelect(null)} style={styles.dismiss}>
                    <Text style={styles.closeText}>×</Text>
                  </Pressable>
                </View>
                <View style={layout.row}>
                  <Button label="Подробнее" variant="secondary" onPress={() => onOpen(selected)} />
                  <Button label="+ Чек" onPress={() => onCheck(selected)} />
                </View>
              </View>
            </ScreenEntrance>
          </View>
        )}
      </View>

      {picking ? (
        <View style={styles.dock} accessibilityElementsHidden={listOpen}
          importantForAccessibility={listOpen ? 'no-hide-descendants' : 'auto'}>
          <Text accessibilityRole="header" style={layout.heading}>
            {placeToLocate ? `Точка для «${placeToLocate.name}»` : 'Новое место'}
          </Text>
          <Text style={layout.muted}>
            {mapReady ? 'Передвинь карту, чтобы совместить крестик с точкой.' : 'Загружаем карту…'}
          </Text>
          <View style={layout.row}>
            {!placeToLocate && <Button label="Отмена" variant="secondary" onPress={() => setCreating(false)} />}
            <Button label="Выбрать точку" onPress={() => map.current?.pick()} disabled={!mapReady} />
          </View>
        </View>
      ) : (
        <View style={[styles.dock, styles.dockActions]} accessibilityElementsHidden={listOpen}
          importantForAccessibility={listOpen ? 'no-hide-descendants' : 'auto'}>
          <View style={styles.dockButton}>
            <Button label={`Мои места${data ? ` (${data.length})` : ''}`}
              variant="secondary" onPress={() => setListOpen(true)} />
          </View>
          <View style={styles.dockButton}>
            <Button label="+ Добавить место" onPress={startPicking} disabled={!data} />
          </View>
        </View>
      )}
      <BottomSheet open={listOpen} onClose={closeList} reduced={reducedMotion} style={styles.sheet}>
        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={[layout.title, styles.sheetTitle]}>Мои места</Text>
          <Button label="К карте" variant="secondary" onPress={closeList} />
        </View>
        {Boolean(data?.length) && (
          <View style={styles.searchRow}>
            <View style={styles.placeText}>
              <Field label="Поиск по местам" placeholder="Название или адрес" value={query}
                onChangeText={onQuery} returnKeyType="search" />
            </View>
            {!!query && (
              <Pressable accessibilityRole="button" accessibilityLabel="Очистить поиск"
                onPress={() => onQuery('')} style={styles.dismiss}>
                <Text style={styles.closeText}>×</Text>
              </Pressable>
            )}
          </View>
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
        <FlatList style={styles.listBody} data={places ?? []} keyExtractor={(place) => place.id}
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
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  mapFrame: { flex: 1, position: 'relative', backgroundColor: colors.background },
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
  preview: { position: 'absolute', left: 14, right: 14, bottom: 28 },
  previewCard: { elevation: 5 },
  crosshair: {
    position: 'absolute', top: '50%', left: '50%', width: 32, height: 32,
    marginLeft: -16, marginTop: -16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#ffffffda', borderRadius: 16, borderWidth: 2, borderColor: colors.accent,
  },
  crosshairHorizontal: { position: 'absolute', width: 18, height: 2, backgroundColor: colors.accent },
  crosshairVertical: { position: 'absolute', width: 2, height: 18, backgroundColor: colors.accent },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, height: '88%',
    backgroundColor: colors.background, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 8, elevation: 8,
  },
  searchRow: { flexDirection: 'row', alignItems: 'flex-end' },
  sheetTitle: { flex: 1, fontSize: 24 },
  listBody: { flex: 1 },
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
  dock: {
    paddingHorizontal: 14, paddingVertical: 12, gap: 8,
    backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border,
  },
  dockActions: { flexDirection: 'row', gap: 8 },
  dockButton: { flex: 1 },
});
