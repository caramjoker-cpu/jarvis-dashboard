'use strict';
const routineKey = 'jarvisWorkoutsV13';
const routines = {
  push: { title: 'Pectoraux · Triceps', color: '#ff718b', areas: ['pec', 'tri'] },
  pull: { title: 'Dos · Biceps', color: '#49ccff', areas: ['back', 'bi', 'trap', 'forearm'] },
  full: {
    title: 'Épaules · Jambes · Abdos',
    color: '#b895ff',
    areas: ['delt', 'core', 'quad', 'ham', 'calf', 'glute'],
  },
  run: { title: 'Course à pied', color: '#56e5b6', areas: ['calf', 'ham', 'quad', 'glute'] },
  bike: { title: 'Vélo', color: '#ffbd65', areas: ['quad', 'ham', 'calf', 'glute'] },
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
  glute: 'Fessiers',
  trap: 'Trapèzes',
  forearm: 'Avant-bras',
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
  ['glute', /fessier|glute|hip thrust|squat|fentes?|souleve de terre|deadlift|\bjambes\b/],
  ['trap', /trapeze|shrug/],
  ['forearm', /avant[ -]?bras|forearm|wrist curl/],
  ['calf', /mollet|calf|calves|\bjambes\b/],
];
function gymAreas(entry) {
  if (Object.hasOwn(routines, entry.target)) return [[entry.target, routines[entry.target].areas]];
  if (entry.target === 'none') return [];
  const text = entry.exercise
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!Object.hasOwn(areaNames, entry.target) && /\bvelo\b|cyclisme|cycling|bicyc|\bvtt\b/.test(text))
    return [['bike', routines.bike.areas]];
  if (!Object.hasOwn(areaNames, entry.target) && /course|running|jogging|footing/.test(text))
    return [['run', routines.run.areas]];
  const muscleText = text
    .replace(/releves? de jambes/g, 'abdos')
    .replace(/presse (?:a |aux )?jambes/g, 'leg press');
  const groups = Object.hasOwn(areaNames, entry.target)
    ? [entry.target]
    : muscleRules
        .filter(([key, test]) =>
          test.test(key === 'bi' ? muscleText.replace(/(?:leg|wrist) curl/g, '') : muscleText),
        )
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
let goldMode = readValue('jarvisMuscleMode') !== 'colour',
  selectedArea = '',
  showExample = false;
function rowsForRange(from, end) {
  const records = [],
    today = gymDate();
  const append = (date, id, areas = routines[id].areas, sets = 0, exercise = '') => {
    if (date >= from && date <= end && date <= today) records.push({ date, id, areas, sets, exercise });
  };
  for (const e of gymEntries) {
    if (e.date < from || e.date > end) continue;
    for (const [id, areas] of gymAreas(e))
      append(e.date, id, areas, ['bike', 'run'].includes(id) ? 0 : e.sets, e.exercise);
  }
  for (const w of [...(health?.workouts || [])].reverse()) {
    if (w.kind === 'Running' || w.kind === 'Cycling') append(w.date, w.kind === 'Running' ? 'run' : 'bike');
  }
  for (const r of completed) append(r.date, r.type);
  return records.sort((a, b) => a.date.localeCompare(b.date));
}
function activations() {
  const end = muscleDate || gymDate();
  const rows = rowsForRange(localDayKey(addDays(dayFromKey(end), 1 - muscleSpan)), end);
  if (rows.length) showExample = false;
  if (showExample)
    return [
      ['push', 'pec', 8],
      ['push', 'tri', 4],
      ['pull', 'back', 6],
      ['pull', 'bi', 3],
      ['full', 'quad', 5],
      ['full', 'ham', 4],
      ['full', 'glute', 5],
      ['full', 'delt', 3],
      ['full', 'calf', 2],
    ].map(([id, area, sets]) => ({ id, date: end, areas: [area], sets, exercise: 'Exemple' }));
  return rows;
}
function muscleVolume(rows) {
  const volume = Object.fromEntries(Object.keys(areaNames).map((key) => [key, { sets: 0, days: new Set() }]));
  for (const r of rows)
    for (const area of r.areas) {
      volume[area].days.add(r.date);
      volume[area].sets += r.sets;
    }
  return volume;
}
function muscleColors(rows) {
  const colors = {},
    volume = muscleVolume(rows);
  for (const row of rows)
    if (!isolated || row.id === isolated)
      for (const area of row.areas) {
        if (selectedArea && area !== selectedArea) continue;
        const n = volume[area].sets;
        colors[area] =
          goldMode && !isolated
            ? n >= 6
              ? '#ffe098'
              : n >= 3
                ? '#ffc766'
                : n
                  ? '#ffaf50'
                  : '#ed9551'
            : routines[row.id].color;
      }
  return colors;
}
function muscleSummary() {
  const today = gymDate(),
    start = sportMonday(today);
  const days = new Set(
    [...gymEntries, ...completed, ...(health?.workouts || [])]
      .filter((x) => x.date <= today)
      .map((x) => x.date),
  );
  const weeks = new Set([...days].map(sportMonday));
  let key = weeks.has(start) ? start : sportShift(start, -7),
    streak = 0;
  while (weeks.has(key)) {
    streak++;
    key = sportShift(key, -7);
  }
  const total = [...days].filter((d) => d >= start).length;
  return `<span>${total} jour${total > 1 ? 's' : ''} actif${total > 1 ? 's' : ''} cette semaine</span><i></i><span>${streak} semaine${streak > 1 ? 's' : ''} d’affilée</span>`;
}
function muscleContent() {
  const rows = activations(),
    end = muscleDate || gymDate(),
    volume = muscleVolume(rows);
  if (!rows.some((row) => row.id === isolated)) isolated = '';
  if (!volume[selectedArea]?.days.size) selectedArea = '';
  const colors = muscleColors(rows),
    active = Object.values(volume).filter((v) => v.days.size).length;
  const choices = Object.entries(routines)
    .map(([id, r]) => {
      const days = new Set(rows.filter((row) => row.id === id).map((row) => row.date));
      return `<button data-isolate="${id}" style="--zone:${r.color}" aria-pressed="${isolated === id}" ${!days.size ? 'disabled' : ''}><i></i><span>${r.title}</span></button>`;
    })
    .join('');
  const description =
    Object.keys(colors)
      .map((k) => areaNames[k])
      .join(', ') || 'Aucune zone activée';
  const daysOnly = rows.length > 0 && rows.every((r) => !r.sets);
  const count = (v) => (daysOnly ? v.days.size : v.sets);
  const max = Math.max(1, ...Object.values(volume).map(count));
  const bars = Object.entries(volume)
    .sort(([, a], [, b]) => b.sets - a.sets || b.days.size - a.days.size)
    .map(([k, v]) => {
      const value = count(v) || (v.days.size ? '•' : '–');
      return `<button data-area="${k}" aria-pressed="${selectedArea === k}" ${v.days.size ? '' : 'disabled'} aria-label="${areaNames[k]}, ${daysOnly ? count(v) + ' jours' : v.sets ? v.sets + ' séries' : v.days.size ? 'activité sans séries' : 'aucune activité'}"><span>${areaNames[k]}</span><i><b style="width:${(100 * count(v)) / max}%;--tone:${colors[k] || '#b59f90'}"></b></i><strong>${value}</strong></button>`;
    })
    .join('');
  const note = selectedArea
    ? areaNames[selectedArea] +
      ' · ' +
      volume[selectedArea].days.size +
      ' j · ' +
      [
        ...new Set(
          rows.filter((r) => r.areas.includes(selectedArea)).map((r) => r.exercise || routines[r.id].title),
        ),
      ]
        .slice(0, 4)
        .join(', ')
    : isolated
      ? description
      : daysOnly
        ? 'Ajoute tes exercices dans Séance pour suivre les séries par muscle.'
        : 'Une série compte pour chaque muscle ciblé. • Activité sans séries renseignées.';
  return `<canvas id="cityLights" width="1600" height="670" aria-hidden="true"></canvas>
 <div class="muscleHeader"><div><h2>Entraînement</h2><div class="sportStreak">${muscleSummary()}</div></div>
 <div class="sportLinks"><button data-jump=".gymPanel">Séance</button><button data-jump="#bodyPanel">Muscles</button><button data-jump=".gymPanel + .gymPanel">Progrès</button><button data-jump="#trainingPlan">Programme</button><button data-jump="#suppPanel">Compléments</button><button data-jump=".healthPanel">Santé</button></div>
 <button class="btn primary" data-action="log-session">${icon('plus', 17)} Séance effectuée</button></div>
 <div class="bodyLayout"><div class="anatomy">
 <div class="bodyDate"><div class="period" role="group" aria-label="Période affichée">${[1, 7, 30].map((n) => `<button aria-pressed="${muscleSpan === n}" data-period="${n}">${n === 1 ? 'Jour' : n + ' jours'}</button>`).join('')}</div>
 <input id="muscleDate" type="date" aria-label="Fin de période" value="${end}" max="${gymDate()}"></div>
 <div class="bodyStage">${!rows.length || showExample ? '<button class="demoToggle" data-example>' + (showExample ? 'Exemple · Fermer' : 'Voir un exemple') + '</button>' : ''}<canvas width="380" height="800" id="bodyFront" role="img" aria-label="Vue antérieure · ${description}"></canvas><canvas width="380" height="800" id="bodyBack" role="img" aria-label="Vue postérieure · ${description}"></canvas></div>
 <div class="bodyTools"><button class="tool" data-rot="-1" aria-label="Pivoter à gauche">${icon('rotate-ccw', 18)}</button><button class="resetPose" data-rot="0">Face &amp; dos</button><button class="tool" data-rot="1" aria-label="Pivoter à droite">${icon('rotate-cw', 18)}</button>
 <select aria-label="Ma silhouette" id="bodyBuild">${Object.entries(bodyBuilds)
   .map(([k, v]) => `<option value="${k}" ${bodyBuild === k ? 'selected' : ''}>${v}</option>`)
   .join('')}</select></div>
 </div><div class="bodyLegend"><div class="volumeTitle"><h3>${daysOnly ? 'Jours actifs' : 'Séries'} par muscle</h3><span>${showExample ? 'Exemple' : active + ' / ' + Object.keys(areaNames).length + ' zones'}</span></div>
 <div class="volumeBars">${bars}</div>
 <div class="volumeNote" aria-live="polite">${showExample ? 'Données fictives · Ton historique reste inchangé.' : !rows.length ? 'Ajoute une séance ou un exercice pour éclairer la carte.' : esc(note)}</div>
 </div></div>
 <div class="targets"><button class="modeChoice" data-gold aria-pressed="${goldMode && !isolated}">${icon('sparkles', 16)} ${goldMode && !isolated ? 'Vue dorée' : 'Vue couleur'}</button>${choices}</div>`;
}
function refreshBody() {
  const panel = $('bodyPanel');
  if (!panel) return;
  panel.innerHTML = muscleContent();
  mountBody();
}
function isStrength(id) {
  return ['push', 'pull', 'full'].includes(id);
}
function editSessions(day = muscleDate || gymDate(), preset, strengthOnly = false) {
  modal(
    strengthOnly ? 'Muscles travaillés' : 'Séances effectuées',
    `<label class="stack">Date<input type="date" id="sessionDay" ${strengthOnly ? 'disabled' : ''} required value="${esc(day)}" max="${gymDate()}"></label>
 <div id="routineList"></div>
 <p class="sub">${strengthOnly ? 'Choisis les groupes travaillés ce jour-là pour colorer ton hologramme.' : 'Coche les séances terminées.'} Décoche une séance pour la retirer. Jarvis inclut déjà les exercices du journal, les courses et les sorties à vélo importées de Santé.</p>
 <div class="row"><button id="saveRoutines" class="btn primary">Enregistrer</button><button class="btn" data-action="close">Annuler</button></div>`,
  );
  function fill() {
    const date = $('sessionDay').value;
    $('routineList').innerHTML = Object.entries(routines)
      .filter(([id]) => !strengthOnly || isStrength(id))
      .map(
        ([id, r]) =>
          `<label class="routine" style="--zone:${r.color}"><input type="checkbox" value="${id}" ${(date === day && preset === id) || completed.some((x) => x.date === date && x.type === id) ? 'checked' : ''}><i></i>${r.title}</label>`,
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
    const rows = completed.filter((x) => x.date !== date || (strengthOnly && !isStrength(x.type)));
    const position = (box) =>
      Number(box.dataset.order) || completed.findIndex((x) => x.type === box.value && x.date === date);
    const checked = [...$('routineList').querySelectorAll('input:checked')].sort(
      (a, b) => position(a) - position(b),
    );
    for (const box of checked) rows.push({ date, type: box.value });
    if (!validRoutines(rows) || !persist(routineKey, rows)) return;
    completed = rows;
    showExample = false;
    selectedArea = '';
    isolated = '';
    muscleDate = date === gymDate() ? '' : date;
    closeModal();
    refreshBody();
    refreshTrainingPlan();
    $('sessions').innerHTML = healthSessions(gymSorted());
  };
}
document.addEventListener('change', (e) => {
  if (e.target.id === 'muscleDate' && e.target.validity.valid && gymValidDate(e.target.value)) {
    selectedArea = '';
    showExample = false;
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
  if (button.hasAttribute('data-example')) {
    showExample = !showExample;
    selectedArea = isolated = '';
    refreshBody();
  }
  if (button.hasAttribute('data-gold')) {
    goldMode = isolated ? true : !goldMode;
    selectedArea = isolated = '';
    writeValue('jarvisMuscleMode', goldMode ? 'gold' : 'colour');
    refreshBody();
  }
  if (button.dataset.area) {
    isolated = '';
    selectedArea = selectedArea === button.dataset.area ? '' : button.dataset.area;
    refreshBody();
  }
  if (button.dataset.jump) {
    const target = document.querySelector(button.dataset.jump);
    if (target)
      target.scrollIntoView({
        block: 'start',
        behavior:
          document.body.classList.contains('static') || matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'instant'
            : 'smooth',
      });
  }
  if (period) {
    selectedArea = '';
    showExample = false;
    muscleSpan = Number(period);
    isolated = '';
    refreshBody();
  }
  if (isolate) {
    selectedArea = '';
    isolated = isolated === isolate ? '' : isolate;
    refreshBody();
  }
  if (action === 'log-session') editSessions();
  if (button.dataset.strengthDay) editSessions(button.dataset.strengthDay, undefined, true);
  if (session) editSessions(session);
});
