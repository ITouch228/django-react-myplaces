import assert from 'node:assert/strict';
import test from 'node:test';
import { formatGeocodedAddress, formatPrice, isVisitDate, lineTotal, parseCoordinates, parsePrice, parseQuantity, priceInput } from '../src/domain/places.ts';

test('stores prices as exact integer kopecks and supports both decimal separators', () => {
  assert.equal(parsePrice('0,10') + parsePrice('0.20'), 30);
  assert.equal(parsePrice('5,2'), 520);
  assert.equal(parsePrice('99999999,99'), 9999999999);
  assert.equal(priceInput(520), '5,20');
  for (const value of ['', '-1', '1,234', '1e3', '100000000']) {
    assert.throws(() => parsePrice(value));
  }
});

test('accepts real calendar dates, including leap day', () => {
  assert.equal(isVisitDate('2024-02-29'), true);
  for (const date of ['2026-02-29', '2026-11-31', '2026-2-13', '0000-01-01']) {
    assert.equal(isVisitDate(date), false);
  }
});

test('coordinates are required as a pair within bounds', () => {
  assert.deepEqual(parseCoordinates('-90', '180'), { latitude: -90, longitude: 180 });
  assert.deepEqual(parseCoordinates('55,9', '37.2'), { latitude: 55.9, longitude: 37.2 });
  for (const pair of [['', ''], ['', '0'], ['90.01', '0'], ['0', '-180.01'], ['0', '0x12']]) {
    assert.throws(() => parseCoordinates(...pair));
  }
});

test('formats a complete or partial reverse-geocoded address without empty parts', () => {
  const unknown = {
    street: null, streetNumber: null, city: null, subregion: null,
    region: null, formattedAddress: null, name: null,
  };
  assert.equal(formatGeocodedAddress({
    ...unknown, street: ' Тверская улица ', streetNumber: '12', city: 'Москва',
  }), 'Тверская улица, 12, Москва');
  assert.equal(formatGeocodedAddress({
    ...unknown, street: 'улица Ленина', region: 'Московская область', subregion: 'Солнечногорск',
  }), 'улица Ленина, Солнечногорск');
  assert.equal(formatGeocodedAddress({
    ...unknown, formattedAddress: '  Москва, Тверская улица, 12  ', name: '12',
  }), 'Москва, Тверская улица, 12');
  assert.equal(formatGeocodedAddress(unknown), '');
});


test('receipt quantities match the API bounds and totals remain exact', () => {
  assert.equal(parseQuantity(' 3 '), 3);
  assert.equal(parseQuantity('100000'), 100000);
  for (const value of ['', '0', '-1', '1.5', '1e2', '100001']) {
    assert.throws(() => parseQuantity(value));
  }
  assert.equal(formatPrice(lineTotal({ priceKopecks: 1990, quantity: 3 })), '59,70 ₽');
  const total = Array(10).fill({ priceKopecks: 9999999999, quantity: 99999 })
    .reduce((sum, item) => sum + lineTotal(item), 0n) + 1n;
  assert.equal(total, 9999899999000011n);
  assert.match(formatPrice(total), /,11 ₽$/);
});
