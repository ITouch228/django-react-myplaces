import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Button, ErrorText, Field, layout, Page } from '../components/ui';
import type { Coordinates, PlaceSummary } from '../domain/places';
import { savePlace } from '../storage/placesRepository';
import { useAddressLookup } from './useAddressLookup';
import { FormError, useSave } from './useSave';

export default function PlaceFormScreen({ place, coordinates, onSaved }: {
  place?: PlaceSummary;
  coordinates: Coordinates;
  onSaved: (place: PlaceSummary) => void;
}) {
  const [name, setName] = useState(place?.name ?? '');
  const address = useAddressLookup(place?.address ?? '', place ? undefined : coordinates);
  const { busy, error, save } = useSave();

  function submit() {
    void save(async () => {
      if (!name.trim()) throw new FormError('Введи название места.');
      address.cancelLookup();
      const input = { name: name.trim(), address: address.value.trim(), ...coordinates };
      const id = await savePlace(input, place?.id);
      onSaved({ id, ...input, checkCount: place?.checkCount ?? 0, averageRating: place?.averageRating ?? null });
    });
  }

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
        {!address.value.trim() && address.status !== 'looking' && (
          <Button label={address.status === 'unavailable' ? 'Повторить поиск адреса' : 'Определить адрес'}
            variant="secondary" onPress={() => void address.lookup(coordinates, true)} disabled={busy} />
        )}
      </View>
      {error && <ErrorText message={error} />}
      <Button label={busy ? 'Сохраняем…' : 'Сохранить место'} onPress={submit} disabled={busy} />
    </Page>
  );
}

const styles = StyleSheet.create({ form: { gap: 12 } });
