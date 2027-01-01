'use strict';
// Données de santé séparées des sauvegardes courantes et des flux réseau.
const healthKey = 'jarvisHealthV1';
let health = readJSON(healthKey, null);
if (!Array.isArray(health?.days) || !Array.isArray(health?.workouts)) health = null;
let healthDay = health?.latest,
  healthMetric = 'steps',
  sessionLimit = 5;
const metrics = {
  steps: ['Pas', 'pas', 'activity', '#93f0cf'],
  active: ['Énergie active', 'kcal', 'bolt', '#ff9eae'],
  exercise: ['Exercice', 'min', 'timer', '#bba6ff'],
  distance: ['Marche et course', 'km', 'arrow-up-right', '#9bd4ff'],
  sleep: ['Sommeil', 'min', 'moon', '#a6afff'],
  rest: ['Cœur au repos', 'bpm', 'heart', '#ffafc4'],
  weight: ['Poids', 'kg', 'chart-no-axes-column-increasing', '#ffcf98'],
  walkHR: ['Cœur à la marche', 'bpm', 'activity', '#9ee4f1'],
};
const activityNames = {
  Running: 'Course à pied',
  Walking: 'Marche',
  Cycling: 'Vélo',
  Swimming: 'Natation',
  Hiking: 'Randonnée',
  TraditionalStrengthTraining: 'Musculation',
  FunctionalStrengthTraining: 'Renforcement',
  HighIntensityIntervalTraining: 'Fractionné',
  Soccer: 'Football',
  Yoga: 'Yoga',
  Pilates: 'Pilates',
  Elliptical: 'Elliptique',
  Rowing: 'Rameur',
  CoreTraining: 'Gainage',
  MixedCardio: 'Cardio',
  Other: 'Entraînement',
  Dance: 'Danse',
  Tennis: 'Tennis',
  Basketball: 'Basket',
  Badminton: 'Badminton',
  CrossTraining: 'Entraînement croisé',
  MindAndBody: 'Corps et esprit',
  StairClimbing: 'Escaliers',
};
const healthDate = (d) =>
  cap(
    dayFromKey(d).toLocaleDateString('fr-FR', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
  );
const healthNumber = (n) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
// Raccourcis peut envoyer zéro quand la montre n’a fourni aucun relevé.
function dailyMeasure(row, key) {
  const value = row?.[key];
  if ((key === 'rest' || key === 'walkHR') && !(Math.round(value) > 0)) return undefined;
  return value;
}
function healthValue(key, n) {
  if (!Number.isFinite(n)) return '—';
  if (key === 'sleep' || (key === 'exercise' && n >= 60)) {
    const minutes = Math.round(n);
    return Math.floor(minutes / 60) + ' h ' + String(minutes % 60).padStart(2, '0');
  }
  return healthNumber(['steps', 'active', 'rest', 'walkHR'].includes(key) ? Math.round(n) : n);
}
function healthChart() {
  const end = dayFromKey(healthDay);
  const points = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(end, i - 6),
      key = localDayKey(d);
    const value = dailyMeasure(health.days.find((row) => row.date === key), healthMetric);
    return { date: key, label: d.toLocaleDateString('fr', { weekday: 'short' }), value };
  });
  const max = Math.max(1, ...points.map((d) => d.value || 0));
  const [label, unit, , color] = metrics[healthMetric];
  return `<div class="healthChart" style="--ink:${color}"><div class="chartHead"><strong>${label}${['steps', 'exercise', 'sleep'].includes(healthMetric) ? '' : ' · ' + unit}</strong><small>7 jours</small></div>
 <div class="weekBars">${points.map((p) => `<button data-health-day="${p.date}" ${p.date < health.days.at(-1).date ? 'disabled' : ''} aria-label="${healthDate(p.date)} · ${healthValue(healthMetric, p.value)} ${unit}" ${p.date === healthDay ? 'aria-current="date"' : ''}><small>${healthValue(healthMetric, p.value)}</small><span><i style="height:${p.value != null ? Math.max(3, (100 * p.value) / max) : 0}%"></i></span><small>${p.label}</small></button>`).join('')}</div></div>`;
}
function restHistory(today) {
  if (dailyMeasure(today, 'rest') != null) return '';
  const previous = health.days.find((row) => row.date < healthDay && dailyMeasure(row, 'rest') != null);
  if (!previous && today.rest == null) return '';
  const last = previous
    ? ` Dernière mesure reçue le ${healthDate(previous.date)} · <strong>${healthValue('rest', previous.rest)} bpm</strong>`
    : '';
  return `<p class="sub">Fréquence au repos indisponible pour cette journée.${last}</p>`;
}
function healthDetails() {
  const today = health.days.find((row) => row.date === healthDay) || {};
  const keys = Object.keys(metrics).filter((k) => health.days.some((d) => d[k] != null));
  if (!keys.includes(healthMetric)) healthMetric = keys[0];
  return `<div class="healthDate"><label>Journée<input type="date" id="health-day" value="${esc(healthDay)}" min="${esc(health.days.at(-1).date)}" max="${esc(health.latest)}"></label><button class="btn" data-health-day="${esc(health.latest)}">Dernier relevé</button></div>
 ${
   keys.length
     ? `<div class="indicators">${keys
         .map((k) => {
           const [title, unit, sym, color] = metrics[k];
           return `<button data-metric="${k}" style="--ink:${color}" aria-pressed="${healthMetric === k}"><span>${icon(sym, 17)}${title}</span><strong>${healthValue(k, dailyMeasure(today, k))}</strong> <small>${k === 'steps' || k === 'sleep' || (k === 'exercise' && today[k] >= 60) ? '' : unit}</small></button>`;
         })
         .join('')}</div>${restHistory(today)}${healthChart()}`
     : '<p class="soft">Cet export contient uniquement des entraînements.</p>'
 }
 <p class="sub">Les tirets indiquent les mesures absentes. Le sommeil est regroupé par date de fin.</p>`;
}
function healthSessions(ordered) {
  const linked = new Set();
  const sessions = (health?.workouts || []).map((w) => {
    if (w.marker && w.kind === 'TraditionalStrengthTraining') {
      const groups = completed.filter((r) => r.date === w.date && isStrength(r.type));
      linked.add(w.date);
      return {
        date: w.date,
        source: 'Apple Watch · Raccourcis',
        name: groups.map((r) => routines[r.type].title).join(' / ') || 'Musculation',
        info: groups.length ? 'Groupes renseignés' : 'Muscles à préciser',
        symbol: 'activity',
        strength: true,
      };
    }
    const info = [
      w.marker
        ? 'Activité du jour · Raccourcis'
        : healthValue('exercise', w.minutes) + (w.minutes < 60 ? ' min' : ''),
      w.distance > 0 ? healthNumber(w.distance) + ' km' : '',
      w.active > 0 ? Math.round(w.active) + ' kcal' : '',
      w.hr ? Math.round(w.hr) + ' bpm' : '',
    ].filter(Boolean);
    const name = Object.hasOwn(activityNames, w.kind)
      ? activityNames[w.kind]
      : w.kind.replace(/([a-z])([A-Z])/g, '$1 $2');
    return { date: w.date, source: 'Santé', name, info: info.join(' · '), symbol: 'activity' };
  });
  for (const r of completed) {
    if (linked.has(r.date) && isStrength(r.type)) continue;
    sessions.push({
      date: r.date,
      name: routines[r.type].title,
      source: 'Jarvis',
      symbol: 'circle-check',
      info: 'Séance effectuée',
      manual: true,
    });
  }
  const gymDays = new Map();
  for (const x of ordered) {
    if (!gymDays.has(x.date)) gymDays.set(x.date, []);
    gymDays.get(x.date).push(x);
  }
  for (const [date, entries] of gymDays) {
    sessions.push({
      date,
      source: 'Jarvis',
      symbol: 'dumbbell',
      name: entries.length === 1 ? entries[0].exercise : 'Musculation · ' + entries.length + ' exercices',
      info:
        entries
          .slice(0, 3)
          .map((x) =>
            [
              entries.length > 1 ? x.exercise : '',
              x.sets + ' × ' + x.reps,
              x.weight ? gymNumber(x.weight) + ' kg' : '',
            ]
              .filter(Boolean)
              .join(' '),
          )
          .join(' · ') + (entries.length > 3 ? '…' : ''),
    });
  }
  sessions.sort((a, b) => b.date.localeCompare(a.date));
  if (!sessions.length)
    return `<div class="healthEmpty">${icon('dumbbell', 30)}<strong>Aucune séance enregistrée</strong><span>Importe tes entraînements ou ajoute un exercice au journal.</span></div>`;
  return (
    sessions
      .slice(0, sessionLimit)
      .map(
        (s) =>
          `<div class="workout"><i>${icon(s.symbol, 20)}</i><div><small>${healthDate(s.date)} · ${s.source}</small><strong>${esc(s.name)}</strong><span class="soft">${esc(s.info)}</span></div>${s.strength ? `<button class="btn" data-strength-day="${s.date}">Muscles</button>` : s.manual ? `<button data-session="${s.date}" class="tool" aria-label="Modifier les séances du ${healthDate(s.date)}">${icon('pencil', 17)}</button>` : ''}</div>`,
      )
      .join('') +
    (sessions.length > sessionLimit
      ? '<button class="btn" data-action="health-more">Voir la suite</button>'
      : '')
  );
}
function healthPage(ordered) {
  const intro = `<div class="healthTitle"><div class="healthMark">${icon('heart', 24)}</div><div><h2>Ma santé</h2><span class="soft">${health ? 'Dernier relevé · ' + healthDate(health.latest) : 'Données de l’iPhone et de l’Apple Watch'}</span></div></div>`;
  const empty = `<div class="healthIntro"><p>Retrouve tes pas, ton sommeil, ta fréquence cardiaque au repos et tes entraînements dans Jarvis.</p><ol><li>Sur l’iPhone, ouvre <b>Santé → Profil → Exporter toutes les données Santé</b>.</li><li>Transfère le ZIP sur ton iPad avec AirDrop ou Fichiers.</li><li>Choisis ce fichier ici pour vérifier les données avant l’import.</li></ol></div>`;
  return `<section class="card wide healthPanel">${intro}${syncPanel()}${health ? `<div id="health-details">${healthDetails()}</div>` : connection ? '' : empty}
 ${
   connection
     ? ''
     : `<div class="row"><button class="btn primary" data-action="health-import">${icon('upload', 17)} ${health ? 'Actualiser l’import' : 'Importer depuis Santé'}</button>
 <input hidden id="healthFile" type="file" accept=".zip,.xml,application/zip,application/xml,text/xml">
 ${health ? `<button class="btn" data-action="health-clear">${icon('trash-2', 17)} Effacer l’import</button>` : ''}</div>
 <details><summary>Confidentialité et calculs</summary><p class="sub">Import manuel. Les données sont lues sur cet appareil et exclues de la sauvegarde Jarvis. Le fichier d’origine n’est pas enregistré dans Jarvis. Pour actualiser les valeurs, importe un nouvel export Santé.</p><p class="sub">Les totaux Activité d’Apple sont prioritaires. À défaut, Jarvis utilise le total le plus élevé d’une seule source par mesure et par jour pour limiter les doublons. Les valeurs peuvent donc différer de Santé. Le poids et les fréquences indiquent le dernier relevé du jour.</p></details>`
 }</section>
 <section class="card wide sessionPanel"><div class="chartHead"><h2>Dernières séances</h2><button class="btn" data-action="health-log">${icon('plus', 17)} Exercice</button></div><div id="sessions">${healthSessions(ordered)}</div>
 <p class="sub">Les exercices Jarvis sont regroupés par jour. Les séances Santé sont affichées séparément.</p></section>`;
}
function pickHealthFile(file) {
  if (!file) return;
  if (!window.Worker || location.protocol === 'file:')
    return toast('Ouvre Jarvis depuis son adresse HTTPS pour importer Santé.');
  const worker = new Worker('health-worker.js');
  modal(
    'Import depuis Santé',
    '<p>Lecture sur cet appareil…</p><progress id="healthProgress" max="100" value="0"></progress><button class="btn" data-action="close">Annuler</button>',
  );
  const dialog = $('modal');
  const cancel = () => worker.terminate();
  dialog.addEventListener('close', cancel, { once: true });
  function fail(text) {
    cancel();
    closeModal();
    toast(text);
  }
  worker.onerror = () => fail('Import indisponible. Vérifie le fichier et recharge Jarvis.');
  worker.onmessage = ({ data }) => {
    if (!$('healthProgress') || !dialog.open) return cancel();
    if (data.error) return fail(data.error);
    if (data.progress != null) {
      $('healthProgress').value = data.progress;
      return;
    }
    const result = data.result;
    cancel();
    modal(
      'Vérifier l’import',
      `<p><b>${result.days.length} jours · ${result.workouts.length} entraînements</b></p><p>Du ${healthDate(result.days.at(-1).date)} au ${healthDate(result.latest)}. Jarvis retient au maximum les 365 derniers jours de l’export.</p>
 <p class="soft">L’import remplace les relevés Santé précédents. Ton journal de musculation est conservé.</p>
 <label class="motion"><input type="checkbox" id="rememberHealth"> Conserver le résumé sur cet appareil</label>
 <p class="sub">Sans cette option, les données disparaissent au rechargement. Si tu coches la case, elles restent en clair dans le stockage du site, accessible aux autres pages de ce domaine.</p>
 <div class="row"><button class="btn primary" id="acceptHealth">Importer</button><button class="btn" data-action="close">Annuler</button></div>`,
    );
    $('acceptHealth').onclick = () => {
      if ($('rememberHealth').checked) {
        if (!persist(healthKey, result)) {
          fail('Espace insuffisant. Réessaie sans conserver les données.');
          return;
        }
      } else {
        try {
          localStorage.removeItem(healthKey);
        } catch {
          fail('Impossible de retirer l’ancien import.');
          return;
        }
      }
      health = result;
      healthDay = health.latest;
      muscleDate = health.latest === gymDate() || health.latest > gymDate() ? '' : health.latest;
      isolated = selectedArea = '';
      showExample = false;
      sessionLimit = 5;
      closeModal();
      render();
      toast('Import Santé terminé.');
    };
    dialog.addEventListener(
      'close',
      () => {
        dialog.querySelector('#acceptHealth')?.remove();
      },
      { once: true },
    );
  };
  worker.postMessage(file);
}
document.addEventListener('change', (e) => {
  if (e.target.id === 'healthFile') {
    const f = e.target.files[0];
    e.target.value = '';
    pickHealthFile(f);
  }
  if (e.target.id === 'health-day' && e.target.value && e.target.validity.valid) {
    healthDay = e.target.value;
    $('health-details').innerHTML = healthDetails();
  }
});
document.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  const { metric, healthDay: day, action } = button.dataset;
  if (metric || day) {
    if (metric) healthMetric = metric;
    if (day) healthDay = day;
    $('health-details').innerHTML = healthDetails();
    if (metric) document.querySelector('[data-metric="' + metric + '"]').focus({ preventScroll: true });
  }
  if (action === 'health-import') $('healthFile').click();
  if (
    action === 'health-clear' &&
    confirm(
      'Effacer les relevés et entraînements importés de Santé sur cet appareil ? Le journal Jarvis est conservé.',
    )
  ) {
    try {
      localStorage.removeItem(healthKey);
    } catch {
      return toast('Effacement impossible.');
    }
    health = null;
    muscleDate = '';
    isolated = selectedArea = '';
    showExample = false;
    render();
  }
  if (action === 'health-log') $('gym-exercise').focus();
  if (action === 'health-more') {
    sessionLimit += 10;
    $('sessions').innerHTML = healthSessions(gymSorted());
  }
});
