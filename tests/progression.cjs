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
      isMobile: true,
      viewport: { width: 390, height: 844 },
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    await isolate(ctx, origin);
    const page = await ctx.newPage(),
      errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.setDefaultTimeout(16000);
    const tap = (sel) => page.tap(sel);
    const close = () => tap('#modal [data-action=close]');
    const backup = () => page.evaluate(() => makeBackup());
    const restore = (b) =>
      Promise.all([page.waitForEvent('load'), page.evaluate((value) => restoreBackup(value), b)]);
    const status = async (pct, drink, meal, people) => {
      const values = await page.locator('#dayScore,.dayItem small').allTextContents();
      assert.deepEqual(
        values.map((x) => x.replace(/\s/g, ' ')),
        [pct + '%', drink, meal, people],
      );
    };
    await page.clock.setFixedTime(new Date('2027-03-28T23:59:30+02:00'));
    await page.goto(origin);
    const legacy = await backup();
    delete legacy.dailyProgress;
    await status(0, '0 / 2 L', '0 / 3 repas', '0 / 1');
    assert.equal(await page.locator('#overview input, .timerTile, #top [data-action=commands]').count(), 0);
    assert.ok(
      (await page.locator('.dayTile').boundingBox()).y < (await page.locator('#daily').boundingBox()).y,
    );
    await tap('.day-drink[data-life]');
    await tap('#modal [data-water="2"]');
    await close();
    await status(8, '0,5 / 2 L', '0 / 3 repas', '0 / 1');
    await tap('[data-action=day-goals]');
    await page.fill('#dayGlasses', '2');
    assert.equal(await page.textContent('#dayLitres'), '0,5 L');
    await page.fill('#peopleGoal', '2');
    await page.fill('#nutritionGoal', '2');
    await tap('#dayGoals .primary');
    await status(33, '0,5 / 0,5 L', '0 / 2 repas', '0 / 2');
    await tap('#nav [data-tab=Sport]');
    assert.match(await page.textContent('#cards #drinkTotal'), /0,5 L.*0,5 L/);
    await tap('#cards [data-water="1"]');
    await tap('#nav [data-tab=Accueil]');
    await status(33, '0,75 / 0,5 L', '0 / 2 repas', '0 / 2');
    console.log('✓ Eau partagée avec Sport, objectifs et plafonnement des anneaux');

    await tap('[data-progress=meals]');
    assert.ok(await page.isDisabled('#mealNext'));
    await tap('#addMeal');
    await page.selectOption('#mealForm select', 'Dîner');
    await page.fill('#mealForm [name=note]', 'Riz <test> et légumes');
    await page.fill('#mealForm [name=protein]', '15,5');
    await page.fill('#mealForm [name=kcal]', '450');
    await tap('#mealForm .primary');
    assert.match(await page.textContent('.mealTotals'), /450 kcal · 15,5 g/);
    assert.equal(await page.locator('.mealEntries test').count(), 0);
    await tap('[data-meal]');
    await page.fill('#mealForm [name=protein]', '20.5');
    await tap('#mealForm .primary');
    await tap('#mealPrev');
    assert.equal(await page.inputValue('#mealDate'), '2027-03-27');
    await tap('#addMeal');
    await tap('#mealForm .primary');
    await tap('#mealNext');
    assert.equal(await page.locator('[data-meal]').count(), 1);
    await close();
    await status(50, '0,75 / 0,5 L', '1 / 2 repas', '0 / 2');
    await tap('[data-action=day-goals]');
    await page.selectOption('#dayMetric', 'protein');
    assert.equal(await page.inputValue('#nutritionGoal'), '');
    await page.fill('#nutritionGoal', '41');
    await tap('#dayGoals .primary');
    await status(50, '0,75 / 0,5 L', '20,5 / 41 g', '0 / 2');
    await tap('[data-action=day-goals]');
    await page.selectOption('#dayMetric', 'kcal');
    await page.fill('#nutritionGoal', '1800');
    await tap('#dayGoals .primary');
    await status(42, '0,75 / 0,5 L', '450 / 1 800 kcal', '0 / 2');
    await tap('[data-action=day-goals]');
    await page.selectOption('#dayMetric', 'meals');
    assert.equal(await page.inputValue('#nutritionGoal'), '2');
    await tap('#dayGoals .primary');
    console.log('✓ Journal daté, saisie décimale, correction et changement de mesure');

    await tap('[data-person=today]');
    await tap('#modal [data-person=new]');
    await page.fill('#personName', 'Alice');
    await tap('#personForm .primary');
    await status(50, '0,75 / 0,5 L', '1 / 2 repas', '0 / 2');
    for (const kind of ['text', 'call']) {
      await tap('[data-person=today]');
      await tap('#talkForm [value=' + kind + ']');
      await tap('#talkForm .primary');
      await status(67, '0,75 / 0,5 L', '1 / 2 repas', '1 / 2');
    }
    await tap('#nav [data-tab=Proches]');
    await tap('#cards [data-person=new]');
    await page.fill('#personName', 'Zoé');
    await tap('#personForm .primary');
    await tap('#nav [data-tab=Accueil]');
    await tap('[data-person=today]');
    assert.equal(await page.locator('#talkForm option:checked').textContent(), 'Zoé');
    await tap('#talkForm .primary');
    await status(83, '0,75 / 0,5 L', '1 / 2 repas', '2 / 2');
    await tap('[data-progress=meals]');
    await tap('#addMeal');
    await tap('#mealForm .primary');
    await close();
    await page.reload();
    await status(100, '0,75 / 0,5 L', '2 / 2 repas', '2 / 2');
    assert.deepEqual(
      await page
        .locator('.ringValue')
        .evaluateAll((all) => all.map((x) => x.getAttribute('stroke-dashoffset'))),
      ['0', '0', '0'],
    );
    console.log('✓ Une validation par proche, création et échanges depuis l’accueil, persistance');

    const saved = await backup();
    assert.equal(saved.dailyProgress.entries.length, 3);
    const invalid = structuredClone(saved);
    invalid.dailyProgress.entries[0].protein = -1;
    assert.equal(await page.evaluate((b) => checkBackup(b), invalid), false);
    assert.equal(await page.evaluate((b) => checkBackup(b), legacy), true);
    assert.equal(await page.evaluate((b) => checkBackup(b), saved), true);
    await tap('[data-progress=meals]');
    await page.locator('[data-meal]').first().tap();
    page.once('dialog', (d) => d.accept());
    await tap('#deleteMeal');
    await close();
    await status(83, '0,75 / 0,5 L', '1 / 2 repas', '2 / 2');
    await restore(legacy);
    assert.equal((await backup()).dailyProgress.entries.length, 2);
    await restore(saved);
    await status(100, '0,75 / 0,5 L', '2 / 2 repas', '2 / 2');
    await tap('.day-drink[data-life]');
    await page.clock.setFixedTime(new Date('2027-03-29T00:00:01+02:00'));
    await page.evaluate(() => tick());
    await status(0, '0 / 0,5 L', '0 / 2 repas', '0 / 2');
    assert.match(await page.textContent('#modal #drinkTotal'), /^0 L/);
    await close();
    await tap('[data-progress=meals]');
    await tap('#mealPrev');
    assert.equal(await page.locator('[data-meal]').count(), 2);
    assert.deepEqual(errors, []);
    console.log('✓ Suppression, sauvegardes nouvelles et anciennes, minuit local sans perte de l’historique');
  } finally {
    await browser?.close();
    server.close();
  }
}
check().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
