'use strict';
// Comportement des deux suivis, dans un profil vierge et sans réseau externe.
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const { serve, isolate } = require('./parcours.cjs');
async function check() {
  const server = await serve();
  const url = 'http://127.0.0.1:' + server.address().port;
  const wk = process.env.BROWSER === 'webkit';
  let b;
  try {
    b = await (wk ? webkit : chromium).launch({
      executablePath: wk ? webkit.executablePath() : process.env.CHROMIUM_PATH,
    });
    const ctx = await b.newContext({
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
      isMobile: true,
      hasTouch: true,
      viewport: { width: 1180, height: 820 },
    });
    await isolate(ctx, url);
    const p = await ctx.newPage(),
      errors = [];
    p.on('pageerror', (err) => errors.push(err.message));
    p.setDefaultTimeout(18000);
    const tap = (sel) => p.locator(sel).first().tap();
    const tab = (name) => tap(`#nav [data-tab="${name}"]`);
    const snap = () => p.evaluate(() => makeBackup());
    const date = async (stamp) => {
      await p.clock.setFixedTime(new Date(stamp));
      await p.evaluate(() => {
        lastMinute = -1;
        tick();
      });
    };
    await p.clock.setFixedTime(new Date('2027-03-29T10:00:00+02:00'));
    await p.goto(url);
    const before = await snap();
    assert.equal(await p.locator('button[data-tab=EPS]').count(), 0);
    await tab('Proches');
    await p.fill('#personName', 'Élie <test>');
    await p.fill('#personBirthday', '31/02');
    await tap('#personForm .primary');
    assert.equal((await snap()).people.length, 0);
    await p.fill('#personBirthday', '29/03');
    await p.fill('#personNote', 'Café samedi');
    await tap('#personForm .primary');
    assert.equal(await p.locator('.personName strong').textContent(), 'Élie <test>');
    assert.equal(await p.locator('#peopleList test').count(), 0);
    await tap('[data-person="log"]');
    await tap('input[name=kind][value=text]');
    await p.fill('#talkForm [name=date]', '2027-03-22');
    await p.fill('#talkForm [name=note]', 'Nouvel appartement');
    await tap('#talkForm .primary');
    assert.match(await p.textContent('[data-person="due"]'), /1/);
    await tap('[data-person=due]');
    await tap('.personView');
    assert.match(await p.textContent('#modal'), /Nouvel appartement/);
    await tap('[data-person=plan]');
    const id = (await snap()).people[0].id;
    assert.equal(await p.inputValue('#eventPerson'), id);
    await p.fill('#eventTitle', 'Café ensemble');
    await tap('[data-action=add-event]');
    await tap('.agendaEvent .eventPerson');
    assert.match(await p.textContent('#modalHeading'), /Élie/);
    await tap('#modal [data-action=close]');
    await tab('Proches');
    assert.match(await p.textContent('.peopleLayout'), /Café ensemble/);
    await tab('Accueil');
    assert.match(await p.textContent('#peopleToday'), /Anniversaire d’Élie <test> · 1 proche à contacter/);
    await tab('Agenda');
    await tap('[data-action="agenda-today"]');
    await tap('.personReminder');
    await tap('#modal [data-person=log]');
    await tap('#talkForm .primary');
    assert.equal((await snap()).people[0].log.length, 2);
    await tab('Proches');
    assert.match(await p.textContent('[data-person=due]'), /0/);
    await tap('.personView');
    await tap('[data-person=edit]');
    await p.fill('#personBirthday', '29/02');
    await p.fill('#personName', 'Élie');
    await tap('#personForm .primary');
    assert.match(await p.textContent('.peopleLayout'), /Anniversaire d’Élie/);
    assert.equal((await snap()).events.at(-1).personId, id);
    console.log('✓ Proches, anniversaire, changement d’heure, rappel, agenda et saisie sans HTML');
    await tab('Accueil');
    await tap('[data-supp=home]');
    await tap('[data-supp=new]');
    await tap('.presetList button');
    await p.fill('#suppTime', '08:00');
    await p.fill('#suppDose', 'Ma dose');
    await p.fill('#suppStock', '12');
    await p.fill('#suppSince', '2027-03-22');
    await tap('[name=weekday][value="1"]');
    await tap('#suppForm .primary');
    assert.equal((await snap()).supplements[0].days.length, 6);
    await tap('#habits [data-supp=toggle]');
    assert.equal(await p.getAttribute('#habits [data-supp=toggle]', 'aria-pressed'), 'true');
    await tap('#habits [data-supp=open]');
    assert.match(await p.textContent('#suppWeek'), /11 prises/);
    assert.ok(await p.isDisabled('#suppWeek [data-date="2027-03-30"]'));
    await tap('[data-supp=prev]');
    assert.ok(await p.isDisabled('#suppWeek [data-date="2027-03-23"]'));
    await tap('#suppWeek [data-date="2027-03-28"]');
    assert.match(await p.textContent('#suppWeek'), /10 prises/);
    await tap('[data-supp=next]');
    await tap('#suppWeek [data-supp=edit]');
    await p.fill('#suppName', 'Test vitamine');
    await tap('#suppForm .primary');
    await tap('#modal [data-action=close]');
    await tab('Sport');
    await tap('[data-jump="#suppPanel"]');
    assert.equal(await p.getAttribute('#suppPanel [data-supp=toggle]', 'aria-pressed'), 'true');
    await tap('#suppPanel [data-supp=toggle]');
    await tap('#suppPanel [data-supp=open]');
    assert.match(await p.textContent('#suppWeek'), /11 prises/);
    await tap('#modal [data-action=close]');
    await p.reload();
    await tap('[data-supp=home]');
    assert.match(await p.textContent('#habits'), /Test vitamine/);
    await date('2027-03-30T00:02:00+02:00');
    assert.match(await p.textContent('#habits'), /Aucune prise/);
    await date('2027-03-31T00:02:00+02:00');
    assert.equal(await p.getAttribute('#habits [data-supp=toggle]', 'aria-pressed'), 'false');
    await date('2027-04-05T00:01:00+02:00');
    assert.match(await p.textContent('#peopleToday'), /1 proche/);
    console.log(
      '✓ Compléments, horaire, jours, historique, annulation et stock commun entre Accueil et Sport',
    );
    const saved = await snap();
    assert.ok(await p.evaluate((b) => checkBackup(b), saved));
    const legacy = { ...before };
    delete legacy.people;
    delete legacy.supplements;
    const invalid = structuredClone(saved);
    invalid.people[0].log[0].kind = 'oops';
    assert.equal(await p.evaluate((b) => checkBackup(b), invalid), false);
    const twice = structuredClone(saved);
    twice.supplements[0].taken.push('2027-03-28');
    assert.equal(await p.evaluate((b) => checkBackup(b), twice), false);
    const restore = (b) => Promise.all([p.waitForEvent('load'), p.evaluate((b) => restoreBackup(b), b)]);
    await restore(legacy);
    assert.deepEqual((await snap()).people, saved.people);
    assert.deepEqual((await snap()).supplements, saved.supplements);
    await restore(saved);
    await p.setViewportSize({ width: 390, height: 844 });
    await tab('Proches');
    await tap('.personView');
    await tap('[data-person=edit]');
    p.once('dialog', (d) => d.accept());
    await tap('[data-person=delete]');
    assert.equal((await snap()).people.length, 0);
    assert.equal((await snap()).events.length, saved.events.length);
    await tab('Accueil');
    await tap('[data-supp=home]');
    await tap('#habits [data-supp=open]');
    await tap('.suppEdit');
    p.once('dialog', (d) => d.accept());
    await tap('#suppDelete');
    assert.equal((await snap()).supplements.length, 0);
    await restore(saved);
    assert.deepEqual((await snap()).people, saved.people);
    assert.deepEqual((await snap()).supplements, saved.supplements);
    assert.deepEqual(errors, []);
    console.log(
      '✓ Suppressions sur mobile, restauration des deux suivis et compatibilité des anciennes sauvegardes',
    );
  } finally {
    await b?.close();
    server.close();
  }
}
check().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
