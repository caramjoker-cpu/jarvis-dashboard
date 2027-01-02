// Même clé et même format de sauvegarde que dans JARVIS 0.5.
const gymKey = 'jarvisGymV05';
function gymDate() {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

function gymValidDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const d = new Date(date + 'T12:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

function gymValidEntry(x) {
  return (
    typeof x?.id === 'string' &&
    gymValidDate(x.date) &&
    typeof x.exercise === 'string' &&
    x.exercise.trim() &&
    Number.isInteger(x.sets) &&
    x.sets >= 1 &&
    x.sets <= 30 &&
    Number.isInteger(x.reps) &&
    x.reps >= 1 &&
    x.reps <= 100 &&
    Number.isFinite(x.weight) &&
    x.weight >= 0 &&
    x.weight <= 2000
  );
}

const gymSaved = readJSON(gymKey, []);
let gymEntries = Array.isArray(gymSaved) ? gymSaved.filter(gymValidEntry) : [];
// Ne pas perdre des lignes d'une autre version lors du prochain enregistrement.
const gymUnrecognized = Array.isArray(gymSaved) ? gymSaved.filter((x) => !gymValidEntry(x)) : [];
const gymName = (value) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
const gymNumber = (n) => n.toLocaleString('fr-FR');
const gymDateFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const gymDay = (date) => gymDateFormat.format(new Date(date + 'T12:00:00'));
const gymPageSize = 12;
let gymLimit = gymPageSize;
let gymFilter = '';
let gymSelection = '';
// Les brouillons restent en mémoire, séparés pour ne pas écraser un ajout en cours.
let gymDraft = null;
let gymEdit = null;

function gymSummary() {
  const days = new Set(gymEntries.map((x) => x.date)).size;
  const exercises = new Set(gymEntries.map((x) => gymName(x.exercise))).size;
  const sets = gymEntries.reduce((total, x) => total + x.sets, 0);
  return `<div class="gymStats">
    <div><b>${gymNumber(days)}</b><span>${days === 1 ? 'Jour actif' : 'Jours actifs'}</span></div>
    <div><b>${gymNumber(exercises)}</b><span>${exercises === 1 ? 'Exercice' : 'Exercices'}</span></div>
    <div><b>${gymNumber(sets)}</b><span>${sets === 1 ? 'Série' : 'Séries'}</span></div>
  </div>`;
}

function gymCard() {
  return card('Musculation', gymSummary() + '<button class="btn" data-tab="Sport">Ouvrir le suivi</button>');
}

function gymSorted() {
  return [...gymEntries].sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
}

function gymOptions(names, selected) {
  return [...names]
    .map(
      ([key, name]) =>
        `<option value="${esc(key)}"${selected === key ? ' selected' : ''}>${esc(name)}</option>`,
    )
    .join('');
}

// Le sélecteur permet aussi de comparer les records de tous les exercices.
function gymRecords(ordered, choices) {
  const best = new Map();
  for (const x of ordered) {
    const key = gymName(x.exercise);
    const current = best.get(key);
    if (!current || x.weight > current.weight || (x.weight === current.weight && x.reps > current.reps)) {
      best.set(key, x);
    }
  }
  return new Map(
    [...choices].map(([key, name]) => {
      const { weight, reps } = best.get(key);
      return [key, name + ' · ' + (weight ? gymNumber(weight) + ' kg' : reps + ' rép.')];
    }),
  );
}

function gymForm(names) {
  const x = gymEdit || gymDraft || { date: gymDate(), exercise: '', sets: 3, reps: 10, weight: 0 };
  return `<form id="gym-form" class="gymForm">
    <label>Date<input id="gym-date" type="date" value="${esc(x.date)}" required></label>
    <label>Exercice<input id="gym-exercise" list="gym-names" maxlength="80" placeholder="Développé couché" value="${esc(x.exercise)}" autocomplete="off" required></label>
    <datalist id="gym-names">${[...names.values()].map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
    <div class="gymNumbers">
      <label>Séries<input id="gym-sets" type="number" inputmode="numeric" min="1" max="30" value="${esc(x.sets)}" required></label>
      <label>Répétitions<input id="gym-reps" type="number" inputmode="numeric" min="1" max="100" value="${esc(x.reps)}" required></label>
      <label>Charge (kg)<input id="gym-weight" inputmode="decimal" maxlength="10" value="${esc(x.weight)}" required></label>
    </div>
    <label class="gymNote">Zone de l’hologramme<select id="gym-target">${muscleChoices(x.target)}</select></label>
    <label class="gymNote">Note facultative<input id="gym-note" maxlength="180" placeholder="Ressenti, machine, variante…" value="${esc(x.note || '')}"></label>
    <div class="gymActions">
      <button class="btn primary" type="submit" data-action="gym-add">${icon(gymEdit ? 'check' : 'plus', 18)} ${gymEdit ? 'Enregistrer la correction' : 'Ajouter l’exercice'}</button>
      ${gymEdit ? '<button class="btn" type="button" data-action="gym-cancel">Annuler</button>' : ''}
    </div>
  </form>`;
}

// Un point par journée, même si plusieurs charges sont saisies le même jour.
function gymProgress(ordered) {
  const entries = ordered.filter((x) => gymName(x.exercise) === gymSelection);
  const loaded = entries.some((x) => x.weight > 0);
  const metric = loaded ? 'weight' : 'reps';
  const unit = loaded ? 'kg' : 'rép.';
  const byDay = new Map();
  for (const x of entries) {
    const best = byDay.get(x.date);
    if (!best || x[metric] > best[metric] || (x[metric] === best[metric] && x.reps > best.reps))
      byDay.set(x.date, x);
  }
  const record = entries.reduce((a, b) =>
    b[metric] > a[metric] || (b[metric] === a[metric] && b.reps > a.reps) ? b : a,
  );
  const days = [...byDay.values()].slice(0, 12).reverse();
  const values = days.map((x) => x[metric]);
  const min = Math.min(...values),
    max = Math.max(...values);
  const points = values.map((n, i) => ({
    x: days.length === 1 ? 160 : 62 + (i * 248) / (days.length - 1),
    y: max === min ? 48 : 82 - ((n - min) * 68) / (max - min),
  }));
  const description = days.map((x) => `${gymDay(x.date)}, ${gymNumber(x[metric])} ${unit}`).join('. ');
  const path = points.map((p) => `${p.x},${p.y}`).join(' ');
  return `<div class="gymValues">
    <div><span class="sub">Record${loaded ? ' de charge' : ' de répétitions'}</span>
      <strong>${gymNumber(record[metric])} ${unit}${loaded ? ` × ${record.reps}` : ''}</strong></div>
    <div><span class="sub">Dernière séance</span><strong>${gymNumber(values.at(-1))} ${unit}</strong></div>
  </div>
  ${
    days.length > 1
      ? `<svg class="gymChart" viewBox="0 0 320 96" role="img" aria-label="${esc(description)}">
    <path d="M55 14H320 M55 48H320 M55 82H320" stroke="var(--line)" stroke-dasharray="4 4"/>
    <g fill="var(--muted)" text-anchor="end" font-size="12">
      <text x="50" y="${max === min ? 52 : 18}">${gymNumber(max)}</text>
      ${max === min ? '' : `<text x="50" y="86">${gymNumber(min)}</text>`}
    </g>
    <polyline points="${path}" stroke="currentColor" fill="none" stroke-width="2.5" stroke-linejoin="round"/>
    ${points.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="4" fill="var(--panel)" stroke="currentColor" stroke-width="2"/>`).join('')}
  </svg>
  <div class="gymDates sub"><span>${gymDay(days[0].date)}</span><span>${gymDay(days.at(-1).date)}</span></div>
  <div class="sub">${loaded ? 'Charge maximale' : 'Répétitions maximales par série'} par jour · ${days.length} derniers jours actifs</div>`
      : `<p class="soft">Première séance le ${gymDay(record.date)}. La courbe apparaîtra dès le deuxième jour.</p>`
  }`;
}

function gymHistory(ordered, offset = 0) {
  const filtered = gymFilter ? ordered.filter((x) => gymName(x.exercise) === gymFilter) : ordered;
  const rows = filtered
    .slice(offset, gymLimit)
    .map((x) => {
      const button = (
        action,
        symbol,
        label,
      ) => `<button class="btn" data-action="gym-${action}" data-id="${esc(x.id)}"
      aria-label="${label} · ${esc(x.exercise)} du ${gymDay(x.date)}" title="${label}">${icon(symbol, 18)}</button>`;
      return `<div class="gymItem">
      <div><strong>${esc(x.exercise)}</strong><div class="sub">${gymDay(x.date)}</div></div>
      <div><b>${x.sets} × ${x.reps} rép. · ${gymNumber(x.weight)} kg</b>
      ${x.note ? `<div class="sub">${esc(x.note)}</div>` : ''}</div>
      <div class="gymTools">
        ${button('copy', 'copy', 'Reprendre aujourd’hui')}
        ${button('edit', 'pencil', 'Modifier')}
        ${button('delete', 'trash-2', 'Supprimer')}
      </div>
    </div>`;
    })
    .join('');
  return (
    rows +
    (filtered.length > gymLimit
      ? `<button class="btn" data-action="gym-more">Voir la suite · ${gymLimit} sur ${filtered.length}</button>`
      : '')
  );
}

function gymPage() {
  const ordered = gymSorted();
  const names = new Map();
  for (const x of ordered) if (!names.has(gymName(x.exercise))) names.set(gymName(x.exercise), x.exercise);
  if (!names.has(gymSelection)) gymSelection = names.keys().next().value || '';
  if (!names.has(gymFilter)) gymFilter = '';
  const choices = new Map([...names].sort((a, b) => a[0].localeCompare(b[0], 'fr')));
  return (
    `<section class="card" id="bodyPanel">${muscleContent()}</section>` +
    trainingCards() +
    supplements.panel() +
    healthPage(ordered) +
    card(gymEdit ? 'Modifier l’exercice' : 'Journal de musculation', gymForm(names), true, 'gymPanel') +
    card(
      'Progression',
      gymSummary() +
        (ordered.length
          ? `
      <select id="gym-progress" aria-label="Progression et records par exercice">${gymOptions(gymRecords(ordered, choices), gymSelection)}</select>
      <div id="gym-chart" aria-live="polite">${gymProgress(ordered)}</div>`
          : `<div class="gymEmpty soft">${icon('dumbbell', 32)}<p>Ajoute ton premier exercice pour suivre tes records et ta progression par séance.</p></div>`),
      true,
      'gymPanel',
    ) +
    card(
      'Historique',
      ordered.length
        ? `
      <div class="gymFilters">
        <select id="gym-filter" aria-label="Filtrer l’historique par exercice"><option value="">Tous les exercices</option>${gymOptions(choices, gymFilter)}</select>
        <button class="btn" data-action="gym-export">${icon('download', 18)} Exporter le journal</button>
      </div>
      <div id="gym-history">${gymHistory(ordered)}</div>
      <p class="sub">Le bouton ${icon('copy', 15)} reprend un exercice à la date du jour. Vérifie les valeurs avant de l’ajouter.</p>`
        : '<div class="soft">Aucun exercice enregistré. Le journal reste sur cet appareil.</div>',
      true,
      'gymLog',
    )
  );
}

function gymRead() {
  const value = (key) => $('gym-' + key).value;
  return {
    date: value('date'),
    exercise: value('exercise'),
    sets: value('sets'),
    reps: value('reps'),
    weight: value('weight'),
    note: value('note'),
    target: value('target'),
  };
}

function gymStore(entries) {
  if (!persist(gymKey, [...entries, ...gymUnrecognized])) return false;
  gymEntries = entries;
  return true;
}

function gymAdd() {
  const fields = gymRead();
  const weight = fields.weight.trim().replace(',', '.');
  const entry = {
    id: String(Date.now()) + '-' + Math.random().toString(36).slice(2),
    created: Date.now(),
    ...gymEdit,
    date: fields.date,
    exercise: fields.exercise.trim(),
    sets: Number(fields.sets),
    reps: Number(fields.reps),
    weight: Number(weight),
    note: fields.note.trim(),
    target: fields.target,
  };
  if (!entry.exercise) {
    $('gym-exercise').focus();
    return toast('Indique le nom de l’exercice.');
  }
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(weight) || entry.weight > 2000) {
    $('gym-weight').focus();
    return toast('Saisis une charge entre 0 et 2 000 kg, par exemple 12,5.');
  }
  if (!gymValidEntry(entry)) return toast('Vérifie la date, les séries et les répétitions.');
  if (!gymEdit && gymEntries.length >= 1500)
    return toast('Journal plein. Exporte tes exercices avant de libérer de la place.');
  const updated = gymEdit ? gymEntries.map((x) => (x.id === entry.id ? entry : x)) : [...gymEntries, entry];
  if (!gymStore(updated)) return;
  const edited = !!gymEdit;
  if (!edited)
    gymDraft =
      fields.date === gymDate() ? null : { date: fields.date, exercise: '', sets: 3, reps: 10, weight: 0 };
  gymEdit = null;
  gymSelection = gymName(entry.exercise);
  if (gymFilter) gymFilter = gymSelection;
  if (!edited) gymLimit = gymPageSize;
  if (entry.date <= gymDate()) {
    muscleDate = entry.date === gymDate() ? '' : entry.date;
    isolated = selectedArea = '';
    showExample = false;
  }
  render();
  toast(edited ? 'Exercice modifié.' : 'Exercice ajouté.');
}

function gymExport() {
  const blob = new Blob(
    [
      JSON.stringify(
        { version: 1, exportedAt: new Date().toISOString(), entries: [...gymEntries, ...gymUnrecognized] },
        null,
        2,
      ),
    ],
    { type: 'application/json' },
  );
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'jarvis-musculation-' + gymDate() + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

document.addEventListener('submit', (event) => {
  if (event.target.id !== 'gym-form') return;
  event.preventDefault();
  gymAdd();
});

document.addEventListener('input', (event) => {
  if (event.target.form?.id !== 'gym-form') return;
  if (gymEdit) Object.assign(gymEdit, gymRead());
  else gymDraft = gymRead();
});

document.addEventListener('change', (event) => {
  if (event.target.id === 'gym-progress') {
    gymSelection = event.target.value;
    $('gym-chart').innerHTML = gymProgress(gymSorted());
  }
  if (event.target.id === 'gym-filter') {
    gymFilter = event.target.value;
    gymLimit = gymPageSize;
    $('gym-history').innerHTML = gymHistory(gymSorted());
  }
});

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action^="gym-"]');
  if (!button) return;
  const action = button.dataset.action;
  if (action === 'gym-export') return gymExport();
  if (action === 'gym-more') {
    const offset = gymLimit;
    gymLimit += gymPageSize;
    button.outerHTML = gymHistory(gymSorted(), offset);
    return;
  }
  if (action === 'gym-cancel') {
    gymEdit = null;
    render();
    return;
  }
  const x = gymEntries.find((entry) => entry.id === button.dataset.id);
  if (!x) return;
  if (action === 'gym-delete') {
    if (!confirm(`Supprimer « ${x.exercise} » du ${gymDay(x.date)} ?`)) return;
    if (!gymStore(gymEntries.filter((item) => item.id !== x.id))) return;
    if (gymEdit?.id === x.id) gymEdit = null;
    render();
    toast('Exercice supprimé.');
  } else if (action === 'gym-edit' || action === 'gym-copy') {
    if (gymEdit && !confirm('Quitter la correction en cours sans l’enregistrer ?')) return;
    if (action === 'gym-copy') {
      if (
        (gymDraft?.exercise || gymDraft?.note) &&
        !confirm('Remplacer la saisie en cours par cet exercice ?')
      )
        return;
      gymDraft = { ...x, date: gymDate(), note: '' };
      gymEdit = null;
    } else gymEdit = { ...x };
    render();
    $('gym-form').closest('.card').scrollIntoView({ block: 'center' });
  }
});
