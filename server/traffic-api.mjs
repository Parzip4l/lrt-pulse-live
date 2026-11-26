import { createServer } from 'node:http';

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const DAY_MS = 86_400_000;
const MAX_RANGE_DAYS = { rows: 62, total: 62, daily: 31 };
const DAILY_CONCURRENCY = 4;
const CACHE_MAX_ENTRIES = 500;

const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

/** Tanggal hari ini di WIB (UTC+7, tanpa DST), terlepas dari zona waktu container. */
const todayWib = (now = Date.now()) => new Date(now + 7 * 3_600_000).toISOString().slice(0, 10);

const eachDate = (start, end) => {
  const dates = [];
  for (let t = Date.parse(start); t <= Date.parse(end); t += DAY_MS) dates.push(new Date(t).toISOString().slice(0, 10));
  return dates;
};

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export function createTrafficHandler({ env = process.env, fetchImpl = fetch, log = console.log, now = Date.now } = {}) {
  let token;
  let pendingLogin;
  // Cache hasil per (rentang, status, mode) + dedupe request yang sedang berjalan.
  // Banyak layar dashboard yang polling bersamaan cukup memicu satu request upstream.
  const cache = new Map();
  const inFlight = new Map();

  const ttlFor = (end, mode) => {
    if (end < todayWib(now())) return 12 * 3_600_000; // hari yang sudah lewat tidak berubah
    return mode === 'rows' ? 10_000 : 60_000;
  };

  const cached = async (key, ttl, load) => {
    const hit = cache.get(key);
    if (hit && now() - hit.at < ttl) return hit.value;
    if (inFlight.has(key)) return inFlight.get(key);
    const promise = load().then((value) => {
      cache.delete(key);
      cache.set(key, { value, at: now() });
      if (cache.size > CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value);
      return value;
    }).finally(() => inFlight.delete(key));
    inFlight.set(key, promise);
    return promise;
  };

  const post = async (path, body, auth, timeoutMs = 30_000) => {
    const startedAt = now();
    const label = body.start_date ? `${path} ${body.start_date}..${body.end_date} rows=${body.rows}` : path;
    let response;
    try {
      response = await fetchImpl(`${env.LRT_API_BASE_URL.replace(/\/$/, '')}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      // Hanya nama error & durasi: pesan error bisa memuat URL internal.
      log(`[passenger-api] ${label} failed ${error.name} ${now() - startedAt}ms`);
      throw error;
    }
    log(`[passenger-api] ${label} ${response.status} ${now() - startedAt}ms`);
    if (response.status === 401 || response.status === 403) throw new ApiError(401, 'Upstream authentication failed');
    if (!response.ok) throw new ApiError(502, 'Layanan data penumpang gagal merespons.');
    const result = await response.json();
    if (!(result.code === 0 || result.sts === 'S') && /token|unauthori[sz]ed/i.test(result.msg ?? result.message ?? '')) {
      throw new ApiError(401, 'Upstream authentication failed');
    }
    return result;
  };

  const login = async () => {
    if (token) return token;
    if (!pendingLogin) {
      pendingLogin = (async () => {
        const result = await post('/login/doLogin', {
          rqid: env.LRT_API_RQID, username: env.LRT_API_USERNAME,
          password: env.LRT_API_PASSWORD, type: 'web',
        });
        const value = result.data?.token || result.token || result.data?.access_token;
        if (!(result.code === 0 || result.sts === 'S') || typeof value !== 'string' || !value) {
          throw new ApiError(502, 'Autentikasi layanan penumpang gagal.');
        }
        token = value;
        return token;
      })().finally(() => { pendingLogin = undefined; });
    }
    return pendingLogin;
  };

  /**
   * withRows=false meminta 1 baris saja: upstream tetap mengembalikan `total` seluruh rentang,
   * jadi total bulanan tidak perlu menarik ratusan ribu baris.
   */
  const traffic = async (start, end, status, withRows, retried = false) => {
    const currentToken = await login();
    try {
      const result = await post('/transaction/list_gate_out_prepaid_trx', {
        rqid: env.LRT_API_RQID, order: 'DESC', start_date: start, end_date: end,
        rows: withRows ? '100000' : '1', sort: 'gate_out_on_dtm', page: '1', status_trx: status,
        card_number: '', station_code: '', terminal_in: '', terminal_out: '', card_type: '',
      }, currentToken, withRows ? 30_000 : 20_000);
      if ((result.code === 0 || result.sts === 'S') && result.data) {
        const rows = withRows ? (result.data.rows || []).map((row) => ({
          station_code_var: row.station_code_var,
          gate_out_on_dtm: row.gate_out_on_dtm,
          card_type_var: row.card_type_var,
        })) : [];
        return { rows, total: Number(result.data.total) || 0 };
      }
      if (/success/i.test(result.msg ?? result.message ?? '') && !result.data) return { rows: [], total: 0 };
      throw new ApiError(502, 'Layanan data penumpang gagal merespons.');
    } catch (error) {
      if (error.status === 401) {
        if (token === currentToken) token = undefined;
        if (!retried) return traffic(start, end, status, withRows, true);
      }
      throw error;
    }
  };

  const loadRange = (start, end, status, mode) =>
    cached(`${mode}|${status}|${start}|${end}`, ttlFor(end, mode), () => traffic(start, end, status, mode === 'rows'));

  const loadDaily = async (start, end, status) => {
    const days = await mapLimit(eachDate(start, end), DAILY_CONCURRENCY, async (date) => {
      const { total } = await loadRange(date, date, status, 'total');
      return { date, total };
    });
    return { days, total: days.reduce((sum, d) => sum + d.total, 0) };
  };

  /**
   * Total rentang panjang = jumlah total per hari. Query upstream 1 bulan penuh terlalu lambat
   * (melewati timeout) walau hanya meminta 1 baris; query per hari cepat dan hari yang sudah
   * lewat diambil dari cache.
   */
  const loadTotal = async (start, end, status) => {
    if (start === end) return loadRange(start, end, status, 'total');
    const { total } = await loadDaily(start, end, status);
    return { rows: [], total };
  };

  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const reply = (status, body) => { res.statusCode = status; res.end(JSON.stringify(body)); };
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname !== '/api/traffic-data') return reply(404, { message: 'Not found' });
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return reply(405, { message: 'Method not allowed' });
      }
      const start = url.searchParams.get('start_date');
      const end = url.searchParams.get('end_date');
      const status = url.searchParams.get('status_trx') ?? 'S';
      const mode = url.searchParams.get('mode') ?? 'rows';
      if (!Object.hasOwn(MAX_RANGE_DAYS, mode)) return reply(400, { message: 'Mode tidak dikenal.' });
      if (!validDate(start) || !validDate(end) || end < start ||
          Date.parse(end) - Date.parse(start) > MAX_RANGE_DAYS[mode] * DAY_MS || !['', 'S'].includes(status)) {
        return reply(400, { message: `Rentang tanggal tidak valid (maksimal ${MAX_RANGE_DAYS[mode]} hari).` });
      }
      if (!['LRT_API_BASE_URL', 'LRT_API_RQID', 'LRT_API_USERNAME', 'LRT_API_PASSWORD'].every((key) => env[key])) {
        return reply(503, { message: 'Konfigurasi layanan penumpang belum lengkap di server.' });
      }
      const data = mode === 'daily' ? await loadDaily(start, end, status)
        : mode === 'total' ? await loadTotal(start, end, status)
          : await loadRange(start, end, status, 'rows');
      return reply(200, { code: 0, sts: 'S', data });
    } catch (error) {
      // Never relay upstream bodies, tokens, credentials, or connection details to browsers/logs.
      const timeout = ['TimeoutError', 'AbortError'].includes(error.name);
      log(`[passenger-api] request ${req.url?.split('?')[0]} failed ${error.name}${error.status ? ` ${error.status}` : ''}`);
      return reply(timeout ? 504 : 502, {
        message: timeout ? 'Layanan penumpang tidak merespons tepat waktu.' : 'Tidak dapat mengambil data penumpang dari layanan API.',
      });
    }
  };
}

export function createTrafficServer(options) {
  return createServer(createTrafficHandler(options));
}
