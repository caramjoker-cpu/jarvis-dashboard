import { createRequire } from 'node:module';
import { timingSafeEqual } from 'node:crypto';
import assert from 'node:assert/strict';
import worker from '../relay/worker.mjs';
const { chromium, webkit } = createRequire(import.meta.url)('playwright');
crypto.subtle.timingSafeEqual = timingSafeEqual;
const kv = new Map();
const env = {
  READ_TOKEN: 'a'.repeat(64),
  WRITE_TOKEN: 'b'.repeat(64),
  STORAGE_KEY: 'c'.repeat(64),
  JARVIS_ORIGIN: 'http://127.0.0.1:3000',
  HEALTH: {
    async put(name, text, opt) {
      assert.equal(opt.expirationTtl, 2592000);
      kv.set(name, text);
    },
    async get(names) {
      return new Map(names.map((name) => [name, kv.get(name) || null]));
    },
  },
};
const url = 'https://test.auto.workers.dev/health';
const post = (data, token = env.WRITE_TOKEN) =>
  worker.fetch(
    new Request(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ data }),
    }),
    env,
  );
const date = new Date().toISOString().slice(0, 10);
const payload = {
  metrics: [
    { name: 'step_count', units: 'count', data: [{ date, qty: 9876, source: 'private' }] },
    { name: 'sleep_analysis', units: 'hr', data: [{ date, totalSleep: 7.5 }] },
  ],
};
assert.equal((await post(payload, env.READ_TOKEN)).status, 401);
assert.equal((await post(payload)).status, 200);
const sessions = {
  workouts: [
    {
      start: date + ' 00:01:00 +0000',
      name: 'Running',
      duration: 1800,
      distance: { qty: 5, units: 'km' },
      route: ['private'],
    },
  ],
};
for (let i = 0; i < 2; i++) assert.equal((await post(sessions)).status, 200);
assert.equal(kv.size, 2);
assert.ok(![...kv.values()].join('').includes('Running'));
const get = (origin, token) =>
  worker.fetch(new Request(url, { headers: { Origin: origin, Authorization: 'Bearer ' + token } }), env);
assert.equal((await get('https://other.invalid', env.READ_TOKEN)).status, 403);
assert.equal((await get(env.JARVIS_ORIGIN, env.WRITE_TOKEN)).status, 401);
const result = await (await get(env.JARVIS_ORIGIN, env.READ_TOKEN)).json();
assert.equal(result.days[0].sleep, 450);
assert.equal(result.workouts.length, 1);
assert.equal(result.workouts[0].minutes, 30);
assert.ok(!JSON.stringify(result).includes('private'));
const shortcut = (data) =>
  worker.fetch(
    new Request(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.WRITE_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),
    env,
  );
for (const bad of [
  { date },
  { date, pas: -1 },
  { date, pas: '4500 pas' },
  { date, activite: 'other' },
  { pas: 234 },
])
  assert.equal((await shortcut(bad)).status, 422);
for (const row of [
  { date, pas: 1234 },
  { date, pas: 9876, kg: '72,4', repos: 55, km: 4.7 },
  { date, activite: 'velo' },
  { date, activite: 'velo' },
  { date, activite: 'course' },
  { date, activite: 'musculation' },
  { date, activite: 'musculation' },
])
  assert.equal((await shortcut(row)).status, 200);
const fresh = await (await get(env.JARVIS_ORIGIN, env.READ_TOKEN)).json();
assert.equal(fresh.days[0].steps, 9876);
assert.equal(fresh.days[0].weight, 72.4);
assert.equal(fresh.workouts.length, 3);
assert.equal(fresh.workouts.find((w) => w.kind === 'Cycling').minutes, null);
console.log('Raccourcis et relais OK');
const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
const browser = await engine.launch({
  executablePath: engine === webkit ? webkit.executablePath() : process.env.CHROMIUM_PATH,
});
try {
  const p = await browser.newPage({
    serviceWorkers: 'block',
    timezoneId: 'UTC',
    hasTouch: true,
    viewport: { width: 1180, height: 820 },
  });
  const errors = [];
  p.on('pageerror', (err) => errors.push(err.message));
  let fail = false;
  await p.route('**/*', async (r) => {
    if (r.request().url().startsWith(env.JARVIS_ORIGIN)) return r.continue();
    if (r.request().url() !== url || fail) return r.abort();
    const req = r.request(),
      hdr = await req.allHeaders();
    const res = await worker.fetch(
      new Request(url, { method: req.method(), headers: { ...hdr, origin: env.JARVIS_ORIGIN } }),
      env,
    );
    return r.fulfill({
      status: res.status,
      body: await res.text(),
      headers: Object.fromEntries(res.headers),
    });
  });
  await p.goto(env.JARVIS_ORIGIN + '/#sport');
  await p.locator('[data-hsync=setup]').tap();
  await p.fill('#syncUrl', url);
  await p.fill('#syncToken', env.READ_TOKEN);
  await p.check('#saveSync');
  await p.locator('#autoSetup button').tap();
  await p.locator('#health-details').waitFor({ timeout: 10000 });
  await p.reload();
  await p.locator('#health-details').waitFor({ timeout: 10000 });
  assert.equal(await p.evaluate(() => health.days[0].steps), 9876);
  assert.equal(await p.locator('[data-isolate=run]').isEnabled(), true);
  assert.ok(!JSON.stringify(await p.evaluate(() => makeBackup())).includes(env.READ_TOKEN));
  assert.equal(await p.locator('[data-isolate=push]').isEnabled(), false);
  const button = p.locator('[data-strength-day]');
  assert.equal(await button.count(), 1);
  await button.tap();
  assert.equal(await p.locator('#routineList input').count(), 3);
  await p.locator('#routineList input[value=push]').tap();
  await p.locator('#saveRoutines').tap();
  assert.equal(await p.locator('[data-isolate=push]').isEnabled(), true);
  assert.equal(await p.locator('#sessions .workout').count(), 3);
  await button.tap();
  await p.locator('#routineList input[value=push]').tap();
  await p.locator('#routineList input[value=pull]').tap();
  await p.locator('#saveRoutines').tap();
  assert.equal(await p.locator('[data-isolate=push]').isEnabled(), false);
  assert.equal(await p.locator('[data-isolate=pull]').isEnabled(), true);
  fail = true;
  await p.locator('[data-hsync=refresh]').tap();
  await p.waitForFunction(() => document.querySelector('#syncLabel').textContent.includes('impossible'));
  assert.equal(await p.evaluate(() => health.days[0].steps), 9876);
  await p.locator('[data-hsync=setup]').tap();
  await p.locator('[data-hsync=stop]').tap();
  assert.equal(await p.evaluate(() => localStorage.getItem(syncKey)), null);
  assert.equal(await p.evaluate(() => health), null);
  assert.deepEqual(errors, []);
  console.log(engine.name(), 'OK');
} finally {
  await browser.close();
}
