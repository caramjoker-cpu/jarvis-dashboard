const vm = require('node:vm');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const today = { date: '2027-01-02', rest: 0, walkHR: 0, steps: 0, active: 0 };
const ctx = vm.createContext({
  readJSON: () => ({ latest: today.date, days: [today, { date: '2027-01-01', rest: 61 }], workouts: [] }),
  icon: () => '', esc: String, cap: String, dayFromKey: d => new Date(d),
  localDayKey: d => d.toISOString().slice(0, 10),
  addDays: (d, n) => new Date(+d + n * 86400000),
  document: { addEventListener() {} },
});
vm.runInContext(fs.readFileSync(__dirname + '/../health.js', 'utf8'), ctx);
const render = () => vm.runInContext("healthMetric = 'rest'; healthDetails()", ctx);
const html = render();
for (const key of ['rest', 'walkHR']) assert.match(html, new RegExp('data-metric="' + key + '"[^<]*<span>[^<]*</span><strong>—</strong>'));
assert.equal(html.match(/<strong>0<\/strong>/g).length, 2);
assert.match(html, /indisponible/);
assert.match(html, /61 bpm/);
assert.match(html, /aria-current="date"><small>—<\/small><span><i style="height:0%/);
today.rest = 56;
assert.match(render(), /<strong>56<\/strong> <small>bpm/);
assert.doesNotMatch(render(), /indisponible/);
console.log('BPM OK');
