/** Data tiket diperbarui maksimal setiap 10 menit. */
export const TRAFFIC_REFRESH_MS = 10 * 60_000;

export interface TrafficRow {
  station_code_var: string;
  gate_out_on_dtm: string;
  card_type_var: string;
}

export interface TrafficResult {
  rows: TrafficRow[];
  total: number;
}

export interface DailyTotals {
  days: { date: string; total: number }[];
  total: number;
}

async function getTraffic<T>(start: string, end: string, mode: 'rows' | 'total' | 'daily', status = 'S'): Promise<T> {
  const query = new URLSearchParams({ start_date: start, end_date: end, status_trx: status, mode });
  const response = await fetch(`/api/traffic-data?${query}`, { cache: 'no-store' });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.data) throw new Error(result.message || 'Gagal mengambil data penumpang.');
  return result.data;
}

/** Semua transaksi (untuk rentang pendek, mis. hari ini & kemarin). */
export const requestTrafficData = (start: string, end: string) => getTraffic<TrafficResult>(start, end, 'rows');

/** Hanya jumlah transaksi; ringan untuk rentang panjang (bulan). */
export const requestTrafficTotal = async (start: string, end: string) => (await getTraffic<TrafficResult>(start, end, 'total')).total;

/** Jumlah transaksi per hari (maks. 31 hari). */
export const requestDailyTotals = (start: string, end: string) => getTraffic<DailyTotals>(start, end, 'daily');

/** Normalisasi kode stasiun dari gate ke singkatan yang ditampilkan. */
export const STATION_NAMES: Record<string, string> = {
  PEG: 'PGD', PGD: 'PGD',
  BOU: 'BU', BU: 'BU',
  BOS: 'BS', BS: 'BS',
  PUL: 'PLA', PLA: 'PLA',
  EQS: 'EQS',
  VEL: 'VLD', VLD: 'VLD',
};
