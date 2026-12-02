import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createTrafficServer } from './traffic-api.mjs';

const env = {
  LRT_API_BASE_URL: 'http://upstream.test/index.php',
  LRT_API_RQID: 'private-request-id',
  LRT_API_USERNAME: 'private-user',
  LRT_API_PASSWORD: 'private-password',
};
const query = '/api/traffic-data?start_date=2026-11-19&end_date=2026-11-19';
const json = (data, status = 200) => new Response(JSON.stringify(data), { status });

async function setup(t, fetchImpl, config = env, extra = {}) {
  const server = createTrafficServer({ env: config, fetchImpl, log: () => {}, ...extra });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }));
  return (path = query, options) => fetch(`http://127.0.0.1:${server.address().port}${path}`, options);
}

test('credentials/token stay upstream and only dashboard row fields reach browsers', async (t) => {
  const calls = [];
  const request = await setup(t, async (url, options) => {
    calls.push({ url, ...options, body: JSON.parse(options.body) });
    if (url.endsWith('/login/doLogin')) return json({ code: 0, data: { token: 'private-token' } });
    return json({ sts: 'S', data: { total: '1', token: 'private-token', rows: [{
      station_code_var: 'PEG', gate_out_on_dtm: '2026-11-19 10:00:00', card_type_var: 'BANK',
      card_number: 'private-card', password: env.LRT_API_PASSWORD,
    }] } });
  });
  for (let i = 0; i < 2; i++) {
    const response = await request();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('authorization'), null);
    const body = await response.json();
    assert.deepEqual(body.data, { total: 1, rows: [{ station_code_var: 'PEG', gate_out_on_dtm: '2026-11-19 10:00:00', card_type_var: 'BANK' }] });
    for (const secret of [...Object.values(env), 'private-token', 'private-card']) {
      assert.ok(!JSON.stringify(body).includes(secret));
    }
  }
  assert.equal(calls.filter((c) => c.url.endsWith('/login/doLogin')).length, 1);
  assert.equal(calls[0].body.password, env.LRT_API_PASSWORD);
  assert.equal(calls[1].headers.Authorization, 'Bearer private-token');
  assert.equal(calls[1].body.status_trx, 'S');
});

test('concurrent requests share login and renew an expired token after the login interval', async (t) => {
  let logins = 0;
  let clock = Date.parse('2026-11-19T05:00:00Z');
  let expired = false;
  const request = await setup(t, async (url, options) => {
    if (url.endsWith('/login/doLogin')) {
      logins++;
      return json({ sts: 'S', data: { token: `token-${logins}` } });
    }
    if (expired && options.headers.Authorization === 'Bearer token-1') return json({ msg: 'Token expired' });
    return json({ code: 0, data: { rows: [], total: 0 } });
  }, env, { now: () => clock });
  const initial = await Promise.all([request(), request(), request()]);
  assert.ok(initial.every((r) => r.status === 200));
  assert.equal(logins, 1);
  expired = true;
  clock += 10 * 60_000;
  const responses = await Promise.all([request(), request(), request()]);
  assert.ok(responses.every((r) => r.status === 200));
  assert.equal(logins, 2);
});

test('upstream errors never echo credentials, tokens, or internal URLs', async (t) => {
  for (const failure of ['http', 'body', 'network', 'timeout']) {
    const request = await setup(t, async (url) => {
      if (url.endsWith('/login/doLogin')) return json({ code: 0, data: { token: 'secret-token' } });
      const secret = `${env.LRT_API_PASSWORD} secret-token ${env.LRT_API_BASE_URL}`;
      if (failure === 'http') return json({ message: secret }, 500);
      if (failure === 'body') return json({ code: 1, message: secret });
      if (failure === 'timeout') throw new DOMException(secret, 'TimeoutError');
      throw new Error(secret);
    });
    const response = await request();
    assert.equal(response.status, failure === 'timeout' ? 504 : 502);
    const body = await response.text();
    for (const secret of [env.LRT_API_PASSWORD, env.LRT_API_BASE_URL, 'secret-token']) assert.ok(!body.includes(secret));
  }
});

test('old login paths, invalid requests, and absent configuration never contact upstream', async (t) => {
  let calls = 0;
  const request = await setup(t, async () => { calls++; throw new Error('Must not fetch'); });
  assert.equal((await request('/api/index.php/login/doLogin', { method: 'POST' })).status, 404);
  assert.equal((await request(query, { method: 'POST' })).status, 405);
  for (const path of [
    '/api/traffic-data',
    '/api/traffic-data?start_date=2026-02-30&end_date=2026-03-01',
    '/api/traffic-data?start_date=2026-12-01&end_date=2026-11-01',
    '/api/traffic-data?start_date=2026-01-01&end_date=2026-11-19',
    `${query}&status_trx=unsafe`,
  ]) assert.equal((await request(path)).status, 400);
  const unconfigured = await setup(t, async () => { calls++; }, {});
  assert.equal((await unconfigured()).status, 503);
  assert.equal(calls, 0);
});

test('a freshly issued token that is rejected does not trigger a second login within ten minutes', async (t) => {
  let calls = 0;
  const request = await setup(t, async (url) => {
    calls++;
    return url.endsWith('/login/doLogin') ? json({ code: 0, token: 'token' }) : json({}, 401);
  });
  assert.equal((await request()).status, 502);
  assert.equal(calls, 2);
  assert.equal((await request()).status, 502);
  assert.equal(calls, 2);
});

test('total mode sums one-row per-day upstream totals for multi-day ranges', async (t) => {
  const bodies = [];
  const request = await setup(t, async (url, options) => {
    if (url.endsWith('/login/doLogin')) return json({ code: 0, data: { token: 'token' } });
    const body = JSON.parse(options.body);
    bodies.push(body);
    return json({ sts: 'S', data: { total: '1000', rows: [{ station_code_var: 'PEG', gate_out_on_dtm: 'x', card_type_var: 'y' }] } });
  });
  const response = await request('/api/traffic-data?start_date=2026-10-01&end_date=2026-10-31&mode=total');
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data, { rows: [], total: 31_000 });
  assert.equal(bodies.length, 31);
  assert.ok(bodies.every((b) => b.rows === '1' && b.start_date === b.end_date));

  const single = await request('/api/traffic-data?start_date=2026-11-20&end_date=2026-11-20&mode=total');
  assert.deepEqual((await single.json()).data, { rows: [], total: 1000 });
  assert.equal(bodies.length, 32);
});

test('daily mode returns per-day totals from one-row requests per date', async (t) => {
  const bodies = [];
  const request = await setup(t, async (url, options) => {
    if (url.endsWith('/login/doLogin')) return json({ code: 0, data: { token: 'token' } });
    const body = JSON.parse(options.body);
    bodies.push(body);
    return json({ sts: 'S', data: { total: String(Number(body.start_date.slice(-2)) * 100), rows: [] } });
  });
  const response = await request('/api/traffic-data?start_date=2026-11-10&end_date=2026-11-12&mode=daily');
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data, {
    days: [{ date: '2026-11-10', total: 1000 }, { date: '2026-11-11', total: 1100 }, { date: '2026-11-12', total: 1200 }],
    total: 3300,
  });
  assert.equal(bodies.length, 3);
  assert.ok(bodies.every((b) => b.rows === '1' && b.start_date === b.end_date));
});

test('identical requests are served from cache until the TTL expires', async (t) => {
  let clock = Date.parse('2026-11-26T05:00:00Z'); // 12.00 WIB
  let calls = 0;
  const request = await setup(t, async (url) => {
    if (url.endsWith('/login/doLogin')) return json({ code: 0, data: { token: 'token' } });
    calls++;
    return json({ sts: 'S', data: { total: '5', rows: [] } });
  }, env, { now: () => clock });
  const today = '/api/traffic-data?start_date=2026-11-26&end_date=2026-11-26&mode=total';
  await Promise.all([request(today), request(today), request(today)]);
  assert.equal(calls, 1, 'concurrent identical requests share one upstream call');
  clock += 10 * 60_000 - 1;
  await request(today);
  assert.equal(calls, 1, 'today total is cached for ten minutes');
  clock += 1;
  await request(today);
  assert.equal(calls, 2);
  const past = '/api/traffic-data?start_date=2026-10-01&end_date=2026-10-31&mode=total';
  await request(past);
  assert.equal(calls, 33, 'one upstream call per past day');
  clock += 6 * 3_600_000;
  await request(past);
  assert.equal(calls, 33, 'past days are cached for hours');
});

test('failed upstream calls wait ten minutes before retrying and logs never contain secrets', async (t) => {
  const lines = [];
  let fail = true;
  let clock = Date.parse('2026-11-19T05:00:00Z');
  let failedCalls = 0;
  const request = await setup(t, async (url) => {
    if (url.endsWith('/login/doLogin')) return json({ code: 0, data: { token: 'secret-token' } });
    if (fail) {
      failedCalls++;
      throw new DOMException(`${env.LRT_API_BASE_URL} ${env.LRT_API_PASSWORD}`, 'TimeoutError');
    }
    return json({ sts: 'S', data: { total: '7', rows: [] } });
  }, env, { log: (line) => lines.push(line), now: () => clock });
  const path = '/api/traffic-data?start_date=2026-10-01&end_date=2026-10-31&mode=total';
  assert.equal((await request(path)).status, 504);
  assert.ok(failedCalls <= 4, 'stop scheduling more days after a failure');
  const attempts = failedCalls;
  fail = false;
  clock += 10 * 60_000 - 1;
  assert.equal((await request(path)).status, 504);
  assert.equal(failedCalls, attempts);
  clock += 1;
  assert.equal((await request(path)).status, 200);
  assert.ok(lines.some((l) => l.includes('TimeoutError')));
  assert.ok(lines.some((l) => l.includes('2026-10-01..2026-10-01') && l.includes(' 200 ')));
  assert.ok(lines.some((l) => l.includes('request /api/traffic-data failed TimeoutError')));
  for (const secret of [env.LRT_API_BASE_URL, env.LRT_API_PASSWORD, env.LRT_API_USERNAME, env.LRT_API_RQID, 'secret-token']) {
    assert.ok(!lines.join('\n').includes(secret), `log leaked ${secret}`);
  }
});

test('rows and totals are shared by screens for ten minutes while a valid login is reused', async (t) => {
  let clock = Date.parse('2026-11-19T05:00:00Z');
  let logins = 0;
  let transactions = 0;
  const request = await setup(t, async (url) => {
    if (url.endsWith('/login/doLogin')) {
      logins++;
      return json({ code: 0, token: 'token' });
    }
    transactions++;
    return json({ code: 0, data: { total: transactions, rows: [] } });
  }, env, { now: () => clock });
  const screens = () => Promise.all(Array.from({ length: 20 }, (_, i) => request(`${query}&mode=${i % 2 ? 'total' : 'rows'}`)));
  assert.ok((await screens()).every((r) => r.status === 200));
  assert.equal(transactions, 2);
  clock += 10 * 60_000 - 1;
  await screens();
  assert.equal(transactions, 2, 'reloads and other screens do not bypass the shared cache');
  clock += 1;
  assert.ok((await screens()).every((r) => r.status === 200));
  assert.equal(transactions, 4);
  assert.equal(logins, 1, 'a valid token is retained even after ten minutes');
});

test('failed login is throttled across different dates and modes, then recovers after ten minutes', async (t) => {
  let clock = Date.parse('2026-11-19T05:00:00Z');
  let logins = 0;
  let transactions = 0;
  let fail = true;
  const request = await setup(t, async (url) => {
    if (url.endsWith('/login/doLogin')) {
      logins++;
      return fail ? json({ code: 116, message: 'IP address not registered' }) : json({ code: 0, token: 'token' });
    }
    transactions++;
    return json({ code: 0, data: { total: 1, rows: [] } });
  }, env, { now: () => clock });
  const paths = [query, `${query}&mode=total`, '/api/traffic-data?start_date=2026-11-01&end_date=2026-11-19&mode=total'];
  assert.ok((await Promise.all(paths.map((path) => request(path)))).every((r) => r.status === 502));
  assert.equal(logins, 1);
  assert.equal(transactions, 0);
  fail = false;
  clock += 10 * 60_000 - 1;
  assert.equal((await request('/api/traffic-data?start_date=2026-11-18&end_date=2026-11-18')).status, 502);
  assert.equal(logins, 1, 'a new date cannot bypass the login cooldown');
  clock += 1;
  assert.equal((await request()).status, 200);
  assert.equal(logins, 2);
  assert.equal(transactions, 1);
});

test('mode and per-mode range limits are validated', async (t) => {
  let calls = 0;
  const request = await setup(t, async () => { calls++; throw new Error('Must not fetch'); });
  assert.equal((await request(`${query}&mode=bogus`)).status, 400);
  assert.equal((await request('/api/traffic-data?start_date=2026-10-01&end_date=2026-11-15&mode=daily')).status, 400);
  assert.equal(calls, 0);
});
