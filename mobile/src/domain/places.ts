export type PlaceInput = {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
};

export type PlaceSummary = Omit<PlaceInput, 'latitude' | 'longitude'> & {
  latitude: number | null;
  longitude: number | null;
  id: string;
  checkCount: number;
  averageRating: number | null;
};

export type CheckItem = {
  id: string;
  name: string;
  priceKopecks: number;
  quantity: number;
  rating: number | null;
};

export type CheckInput = {
  visitedAt: string;
  comment: string;
  items: CheckItem[];
};

export type Check = CheckInput & { id: string };

export function parseCoordinates(latitudeText: string, longitudeText: string) {
  const latitudeValue = latitudeText.trim();
  const longitudeValue = longitudeText.trim();
  if (!latitudeValue || !longitudeValue) throw new Error('Укажи обе координаты места.');

  const decimal = /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/;
  const latitude = Number(latitudeValue.replace(',', '.'));
  const longitude = Number(longitudeValue.replace(',', '.'));
  if (!decimal.test(latitudeValue) || !decimal.test(longitudeValue) ||
    Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    throw new Error('Укажи широту от −90 до 90 и долготу от −180 до 180.');
  }

  return { latitude, longitude };
}

export function parsePrice(value: string): number {
  const match = /^(\d{1,8})(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!match) {
    throw new Error('Укажи цену от 0 до 99 999 999,99 ₽, до двух знаков после запятой.');
  }
  const [, rubles, kopecks = ''] = match;
  return Number(rubles) * 100 + Number(kopecks.padEnd(2, '0'));
}

export function parseQuantity(value: string): number {
  const quantity = Number(value.trim());
  if (!/^\d+$/.test(value.trim()) || quantity < 1 || quantity > 100000) {
    throw new Error('Укажи количество от 1 до 100 000.');
  }
  return quantity;
}

export function lineTotal(item: CheckItem): bigint {
  return BigInt(item.priceKopecks) * BigInt(item.quantity);
}

export function priceInput(kopecks: number): string {
  return `${Math.trunc(kopecks / 100)},${String(kopecks % 100).padStart(2, '0')}`;
}

const rubleFormatter = new Intl.NumberFormat('ru-RU');

export function formatPrice(kopecks: number | bigint): string {
  const amount = BigInt(kopecks);
  const hundred = BigInt(100);
  const rubles = rubleFormatter.format(amount / hundred);
  const cents = String(amount % hundred).padStart(2, '0');
  return `${rubles},${cents} ₽`;
}

export function today(): string {
  const date = new Date();
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-');
}

export function isVisitDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

type GeocodedAddress = {
  street: string | null;
  streetNumber: string | null;
  city: string | null;
  subregion: string | null;
  region: string | null;
  formattedAddress: string | null;
  name: string | null;
};

export function formatGeocodedAddress(address: GeocodedAddress): string {
  const street = address.street?.trim();
  const number = address.streetNumber?.trim();
  const city = address.city?.trim() || address.subregion?.trim() || address.region?.trim();
  if (street) {
    const streetLine = number ? `${street}, ${number}` : street;
    return city && city !== street ? `${streetLine}, ${city}` : streetLine;
  }
  return address.formattedAddress?.trim() || address.name?.trim() || city || '';
}
