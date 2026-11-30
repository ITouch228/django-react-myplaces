import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import type { Coordinates } from '../components/PlacesMap';
import { formatGeocodedAddress } from '../domain/places';

type Status = 'idle' | 'looking' | 'permission' | 'settings' | 'found' | 'unavailable';

export function useAddressLookup(initialAddress: string, initialPoint?: Coordinates) {
  const [result, setResult] = useState<{ value: string; status: Status }>({
    value: initialAddress, status: 'idle',
  });
  const sequence = useRef(0);

  const lookup = useCallback(async (point: Coordinates, askPermission = false) => {
    const attempt = ++sequence.current;
    function finish(status: Status, value = '') {
      if (sequence.current === attempt) setResult({ status, value });
    }

    finish('looking');
    try {
      if (Platform.OS === 'android') {
        let permission = await Location.getForegroundPermissionsAsync();
        if (sequence.current !== attempt) return;
        if (!permission.granted && askPermission && permission.canAskAgain) {
          permission = await Location.requestForegroundPermissionsAsync();
        }
        if (!permission.granted) {
          finish(permission.canAskAgain ? 'permission' : 'settings');
          return;
        }
      }
      if (sequence.current !== attempt) return;
      const matches = await Location.reverseGeocodeAsync(point);
      const address = matches.map(formatGeocodedAddress).find(Boolean);
      finish(address ? 'found' : 'unavailable', address);
    } catch {
      finish('unavailable');
    }
  }, []);

  useEffect(() => {
    if (initialPoint) void lookup(initialPoint);
    return () => { sequence.current += 1; };
  }, [initialPoint, lookup]);

  function enterAddress(value: string) {
    sequence.current += 1;
    setResult({ value, status: 'idle' });
  }

  function changePoint() {
    sequence.current += 1;
    setResult(({ value, status }) => ({ value: status === 'found' ? '' : value, status: 'idle' }));
  }

  function cancelLookup() {
    sequence.current += 1;
    setResult((current) => current.status === 'looking' ? { ...current, status: 'idle' } : current);
  }

  return { ...result, lookup, enterAddress, changePoint, cancelLookup };
}
