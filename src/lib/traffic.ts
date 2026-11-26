export interface TrafficRow {
  station_code_var: string;
  gate_out_on_dtm: string;
  card_type_var: string;
}

export interface TrafficResult {
  rows: TrafficRow[];
  total: number;
}

export async function requestTrafficData(start: string, end: string, status = 'S'): Promise<TrafficResult> {
  const query = new URLSearchParams({ start_date: start, end_date: end, status_trx: status });
  const response = await fetch(`/api/traffic-data?${query}`, { cache: 'no-store' });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.data) throw new Error(result.message || 'Gagal mengambil data penumpang.');
  return result.data;
}

/** Normalisasi kode stasiun dari gate ke singkatan yang ditampilkan. */
export const STATION_NAMES: Record<string, string> = {
  PEG: 'PGD', PGD: 'PGD',
  BOU: 'BU', BU: 'BU',
  BOS: 'BS', BS: 'BS',
  PUL: 'PLA', PLA: 'PLA',
  EQS: 'EQS',
  VEL: 'VLD', VLD: 'VLD',
};
