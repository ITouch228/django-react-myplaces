import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import type { Coordinates } from '../components/PlacesMap';
import { Button, ErrorText, Field, layout, Page } from '../components/ui';
import { parseCoordinates, type PlaceSummary } from '../domain/places';
import { savePlace } from '../storage/placesRepository';
import { useAddressLookup } from './useAddressLookup';
import { FormError, useSave } from './useSave';

export default function PlaceFormScreen({ place, coordinates, onSaved }: {
  place?: PlaceSummary;
  coordinates?: Coordinates;
  onSaved: (place: PlaceSummary) => void;
}) {
  const [name, setName] = useState(place?.name ?? '');
  const address = useAddressLookup(place?.address ?? '', place ? undefined : coordinates);
  const [latitude, setLatitude] = useState(coordinates?.latitude.toFixed(6) ?? place?.latitude?.toString() ?? '');
  const [longitude, setLongitude] = useState(coordinates?.longitude.toFixed(6) ?? place?.longitude?.toString() ?? '');
  const [showCoordinates, setShowCoordinates] = useState(false);
  const [coordinateError, setCoordinateError] = useState<string>();
  const { busy, error, save } = useSave();

  function findAddress() {
    try {
      const point = parseCoordinates(latitude, longitude);
      if (point.latitude !== null && point.longitude !== null) {
        void address.lookup({ latitude: point.latitude, longitude: point.longitude }, true);
      }
    } catch (failure) {
      setCoordinateError((failure as Error).message);
    }
  }

  function updateCoordinate(value: string, update: (value: string) => void) {
    address.changePoint();
    setCoordinateError(undefined);
    update(value);
  }

  function submit() {
    void save(async () => {
      if (!name.trim()) throw new FormError('Введи название места.');
      let coordinates;
      try {
        coordinates = parseCoordinates(latitude, longitude);
      } catch (failure) {
        throw new FormError((failure as Error).message);
      }
      address.cancelLookup();
      const input = { name: name.trim(), address: address.value.trim(), ...coordinates };
      const id = await savePlace(input, place?.id);
      onSaved({ id, ...input, checkCount: place?.checkCount ?? 0, averageRating: place?.averageRating ?? null });
    });
  }

  const message = coordinateError ?? error;

  return (
    <Page>
      <Text accessibilityRole="header" style={layout.title}>{place ? 'Редактировать место' : 'Новое место'}</Text>
      <View style={[layout.card, styles.form]}>
        <Field label="Название" value={name} onChangeText={setName} maxLength={200} editable={!busy} />
        <Field label="Адрес" placeholder="Необязательно" value={address.value}
          onChangeText={address.enterAddress} editable={!busy} />
        {address.status === 'looking' && (
          <Text accessibilityLiveRegion="polite" style={layout.muted}>Ищем адрес выбранной точки…</Text>
        )}
        {address.status === 'found' && (
          <Text accessibilityLiveRegion="polite" style={layout.muted}>Адрес по точке. Его можно уточнить.</Text>
        )}
        {address.status === 'permission' && (
          <Text style={layout.muted}>Android запрашивает доступ к геолокации для поиска адреса по точке.</Text>
        )}
        {address.status === 'unavailable' && (
          <Text accessibilityLiveRegion="polite" style={layout.muted}>
            Адрес не найден. Можно повторить поиск, ввести адрес или сохранить место без него.
          </Text>
        )}
        {address.status === 'settings' && (
          <>
            <Text style={layout.muted}>Разреши геолокацию в настройках приложения и повтори поиск.</Text>
            <Button label="Открыть настройки" variant="secondary" disabled={busy}
              onPress={() => void Linking.openSettings().catch(() => undefined)} />
          </>
        )}
        {!address.value.trim() && Boolean(latitude.trim() && longitude.trim()) && address.status !== 'looking' && (
          <Button label={address.status === 'unavailable' ? 'Повторить поиск адреса' : 'Определить адрес'}
            variant="secondary" onPress={findAddress} disabled={busy} />
        )}
      </View>
      <Text style={layout.muted}>{latitude && longitude ? 'Точка на карте указана' : 'Координаты можно оставить пустыми.'}</Text>
      <Button label={showCoordinates ? 'Скрыть координаты' : 'Указать координаты вручную'}
        variant="secondary" onPress={() => setShowCoordinates(!showCoordinates)} disabled={busy} />
      {showCoordinates && (
        <>
          <Field label="Широта" value={latitude} onChangeText={(value) => updateCoordinate(value, setLatitude)}
            keyboardType="numbers-and-punctuation" editable={!busy} />
          <Field label="Долгота" value={longitude} onChangeText={(value) => updateCoordinate(value, setLongitude)}
            keyboardType="numbers-and-punctuation" editable={!busy} />
        </>
      )}
      {message && <ErrorText message={message} />}
      <Button label={busy ? 'Сохраняем…' : 'Сохранить место'} onPress={submit} disabled={busy} />
    </Page>
  );
}

const styles = StyleSheet.create({ form: { gap: 12 } });
