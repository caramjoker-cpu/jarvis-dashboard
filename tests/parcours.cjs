// Exécution depuis le dépôt avec Playwright installé
// node tests/parcours.cjs
// BROWSER=webkit node tests/parcours.cjs
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

async function serve() {
  const types = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.woff2': 'font/woff2',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.webmanifest': 'application/manifest+json',
  };
  const server = http.createServer(async (req, res) => {
    const file =
      req.url
        .split('?')[0]
        .slice(1)
        .replace(/^jarvis-dashboard\//, '') || 'index.html';
    const type = types[path.extname(file)];
    try {
      if (!type || !/^(?:assets\/)?[\w.-]+$/.test(file)) throw Error('Fichier absent');
      const body = await fs.readFile(path.join(__dirname, '..', file));
      res.writeHead(200, { 'Content-Type': type });
      if (file === 'sw.js' && server.simulateUpdate) {
        res.end(body.toString().replace(/const VERSION = '[^']+';/, "const VERSION = 'test-update';"));
      } else res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return server;
}

// Contexte vierge et réponses simulées. Aucune requête ne part vers les services externes.
async function isolate(context, origin) {
  const mocks = new Map([
    ['geocoding-api.open-meteo.com', { results: [{ latitude: 48.86, longitude: 2.35, name: 'Paris' }] }],
    [
      'trains.example',
      {
        paris: [
          { line: 'H', scheduled: '00:09', expected: '00:12', status: 'delayed' },
          { line: 'H', time: '00:14' },
          { time: '00:16' },
          { line: 'STIF:Line::C01727:', time: '00:19' },
        ],
        pontoise: [{ line: 'RER C', time: '00:15', status: 'cancelled' }],
      },
    ],
    [
      'api.open-meteo.com',
      {
        daily: {
          time: ['2026-10-12'],
          weather_code: [1],
          temperature_2m_min: [10],
          temperature_2m_max: [19],
        },
        current: { temperature_2m: 17, weather_code: 1, wind_speed_10m: 8 },
      },
    ],
    ['jarvis-benfica.caramjoker.workers.dev', { nextMatches: [], lastMatches: [], standings: [] }],
  ]);
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (!mocks.has(url.hostname)) return route.abort();
    return route.fulfill({ json: mocks.get(url.hostname), headers: { 'Access-Control-Allow-Origin': '*' } });
  });
}

async function parcours(page, url) {
  const failures = [];
  page.on('pageerror', (e) => failures.push(e.message));
  page.setDefaultTimeout(25000);
  const tab = (name) => page.locator(`#nav [data-tab="${name}"]`).tap();
  const action = (name) => page.locator(`[data-action="${name}"]`);
  const touch = (name) => action(name).tap();
  const fill = (id, value) => page.locator('#' + id).fill(value);
  const check = async (id, expected) => assert.equal(await page.inputValue('#' + id), expected, id);
  const download = async (name) => {
    const [file] = await Promise.all([page.waitForEvent('download'), touch(name)]);
    return fs.readFile(await file.path(), 'utf8');
  };
  const remove = async (name) => {
    page.once('dialog', (dialog) => dialog.accept());
    await touch(name);
  };
  const refreshDone = () => page.locator('#sync:not(.spinning)').waitFor();
  // Lundi avant le mercredi alterné. La date reste identique après rechargement.
  await page.clock.setFixedTime(new Date('2026-10-12T10:00:00+02:00'));
  await page.goto(url);
  await refreshDone();

  await tab('Agenda');
  await touch('agenda-week');
  assert.equal(await page.locator('.agendaSection').count(), 7);
  assert.equal(await page.locator('[data-action="course-eps"][data-id="eps-6"]').count(), 1);
  await touch('next-week');
  assert.equal(await page.locator('[data-action="course-eps"][data-id="eps-6"]').count(), 0);
  await check('eventDate', '2026-10-19');
  await fill('eventTitle', 'Réunion');
  await fill('eventEnd', '08:30');
  await touch('add-event');
  assert.equal(await page.locator('.agendaEvent.perso').count(), 0);
  await fill('eventEnd', '10:30');
  await touch('add-event');
  await page.locator('.agendaEvent.perso [data-action="edit-event"]').tap();
  await fill('eventTitle', 'Réunion, équipe');
  await touch('add-event');
  assert.equal(await page.locator('.agendaEvent.perso strong').textContent(), 'Réunion, équipe');
  const calendar = await download('export-week');
  assert.ok(calendar.includes('DTSTART:20261019T090000\r\nDTEND:20261019T103000'));
  assert.ok(calendar.includes('SUMMARY:Réunion\\, équipe'));
  console.log('✓ Agenda, alternance, contrôle des horaires, modification et export iCalendar');

  await page.locator('[data-action="course-eps"]').first().tap();
  await check('eps-course', 'eps-0');
  await fill('eps-apsa', 'Natation');
  await fill('eps-objectif', 'Respiration\nDéplacement');
  const field = await page.locator('#eps-objectif').elementHandle();
  const [response] = await Promise.all([
    page.waitForResponse((r) => new URL(r.url()).hostname === 'api.open-meteo.com'),
    page.locator('#sync').tap(),
  ]);
  assert.equal(response.status(), 200);
  await refreshDone();
  assert.ok(await field.evaluate((node) => node.isConnected), 'Le champ EPS doit rester monté');
  await check('eps-objectif', 'Respiration\nDéplacement');
  await page.selectOption('#eps-course', 'eps-1');
  await check('eps-apsa', '');
  await page.selectOption('#eps-course', 'eps-0');
  await check('eps-apsa', 'Natation');
  await touch('save-eps');
  console.log('✓ EPS, ouverture depuis le planning, actualisation et brouillons par créneau');

  await tab('Sport');
  await fill('gym-date', '2026-10-10');
  await fill('gym-exercise', 'Tirage horizontal');
  await fill('gym-weight', '12,5');
  await touch('gym-add');
  await touch('gym-copy');
  await check('gym-date', '2026-10-12');
  await fill('gym-weight', '15');
  await touch('gym-add');
  await action('gym-edit').first().tap();
  await fill('gym-sets', '4');
  await touch('gym-add');
  assert.equal(await page.locator('#gym-chart circle').count(), 2);
  const journal = JSON.parse(await download('gym-export'));
  assert.deepEqual(
    journal.entries.map((x) => [x.weight, x.sets]),
    [
      [12.5, 3],
      [15, 4],
    ],
  );
  console.log('✓ Sport, saisie décimale, duplication, correction, progression et export');

  await tab('Kishta');
  await fill('kishta-nickname', 'Minette');
  await fill('kishta-weight', '4,5');
  await touch('kishta-fed');
  assert.ok(await action('kishta-fed').isDisabled());
  await fill('kishta-last', '2026-10-10');
  await touch('kishta-correct');
  assert.ok(await action('kishta-fed').isEnabled());
  assert.equal(await page.locator('.kishtaList time').count(), 1);
  await touch('kishta-fed');
  await check('kishta-nickname', 'Minette');
  await touch('kishta-save-profile');
  await fill('kishta-story-title', 'La cachette');
  await fill('kishta-story-text', 'Sous la couverture');
  await touch('kishta-turn-right');
  await touch('kishta-add-story');
  console.log('✓ Kishta, profil, pâtée, correction de date et journal');

  await tab('Réglages');
  const backup = JSON.parse(await download('backup'));
  assert.equal(backup.events.length, 1);
  assert.equal(backup.lessons['eps-0'].apsa, 'Natation');
  assert.deepEqual(backup.gym, journal.entries);
  assert.equal(backup.kishta.anecdotes.length, 1);
  assert.ok(!('trainEndpoint' in backup));

  await page.reload();
  await tab('Agenda');
  assert.equal(await page.locator('.agendaUpcoming').count(), 1);
  await page.locator('.agendaUpcoming').tap();
  await check('eventDate', '2026-10-19');
  await check('eventTitle', 'Réunion, équipe');
  await remove('delete-event');
  assert.equal(await page.locator('.agendaUpcoming').count(), 0);
  assert.equal(await page.locator('[data-tab="EPS"]').count(), 0);
  await page.locator('[data-action="course-eps"]').first().tap();
  await page.selectOption('#eps-course', 'eps-0');
  await check('eps-objectif', 'Respiration\nDéplacement');
  await tab('Sport');
  assert.equal(await page.locator('.gymItem').count(), 2);
  await action('gym-edit').first().tap();
  await check('gym-sets', '4');
  await tab('Kishta');
  await check('kishta-weight', '4.5');
  await check('kishta-nickname', 'Minette');
  assert.equal(await page.locator('#kishta-stories article strong').textContent(), 'La cachette');
  assert.deepEqual(
    await page.locator('.kishtaList time').evaluateAll((nodes) => nodes.map((n) => n.dateTime)),
    ['2026-10-12', '2026-10-10'],
  );
  assert.ok(await action('kishta-fed').isDisabled());
  await remove('kishta-delete-story');
  assert.equal(await page.locator('#kishta-stories article').count(), 0);
  console.log('✓ Persistance des quatre modules après rechargement et suppression ciblée');

  await tab('Réglages');
  const importFile = (data) =>
    page.setInputFiles('#backupFile', {
      name: 'jarvis.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    });
  await importFile({ ...backup, gym: [...backup.gym, backup.gym[0]] });
  await page.locator('#notice').filter({ hasText: 'invalide' }).waitFor();
  assert.equal(await page.locator('#modal').isVisible(), false);
  assert.equal(JSON.parse(await download('backup')).events.length, 0);
  await importFile(backup);
  await Promise.all([page.waitForEvent('load'), page.locator('#confirmRestore').tap()]);
  await tab('Agenda');
  assert.equal(await page.locator('.agendaUpcoming').count(), 1);
  await tab('Kishta');
  assert.equal(await page.locator('#kishta-stories article strong').textContent(), 'La cachette');
  assert.deepEqual(failures, []);
  console.log('✓ Sauvegarde globale, refus des doublons et restauration des données supprimées');
}

async function services(page, url) {
  const failures = [];
  page.on('pageerror', (e) => failures.push(e.message));
  page.setDefaultTimeout(25000);
  await page.clock.setFixedTime(new Date('2026-10-12T23:57:00+02:00'));
  await page.goto(url);
  await page.locator('#sync:not(.spinning)').waitFor();
  await page.setViewportSize({ width: 820, height: 1180 });
  const click = (selector) => page.locator(selector).tap();
  const tab = (name) => click(`#nav [data-tab="${name}"]`);
  await click('#weather');
  assert.match(await page.locator('#forecast').innerText(), /17°/);
  await click('[data-action="close"]');
  await click('#top [data-action="focus"]');
  assert.equal(await page.locator('#nav').isVisible(), false);
  await click('#exit-focus');
  await click('.core');
  await page.locator('#searchBox').fill('meteo');
  await page.locator('#searchBox').press('Enter');
  await page.locator('#forecast').waitFor();
  await click('[data-action="close"]');
  for (const [width, height] of [
    [768, 1024],
    [1180, 820],
    [1024, 768],
    [820, 1180],
    [540, 820],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const weather = await page.locator('#weather').boundingBox();
    const hero = await page.locator('#overview').boundingBox();
    assert.ok(weather.y + weather.height <= hero.y + hero.height + 1);
    const layout = await page.evaluate(() => {
      const orb = document.getElementById('orb').getBoundingClientRect();
      const dock = document.getElementById('nav').getBoundingClientRect();
      const cards = document.getElementById('cards').getBoundingClientRect();
      const forecast = document.getElementById('weekWeather').getBoundingClientRect();
      return {
        round: Math.abs(orb.width - orb.height) < 1 && orb.width > 0,
        clear: cards.bottom <= dock.top + 1 || cards.left >= dock.right - 1,
        forecast:
          !forecast.height ||
          Boolean(document.elementFromPoint(forecast.x + 20, forecast.y + 10)?.closest('#weekWeather')),
      };
    });
    assert.ok(layout.round, 'L’orbe reste ronde');
    assert.ok(layout.forecast, 'Les prévisions restent accessibles');
    if (width >= 768) {
      assert.ok(layout.clear, 'La barre de navigation ne couvre aucune carte');
      const actual = await page.evaluate(() => document.documentElement.scrollHeight);
      assert.ok(actual <= height + 1, `Accueil ${width} × ${height} trop haut (${actual}px)`);
    }
  }
  await click('.overflowBtn');
  await click('#modal [data-tab="Multimédia"]');
  await page.fill('#deezer-title', 'Mes favoris');
  await page.fill('#deezer-url', 'https://invalid.example/');
  await click('[data-action="add-deezer"]');
  assert.equal(await page.locator('.shortcut').count(), 0);
  await page.fill('#deezer-url', 'https://www.deezer.com/fr/');
  await click('[data-action="add-deezer"]');
  assert.equal(await page.locator('.shortcut').count(), 1);
  console.log('✓ Six formats tactiles, horloge, commandes, météo et favoris Deezer');

  await page.setViewportSize({ width: 820, height: 1180 });
  await tab('Réglages');
  assert.equal(await page.locator('#weekWeather').isVisible(), false);
  await page.fill('#trainEndpoint', 'https://trains.example/departs');
  await click('[data-action="train-endpoint"]');
  await page.locator('.departure').first().waitFor();
  assert.equal(await page.locator('#trainHome .lineH').count(), 1);
  assert.equal(await page.locator('#trainHome .lineC').count(), 2);
  const paris = page.locator('#trainHome .directions > div:first-child');
  assert.match(await paris.innerText(), /00:19/);
  assert.doesNotMatch(await paris.innerText(), /00:14/);
  await click('[data-action=trains]');
  assert.match(await page.locator('#departures').innerText(), /Prévu à 00:09/);
  assert.match(await page.locator('#departures').innerText(), /00:14/);
  await click('#modal [data-action=close]');
  assert.match(await page.locator('#trainHome').innerText(), /00:12/);
  assert.match(await page.locator('#trainHome').innerText(), /\+3 min/);
  assert.match(await page.locator('#trainHome').innerText(), /Supprimé/);
  await page.route('https://trains.example/**', (route) => route.abort());
  await page.route('https://api.open-meteo.com/**', (route) => route.abort());
  await click('#sync');
  await page.locator('#sync:not(.spinning)').waitFor();
  for (const selector of ['#trainHome', '#weather'])
    assert.match(await page.locator(selector).innerText(), /En mémoire/);
  await tab('Réglages');
  await page.fill('#trainEndpoint', '');
  await click('[data-action="train-endpoint"]');
  assert.equal(await page.locator('#trainHome .departure').count(), 0);
  assert.deepEqual(failures, []);
  console.log('✓ Trains à minuit, retards et suppressions, coupure réseau et déconnexion');
}

// Un nouveau contexte, puis arrêt réel du serveur. Aucun appel vers les services publics.
async function offline(browser, server) {
  const context = await browser.newContext({ locale: 'fr-FR' });
  const url = `http://127.0.0.1:${server.address().port}/jarvis-dashboard/`;
  await context.addInitScript(() => Object.defineProperty(navigator, 'onLine', { value: false }));
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  await page.goto(url);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.evaluate(() => localStorage.setItem('jarvisCity', 'Rennes'));
  // L'ancienne fenêtre reste ouverte pendant la bascule vers la nouvelle version.
  server.simulateUpdate = true;
  const updater = await context.newPage();
  await updater.goto(url + 'actualiser.html');
  await updater.click('#updateHome');
  await updater.waitForURL(url, { timeout: 50000 });
  assert.deepEqual(await updater.evaluate(() => caches.keys()), [
    'jarvis-static:%2Fjarvis-dashboard%2F:test-update',
  ]);
  await updater.locator('#nav [data-tab="Réglages"]').click();
  assert.equal(await updater.inputValue('#city'), 'Rennes');
  await updater.locator('a[href="./actualiser.html"]').click();
  await updater.click('#start');
  await updater.locator('#syncUrl').waitFor();
  await updater.close();
  console.log('✓ Mise à jour avec un onglet ouvert, conservation des réglages et accès Santé');
  await page.close();
  await new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  });
  const cold = await context.newPage();
  for (const suffix of ['', 'index.html']) {
    await cold.goto(url + suffix, { timeout: 15000 });
    await cold.locator('#clock').waitFor({ timeout: 10000 });
    assert.match(await cold.locator('#network').textContent(), /Hors ligne/);
    await cold.locator('#nav [data-tab="Réglages"]').click();
    assert.equal(await cold.inputValue('#city'), 'Rennes');
  }
  await context.close();
  console.log('✓ Réouverture hors ligne sans serveur sous /jarvis-dashboard/ et index.html');
}

async function modules(page, url) {
  const { zipSync, strToU8 } = require('../assets/fflate.js');
  const failures = [];
  page.on('pageerror', (e) => failures.push(e.message));
  page.setDefaultTimeout(20000);
  await page.clock.setFixedTime(new Date('2026-10-12T10:00:00+02:00'));
  const tab = (name) => page.locator(`#nav [data-tab="${name}"]`).tap();
  const tap = (selector) => page.locator(selector).tap();
  const action = (id) => tap(`[data-action="${id}"]`);
  const areas = () => page.locator('#bodyFront').getAttribute('aria-label');
  const reply = (route, json) => route.fulfill({ json, headers: { 'Access-Control-Allow-Origin': '*' } });
  await page.route('https://site.api.espn.com/**', (r) => {
    const past = !r.request().url().includes('fixture=true');
    const event = (name, date) => ({
      league: { name },
      date,
      competitions: [
        {
          status: { type: { completed: past } },
          competitors: [
            { homeAway: 'home', team: { id: '1929', displayName: 'Benfica' }, score: { value: 2 } },
            { homeAway: 'away', team: { id: '2', displayName: 'FC Porto' }, score: { value: 1 } },
          ],
        },
      ],
    });
    return reply(r, {
      team: { id: '1929' },
      events: past
        ? [event('Taça de Portugal', '2026-10-10T18:00Z')]
        : [event('UEFA Champions League', '2026-10-22T18:00Z'), event('Primeira Liga', '2026-10-19T18:00Z')],
    });
  });
  await page.route('https://www.thesportsdb.com/**', (r) =>
    reply(r, {
      events: [
        {
          idLeague: '4509',
          idHomeTeam: '134108',
          strHomeTeam: 'Benfica',
          strAwayTeam: 'Sporting CP',
          dateEvent: '2026-10-13',
          strTime: '18:30:00',
        },
      ],
    }),
  );
  await page.addInitScript(() => {
    if (!sessionStorage.fresh) {
      localStorage.clear();
      sessionStorage.fresh = '1';
    }
  });
  await page.goto(url);
  await page.locator('#sync:not(.spinning)').waitFor();
  await tab('Benfica');
  for (const [key, label] of Object.entries({
    portugal: '2 – 1',
    league: 'Sporting',
    europe: 'Ligue des champions',
    liga: 'Liga Portugal',
  })) {
    await tap('[data-cup="' + key + '"]');
    assert.equal(await page.locator('.game').count(), 1, key);
    assert.ok((await page.locator('.game').innerText()).includes(label), key);
  }
  await tab('Sport');
  const save = async (types) => {
    await action('log-session');
    for (const type of types) await tap('#routineList input[value="' + type + '"]');
    await tap('#saveRoutines');
  };
  assert.match(await areas(), /Aucune zone/);
  await tap('[data-example]');
  assert.equal(await page.locator('[data-area=pec] strong').innerText(), '8');
  assert.equal(await page.evaluate(() => gymEntries.length + completed.length), 0);
  await tap('[data-example]');
  await tap('[data-water="2"]');
  await tap('[data-water="-1"]');
  assert.equal(await page.evaluate(() => makeBackup().water.days[gymDate()]), 1);
  await page.fill('#planText', 'Dos biceps demain à 19h');
  await tap('#planForm button');
  assert.equal(await page.inputValue('#plannedType'), 'pull');
  assert.equal(await page.inputValue('#plannedDate'), '2026-10-13');
  assert.equal(await page.inputValue('#plannedStart'), '19:00');
  await tap('#sportEditor .primary');
  await tap('[data-plan-id]');
  await tap('#delayPlan');
  await tap('#sportEditor .primary');
  assert.equal(await page.evaluate(() => personalEvents[0].date), '2026-10-14');
  assert.match(await areas(), /Aucune zone/);
  await tap('[data-plan-id]');
  page.once('dialog', (d) => d.accept());
  await tap('#removePlan');
  assert.equal(await page.evaluate(() => personalEvents.length), 0);
  await page.fill('#gym-exercise', 'Développé couché');
  await page.fill('#gym-sets', '4');
  await action('gym-add');
  assert.equal(await page.locator('[data-area=pec] strong').innerText(), '4');
  assert.doesNotMatch(await areas(), /Quadriceps/);
  const position = await page.locator('#bodyFront').boundingBox();
  await page
    .locator('#bodyFront')
    .tap({ position: { x: position.width * 0.61, y: position.height * 0.265 } });
  assert.equal(await page.locator('[data-area=pec]').getAttribute('aria-pressed'), 'true');
  await tap('[data-area=pec]');
  page.once('dialog', (d) => d.accept());
  await action('gym-delete');
  assert.match(await areas(), /Aucune zone/);
  console.log('✓ Simulation isolée, volume musculaire, sélection tactile, eau et report dans l’agenda');
  await save(['push', 'full', 'pull']);
  assert.match(await areas(), /Pectoraux, Triceps/);
  assert.match(await areas(), /Épaules, Abdominaux/);
  assert.match(await areas(), /Dos, Biceps/);
  await tap('[data-isolate="push"]');
  assert.doesNotMatch(await areas(), /Dos|Abdominaux/);
  await save(['push', 'pull']);
  assert.doesNotMatch(await areas(), /Pectoraux|Dos/);
  await save(['full']);
  assert.match(await areas(), /Aucune zone/);
  await save(['pull']);
  await tap('[data-rot="1"]');
  assert.ok(await page.evaluate(() => viewAngle > 0));
  await page.selectOption('#bodyBuild', 'athletic');
  const xml = `<HealthData locale="fr_FR">
 <Record type="HKQuantityTypeIdentifierStepCount" unit="count" sourceName="iPhone" value="2000" startDate="2026-10-12 08:00:00 +0200"/>
 <Record type="HKQuantityTypeIdentifierStepCount" unit="count" sourceName="Watch" value="2700" startDate="2026-10-12 08:00:00 +0200"/>
 <Workout workoutActivityType="HKWorkoutActivityTypeRunning" startDate="2026-10-12 07:00:00 +0200" endDate="2026-10-12 07:40:00 +0200"><WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" sum="5800" unit="m"/></Workout>
 <Workout workoutActivityType="HKWorkoutActivityTypeCycling" startDate="2026-10-11 08:00:00 +0200" endDate="2026-10-11 08:50:00 +0200"/>
 </HealthData>`;
  const zip = zipSync({
    'apple_health_export/export_cda.xml': strToU8('<ignored/>'),
    'apple_health_export/export.xml': strToU8(xml),
    'routes/1.gpx': strToU8('ignored'),
  });
  await page.setInputFiles('#healthFile', {
    name: 'export.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zip),
  });
  await page.check('#rememberHealth');
  await tap('#acceptHealth');
  await page.locator('#health-details').waitFor();
  assert.deepEqual(
    await page.evaluate(() => [
      health.days[0].steps,
      health.workouts[0].distance,
      health.workouts[1].minutes,
    ]),
    [2700, 5.8, 50],
  );
  assert.match(await areas(), /Mollets/);
  assert.equal(await page.evaluate(() => muscleVolume(activations()).calf.sets), 0);
  await tap('[data-gold]');
  assert.equal(await page.evaluate(() => muscleColors(activations()).calf === routines.run.color), true);
  await tap('[data-isolate="bike"]');
  assert.equal(await page.evaluate(() => muscleColors(activations()).calf === routines.bike.color), true);
  assert.equal(await page.locator('[data-isolate="bike"]').isEnabled(), true);
  await tap('[data-period="1"]');
  assert.equal(await page.locator('[data-isolate="bike"]').isEnabled(), false);
  assert.equal(await page.locator('[data-isolate="run"]').isEnabled(), true);
  const backup = await page.evaluate(() => makeBackup());
  assert.deepEqual(backup.routines, [{ date: '2026-10-12', type: 'pull' }]);
  assert.doesNotMatch(JSON.stringify(backup), /Running|2700/);
  await page.reload();
  await tab('Sport');
  assert.equal(await page.inputValue('#bodyBuild'), 'athletic');
  assert.equal(await page.evaluate(() => water.days[gymDate()]), 1);
  page.once('dialog', (d) => d.accept());
  await action('health-clear');
  assert.doesNotMatch(await areas(), /Mollets/);
  assert.match(await areas(), /Dos, Biceps/);
  await page.setInputFiles('#healthFile', {
    name: 'export.xml',
    mimeType: 'application/xml',
    buffer: Buffer.from(xml),
  });
  await tap('#acceptHealth');
  assert.match(await areas(), /Mollets/);
  await page.reload();
  await tab('Sport');
  assert.doesNotMatch(await areas(), /Mollets/);
  await tab('Kishta');
  await action('kishta-pause');
  await action('kishta-turn-right');
  assert.equal(await page.getAttribute('#kishta-stage', 'data-paused'), 'true');
  assert.deepEqual(failures, []);
  console.log(
    '✓ Quatre compétitions, carte musculaire, séances, Santé ZIP et XML, confidentialité et rotation de Kishta',
  );
}

async function main() {
  const engine = process.env.BROWSER || 'chromium';
  assert.ok(['chromium', 'webkit'].includes(engine), 'BROWSER doit valoir chromium ou webkit');
  const server = process.env.BASE_URL ? null : await serve();
  let browser;
  try {
    const url = process.env.BASE_URL || `http://127.0.0.1:${server.address().port}/`;
    const executablePath = engine === 'webkit' ? webkit.executablePath() : process.env.CHROMIUM_PATH;
    browser = await (engine === 'webkit' ? webkit : chromium).launch({ executablePath });
    if (server && process.argv.includes('--offline')) {
      await offline(browser, server);
      return;
    }
    const context = await browser.newContext({
      viewport: { width: 1180, height: 820 },
      isMobile: true,
      hasTouch: true,
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
      serviceWorkers: 'block',
    });
    await isolate(context, new URL(url).origin);
    if (!process.argv.includes('--modules')) {
      const first = await context.newPage();
      await parcours(first, url);
      await first.close();
      const connected = await context.newPage();
      await services(connected, url);
      await connected.close();
    }
    const additions = await context.newPage();
    await modules(additions, url);
    await context.close();
    if (server) await offline(browser, server);
  } finally {
    await browser?.close();
    server?.close();
  }
}

module.exports = { serve, isolate };
if (require.main === module)
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
