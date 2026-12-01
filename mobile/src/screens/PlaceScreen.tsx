import { useCallback } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { hasCoordinates } from '../components/PlacesMap';
import { Button, colors, ErrorText, layout, Page } from '../components/ui';
import { formatPrice, type Check, type PlaceSummary } from '../domain/places';
import { deleteCheck, deletePlace, listChecks } from '../storage/placesRepository';
import { useRead } from './useRead';
import { useSave } from './useSave';

export default function PlaceScreen({ place, onEdit, onPickLocation, onCheck, onDeleted, onShowMap }: {
  place: PlaceSummary;
  onEdit: () => void;
  onPickLocation: () => void;
  onCheck: (check?: Check) => void;
  onDeleted: () => void;
  onShowMap: () => void;
}) {
  const load = useCallback(() => listChecks(place.id), [place.id]);
  const { data: checks, failed, reload } = useRead(load);
  const { busy, error, save } = useSave();
  const located = hasCoordinates(place);

  function confirmPlaceDeletion() {
    Alert.alert('Удалить место?', 'Место и все его чеки будут удалены с телефона.', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить', style: 'destructive', onPress: () => {
          void save(async () => {
            await deletePlace(place.id);
            onDeleted();
          });
        },
      },
    ]);
  }

  function confirmCheckDeletion(check: Check) {
    Alert.alert('Удалить чек?', 'Позиции этого чека также будут удалены.', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить', style: 'destructive', onPress: () => {
          void save(async () => {
            await deleteCheck(place.id, check.id);
            reload();
          });
        },
      },
    ]);
  }

  return (
    <Page>
      <View style={[layout.card, styles.hero]}>
        <View style={styles.heroRow}>
          <View style={styles.pin}><Text style={styles.pinText}>⌖</Text></View>
          <View style={styles.placeText}>
            <Text accessibilityRole="header" style={layout.title}>{place.name}</Text>
            {!!place.address && <Text style={layout.muted}>{place.address}</Text>}
          </View>
        </View>
        <View style={layout.row}>
          {located && <Button label="На карте" variant="secondary" onPress={onShowMap} />}
          {located && <Button label="Редактировать" variant="secondary" onPress={onEdit} disabled={busy} />}
          <Button label={located ? 'Переместить точку' : 'Указать точку'} variant="secondary"
            onPress={onPickLocation} disabled={busy} />
        </View>
      </View>
      {error && <ErrorText message={error} />}
      <View style={styles.checksHeader}>
        <Text accessibilityRole="header" style={layout.heading}>Чеки{checks ? ` (${checks.length})` : ''}</Text>
        <Button label="+ Добавить чек" onPress={() => onCheck()} disabled={busy} />
      </View>
      {failed && (
        <>
          <ErrorText message="Не удалось открыть чеки." />
          <Button label="Повторить" variant="secondary" onPress={reload} />
        </>
      )}
      {!checks && !failed && <ActivityIndicator color={colors.accent} />}
      {checks?.length === 0 && <Text style={layout.muted}>У этого места пока нет чеков.</Text>}
      {checks?.map((check) => {
        const total = check.items.reduce((sum, item) => sum + item.priceKopecks, 0);
        return (
          <View key={check.id} style={layout.card}>
            <View style={styles.checksHeader}>
              <Text style={layout.heading}>{check.visitedAt.split('-').reverse().join('.')}</Text>
              <Text style={styles.total}>{formatPrice(total)}</Text>
            </View>
            {!!check.comment && <Text style={layout.text}>{check.comment}</Text>}
            {check.items.map((item) => (
              <Text key={item.id} style={layout.text}>
                {item.name}{'  ·  '}{formatPrice(item.priceKopecks)}
                {item.rating !== null && `  ·  ${item.rating} из 5`}
              </Text>
            ))}
            <View style={layout.row}>
              <Button label="Редактировать чек" variant="secondary" onPress={() => onCheck(check)} disabled={busy} />
              <Button label="Удалить чек" variant="danger" onPress={() => confirmCheckDeletion(check)} disabled={busy} />
            </View>
          </View>
        );
      })}
      <Button label="Удалить место" variant="danger" onPress={confirmPlaceDeletion} disabled={busy} />
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { padding: 18, gap: 15 },
  heroRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  pin: {
    width: 42, height: 42, borderRadius: 13, backgroundColor: colors.tint,
    alignItems: 'center', justifyContent: 'center',
  },
  pinText: { color: colors.accent, fontSize: 24 },
  placeText: { flex: 1, gap: 4 },
  checksHeader: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8,
  },
  total: { color: colors.accent, fontSize: 16, fontWeight: '800' },
});
