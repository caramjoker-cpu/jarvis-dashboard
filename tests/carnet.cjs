'use strict';
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const { serve, isolate } = require('./parcours.cjs');
async function check() {
  const server = await serve();
  let browser;
  try {
    const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
    browser = await engine.launch({
      executablePath: engine === webkit ? webkit.executablePath() : process.env.CHROMIUM_PATH,
    });
    const origin = 'http://127.0.0.1:' + server.address().port;
    const ctx = await browser.newContext({
      hasTouch: true,
      viewport: { width: 1180, height: 820 },
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    await isolate(ctx, origin);
    const p = await ctx.newPage(),
      errors = [];
    p.setDefaultTimeout(20000);
    p.on('pageerror', (err) => errors.push(err.message));
    const tab = (name) => p.locator(`#nav [data-tab="${name}"]`).tap();
    const click = (key) => p.locator(`[data-life="${key}"]:visible`).first().tap();
    const section = (key) => p.locator(`[data-life=section][data-id="${key}"]`).tap();
    const snapshot = () => p.evaluate(() => makeBackup());
    const add = async (title) => {
      await click('quick-entry');
      await p.fill('#quickTitle', title);
      await p.locator('#quick button:last-child').tap();
    };
    await p.clock.setFixedTime(new Date('2027-01-02T18:24:00+01:00'));
    await p.goto(origin);
    await p.evaluate(() => document.fonts.ready);
    assert.equal(await p.textContent('#hello'), 'Bonsoir.');
    await add('Préparer <natation> demain');
    assert.equal(await p.inputValue('#todoDate'), '2027-01-03');
    await p.check('#important');
    await p.tap('#submitTask');
    const first = await snapshot();
    assert.equal(first.life.tasks[0].title, 'Préparer <natation>');
    assert.ok(first.life.tasks[0].important);
    await click('schedule');
    await p.tap('.weekStrip button:last-child');
    assert.equal(await p.locator('.agendaSection .taskLine').count(), 1);
    await click('check-task');
    assert.equal((await snapshot()).life.tasks[0].done, '2027-01-02');
    await tab('Accueil');
    await add('Conseil demain à 16h30');
    assert.equal(await p.inputValue('#entryKind'), 'event');
    await p.tap('#submitTask');
    assert.equal(await p.inputValue('#eventStart'), '16:30');
    assert.equal(await p.inputValue('#eventTitle'), 'Conseil');
    await p.tap('[data-action="add-event"]');
    await tab('Accueil');
    await add('Dos biceps lundi à 19h');
    assert.equal(await p.inputValue('#entryKind'), 'sport');
    await p.tap('#submitTask');
    assert.equal(await p.inputValue('#plannedType'), 'pull');
    assert.equal(await p.inputValue('#plannedDate'), '2027-01-04');
    assert.equal(await p.inputValue('#plannedStart'), '19:00');
    await p.tap('#sportEditor .primary');
    assert.equal((await snapshot()).events.length, 2);
    console.log('✓ Saisie rapide, agenda, priorité et séance à cheval sur deux semaines');
    await tab('Accueil');
    await click('water');
    await p.tap('#modal [data-water="1"]');
    await p.tap('#modal [data-action=close]');
    assert.equal((await snapshot()).water.days['2027-01-02'], 1);
    await click('habit');
    await tab('Carnet');
    await click('new-habit');
    await p.fill('#habitName', 'Marcher');
    await p.check('#pinHabit');
    await p.tap('#habitForm .primary');
    await p.tap('.trackDay[data-life=habit][data-day="2027-01-01"]');
    assert.deepEqual((await snapshot()).life.habits[0].days, ['2027-01-01']);
    assert.ok(await p.locator('.trackDay[data-day="2027-01-03"]').first().isDisabled());
    await section('goals');
    await click('new-goal');
    await p.fill('#goalTitle', 'Cycle natation');
    await p.fill('#unit', 'fiches');
    await p.fill('#target', '4');
    await p.tap('#goalForm .primary');
    await click('add');
    assert.equal(await p.textContent('.goal .scoreRing'), '25%');
    await section('journal');
    await p.fill('#journalText', 'Une page <privée> & deux idées');
    await p.fill('#journalDate', '2026-12-30');
    await p.fill('#journalText', 'Autre page');
    await p.locator('#entries button').first().tap();
    assert.equal(await p.inputValue('#journalText'), 'Une page <privée> & deux idées');
    await section('timer');
    await click('duration');
    await p.fill('#customMinutes', '1');
    await p.tap('#minutesForm .primary');
    await click('start');
    await p.clock.setFixedTime(new Date('2027-01-02T18:24:30+01:00'));
    await click('start');
    assert.equal(await p.textContent('#remaining'), '00:30');
    await p.reload();
    assert.equal(await p.locator('#remaining, #overview input, #top [data-action=commands]').count(), 0);
    assert.ok(await p.isHidden('#running'));
    assert.ok(await p.isVisible('.dayTile'));
    await tab('Carnet');
    await section('timer');
    assert.equal(await p.textContent('#remaining'), '00:30');
    await click('start');
    await p.clock.setFixedTime(new Date('2027-01-02T18:25:01+01:00'));
    await p.evaluate(() => tick());
    await p.reload();
    assert.equal((await snapshot()).life.sessions.length, 1);
    console.log('✓ Eau, habitudes, objectifs, journal, minuteur et passage hors de l’application');
    await tab('Multimédia');
    await click('new-book');
    await p.fill('#bookName', 'Essai');
    await p.fill('#pages', '144');
    await p.fill('#bookPage', '36');
    await p.tap('#bookForm .primary');
    assert.match(await p.textContent('.book'), /25 %/);
    await tab('Réglages');
    await p.tap('[data-life=theme][data-id=alpes]');
    await p.fill('#greetName', 'Camille');
    await p.tap('#personal .primary');
    await p.reload();
    assert.equal(await p.getAttribute('body', 'data-theme'), 'alpes');
    assert.equal(await p.textContent('#hello'), 'Bonsoir, Camille.');
    const saved = await snapshot();
    const legacy = { ...saved };
    delete legacy.life;
    assert.ok(await p.evaluate((b) => checkBackup(b), saved));
    assert.ok(await p.evaluate((b) => checkBackup(b), legacy));
    const invalid = structuredClone(saved);
    invalid.life.tasks[0].id = '"><svg>';
    assert.equal(await p.evaluate((b) => checkBackup(b), invalid), false);
    await Promise.all([p.waitForEvent('load'), p.evaluate((b) => restoreBackup(b), legacy)]);
    assert.deepEqual((await snapshot()).life, saved.life);
    await p.evaluate(() => localStorage.removeItem(life.storageKey));
    await p.reload();
    assert.equal((await snapshot()).life.tasks.length, 0);
    await Promise.all([p.waitForEvent('load'), p.evaluate((b) => restoreBackup(b), saved)]);
    assert.deepEqual((await snapshot()).life, saved.life);
    assert.deepEqual(errors, []);
    console.log('✓ Lecture, personnalisation, rejet des données invalides, restauration avec et sans carnet');
  } finally {
    await browser?.close();
    server.close();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
