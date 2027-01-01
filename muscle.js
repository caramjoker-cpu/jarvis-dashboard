'use strict';
const routineKey = 'jarvisWorkoutsV13';
const routines = {
  push: { title: 'Pectoraux · Triceps', color: '#ff718b', areas: ['pec', 'tri'] },
  pull: { title: 'Dos · Biceps', color: '#49ccff', areas: ['back', 'bi'] },
  full: {
    title: 'Épaules · Jambes · Abdos',
    color: '#b895ff',
    areas: ['delt', 'core', 'quad', 'ham', 'calf'],
  },
  run: { title: 'Course à pied', color: '#56e5b6', areas: ['calf', 'ham', 'quad'] },
  bike: { title: 'Vélo', color: '#ffbd65', areas: ['quad', 'ham', 'calf'] },
};
const areaNames = {
  pec: 'Pectoraux',
  tri: 'Triceps',
  back: 'Dos',
  bi: 'Biceps',
  delt: 'Épaules',
  core: 'Abdominaux',
  quad: 'Quadriceps',
  ham: 'Ischio-jambiers',
  calf: 'Mollets',
};
function validRoutines(rows) {
  return (
    Array.isArray(rows) &&
    rows.length <= 5000 &&
    rows.every((r) => r && gymValidDate(r.date) && Object.hasOwn(routines, r.type)) &&
    new Set(rows.map((r) => r.date + r.type)).size === rows.length
  );
}
let completed = readJSON(routineKey, []);
if (!validRoutines(completed)) completed = [];
const bodyBuilds = { fine: 'Fine', regular: 'Standard', athletic: 'Athlétique', large: 'Large' };
let bodyBuild = readValue('jarvisBodyBuild');
if (!Object.hasOwn(bodyBuilds, bodyBuild)) bodyBuild = 'regular';
let muscleDate = '',
  muscleSpan = 7,
  isolated = '',
  viewAngle = 0;
const muscleRules = [
  [
    'pec',
    /pectora|\bpecs?\b|chest|bench|developpe (?:couche|incline|decline)|pompes?|ecarte|butterfly|pec deck/,
  ],
  ['tri', /triceps?|dips?|barre au front|skull crusher|push ?down/],
  ['back', /\bdos\b|tirage|tractions?|rowing|pull ?up|lat pull|chin ?up|pullover/],
  ['bi', /biceps?|\bcurl/],
  ['delt', /epaule|delto|militaire|shoulder|developpe assis|elevation|oiseau|overhead/],
  ['core', /abdo|abdominal|\babs\b|gainage|crunch|planche|plank|sit ?up|oblique|releve de jambes/],
  [
    'quad',
    /squat|presse (?:a |aux )?(?:cuisses|jambes)|quadriceps?|leg (?:press|extension)|fentes?|\bjambes\b/,
  ],
  ['ham', /ischio|souleve de terre|deadlift|leg curl|fentes?|\bjambes\b/],
  ['calf', /mollet|calf|calves|\bjambes\b/],
];
function gymAreas(entry) {
  if (Object.hasOwn(routines, entry.target)) return [[entry.target, routines[entry.target].areas]];
  if (entry.target === 'none') return [];
  const text = entry.exercise
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!Object.hasOwn(areaNames, entry.target) && /velo|cyclisme|cycling|bicyc|vtt/.test(text))
    return [['bike', routines.bike.areas]];
  if (!Object.hasOwn(areaNames, entry.target) && /course|running|jogging|footing/.test(text))
    return [['run', routines.run.areas]];
  const muscleText = text.replace(/releve de jambes/g, 'abdos');
  const groups = Object.hasOwn(areaNames, entry.target)
    ? [entry.target]
    : muscleRules
        .filter(([key, test]) => test.test(key === 'bi' ? muscleText.replace(/leg curl/g, '') : muscleText))
        .map(([area]) => area);
  return ['push', 'pull', 'full']
    .map((k) => [k, routines[k].areas.filter((a) => groups.includes(a))])
    .filter(([, areas]) => areas.length);
}
function muscleChoices(value) {
  return [
    ['', 'Détection automatique'],
    ...Object.entries(areaNames),
    ...Object.entries(routines).map(([k, r]) => [k, r.title]),
    ['none', 'Sans coloration'],
  ]
    .map(([key, title]) => `<option value="${key}" ${key === value ? 'selected' : ''}>${title}</option>`)
    .join('');
}
function activations() {
  const end = muscleDate || gymDate(),
    from = localDayKey(addDays(dayFromKey(end), 1 - muscleSpan));
  const records = [];
  const append = (date, id, areas = routines[id].areas) => {
    if (date >= from && date <= end && date <= gymDate()) records.push({ date, id, areas });
  };
  for (const e of gymEntries) for (const [id, areas] of gymAreas(e)) append(e.date, id, areas);
  for (const w of [...(health?.workouts || [])].reverse()) {
    if (w.kind === 'Running' || w.kind === 'Cycling') append(w.date, w.kind === 'Running' ? 'run' : 'bike');
  }
  for (const r of completed) append(r.date, r.type);
  return records.sort((a, b) => a.date.localeCompare(b.date));
}
function muscleColors(rows) {
  const colors = {};
  for (const row of rows)
    if (!isolated || row.id === isolated) for (const area of row.areas) colors[area] = routines[row.id].color;
  return colors;
}
function muscleContent() {
  const rows = activations();
  const end = muscleDate || gymDate();
  if (!rows.some((row) => row.id === isolated)) isolated = '';
  const colors = muscleColors(rows);
  const choices = Object.entries(routines)
    .map(([id, r]) => {
      const days = new Set(rows.filter((row) => row.id === id).map((row) => row.date));
      return `<button data-isolate="${id}" style="--zone:${r.color}" aria-pressed="${isolated === id}" ${!days.size ? 'disabled' : ''}><i></i><span>${r.title}</span><small>${days.size ? days.size + ' j' : '—'}</small></button>`;
    })
    .join('');
  const description =
    Object.keys(colors)
      .map((k) => areaNames[k])
      .join(', ') || 'Aucune zone activée';
  return `<div class="muscleHeader"><h2>Mon hologramme</h2><div class="period" role="group" aria-label="Période affichée">${[1, 7, 30].map((n) => `<button aria-pressed="${muscleSpan === n}" data-period="${n}">${n === 1 ? 'Jour' : n + ' jours'}</button>`).join('')}</div>
 <button class="btn primary" data-action="log-session">${icon('plus', 17)} Séance effectuée</button></div>
 <div class="bodyLayout"><div class="anatomy">
 <div class="bodyStage"><canvas width="380" height="800" id="bodyFront" role="img" aria-label="Vue antérieure · ${description}"></canvas><canvas width="380" height="800" id="bodyBack" role="img" aria-label="Vue postérieure · ${description}"></canvas></div>
 <div class="bodyTools"><button class="tool" data-rot="-1" aria-label="Pivoter à gauche">${icon('rotate-ccw', 18)}</button><button class="resetPose" data-rot="0">Face &amp; dos</button><button class="tool" data-rot="1" aria-label="Pivoter à droite">${icon('rotate-cw', 18)}</button>
 <select aria-label="Ma silhouette" id="bodyBuild">${Object.entries(bodyBuilds)
   .map(([k, v]) => `<option value="${k}" ${bodyBuild === k ? 'selected' : ''}>${v}</option>`)
   .join('')}</select></div>
 </div><div class="bodyLegend"><div class="bodyDate"><span>${muscleSpan > 1 ? 'Période jusqu’au' : 'Journée du'}</span><input id="muscleDate" type="date" aria-label="Fin de période" value="${end}" max="${gymDate()}"></div>
 <div class="targets">${choices}</div>
 <p class="sub" aria-live="polite">${rows.length ? (isolated ? 'Zones affichées · ' + description + '. Touche encore la séance pour tout afficher.' : 'La dernière séance colore chaque zone. Touche une ligne pour isoler ses muscles.') : 'Aucune séance reconnue sur cette période. Ajoute une séance ou importe tes entraînements Santé.'}</p>
 <small class="muscleNote">Les compteurs indiquent les jours d’activité. Les zones sont indicatives.</small></div></div>`;
}
function refreshBody() {
  const panel = $('bodyPanel');
  if (!panel) return;
  panel.innerHTML = muscleContent();
  mountBody();
}
function editSessions(day = muscleDate || gymDate()) {
  modal(
    'Séances effectuées',
    `<label class="stack">Date<input type="date" id="sessionDay" required value="${esc(day)}" max="${gymDate()}"></label>
 <div id="routineList"></div>
 <p class="sub">Coche les séances terminées. Décoche une séance pour la retirer. Jarvis inclut déjà les exercices du journal, les courses et les sorties à vélo importées de Santé.</p>
 <div class="row"><button id="saveRoutines" class="btn primary">Enregistrer</button><button class="btn" data-action="close">Annuler</button></div>`,
  );
  function fill() {
    const date = $('sessionDay').value;
    $('routineList').innerHTML = Object.entries(routines)
      .map(
        ([id, r]) =>
          `<label class="routine" style="--zone:${r.color}"><input type="checkbox" value="${id}" ${completed.some((x) => x.date === date && x.type === id) ? 'checked' : ''}><i></i>${r.title}</label>`,
      )
      .join('');
  }
  fill();
  $('sessionDay').onchange = fill;
  $('routineList').onchange = (e) => {
    if (e.target.checked) e.target.dataset.order = String(Date.now());
  };
  $('saveRoutines').onclick = () => {
    const date = $('sessionDay').value;
    if (!$('sessionDay').reportValidity() || !gymValidDate(date)) return;
    const rows = completed.filter((x) => x.date !== date);
    const position = (box) =>
      Number(box.dataset.order) || completed.findIndex((x) => x.type === box.value && x.date === date);
    const checked = [...$('routineList').querySelectorAll('input:checked')].sort(
      (a, b) => position(a) - position(b),
    );
    for (const box of checked) rows.push({ date, type: box.value });
    if (!validRoutines(rows) || !persist(routineKey, rows)) return;
    completed = rows;
    isolated = '';
    muscleDate = date === gymDate() ? '' : date;
    closeModal();
    refreshBody();
    $('sessions').innerHTML = healthSessions(gymSorted());
  };
}
document.addEventListener('change', (e) => {
  if (e.target.id === 'muscleDate' && e.target.validity.valid && gymValidDate(e.target.value)) {
    muscleDate = e.target.value === gymDate() ? '' : e.target.value;
    isolated = '';
    refreshBody();
  }
  if (e.target.id === 'bodyBuild') {
    bodyBuild = e.target.value;
    writeValue('jarvisBodyBuild', bodyBuild);
    mountBody();
  }
});
document.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  const { period, isolate, action, session } = button.dataset;
  if (period) {
    muscleSpan = Number(period);
    isolated = '';
    refreshBody();
  }
  if (isolate) {
    isolated = isolated === isolate ? '' : isolate;
    refreshBody();
  }
  if (action === 'log-session') editSessions();
  if (session) editSessions(session);
});
