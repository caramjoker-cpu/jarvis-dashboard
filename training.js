'use strict';
// Les semaines civiles commencent le lundi. Les jours sont locaux, y compris au changement d'heure.
const sportShift = (key, days) => localDayKey(addDays(dayFromKey(key), days));
const sportMonday = (key) => sportShift(key, -((dayFromKey(key).getDay() + 6) % 7));
const sportLabel = (key) => dayFromKey(key).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const waterKey = 'jarvisWaterV14';
function validWater(data) {
  return (
    data &&
    Number.isInteger(data.goal) &&
    data.goal >= 1 &&
    data.goal <= 20 &&
    data.days &&
    typeof data.days === 'object' &&
    !Array.isArray(data.days) &&
    Object.entries(data.days).every(
      ([day, n]) => gymValidDate(day) && Number.isInteger(n) && n >= 0 && n <= 99,
    )
  );
}
let water = readJSON(waterKey, null);
if (!validWater(water)) water = { goal: 8, days: {} };
let trainingOffset = 0,
  planText = '';
function refreshSportDay() {
  if ($('drinkTotal') && $('drinkTotal').dataset.day !== gymDate()) {
    $('waterTracker').innerHTML = waterContent();
    refreshTrainingPlan();
    refreshBody();
  }
}
function waterContent() {
  const now = water.days[gymDate()] || 0;
  const title = state.tab === 'Sport' ? 'Hydratation' : `Objectif · ${water.goal} verre${water.goal > 1 ? 's' : ''}`;
  return `<div class="volumeTitle"><h3>${icon('droplets', 18)} ${title}</h3><button data-water="goal" class="tool" aria-label="Régler l’objectif d’eau">${icon('pencil', 16)}</button></div>
 <div class="waterRow"><div class="glass" aria-hidden="true"><div id="fillGlass" style="height:${Math.min(100, (100 * now) / water.goal)}%"></div></div><div><span class="sub">Aujourd’hui</span><div id="drinkTotal" data-day="${gymDate()}" aria-live="polite">${gymNumber(now * 0.25)} L <small>/ ${gymNumber(water.goal * 0.25)} L</small></div>
 <div class="waterActions">${[-1, 1, 2].map((n) => `<button data-water="${n}" class="btn" aria-label="${n > 0 ? '+' + n : '−1'} · ${n > 0 ? 'Ajouter' : 'Retirer'} ${Math.abs(n) * 25} cl" ${now + n < 0 || now + n > 99 ? 'disabled' : ''}>${n > 0 ? '+' + n : '−'}</button>`).join('')}</div>
 <span class="sub">1 verre = 25 cl</span></div></div>`;
}
function saveDrink(goal, change = 0) {
  const day = gymDate(),
    amount = (water.days[day] || 0) + change;
  const next = { goal, days: { ...water.days, [day]: amount } };
  if (!validWater(next) || !persist(waterKey, next)) return;
  water = next;
  if (state.tab !== 'Sport') life.refreshLocal();
  if (!$('fillGlass')) return;
  const level = $('fillGlass').style.height;
  $('waterTracker').innerHTML = waterContent();
  const fill = $('fillGlass');
  if (!document.body.classList.contains('static') && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    fill.animate([{ height: level }, { height: fill.style.height }], { duration: 480, easing: 'ease-out' });
}
function planType(event) {
  return Object.keys(routines).find((id) => event.title === 'Sport · ' + routines[id].title);
}
function planContent() {
  const today = gymDate(),
    start = sportShift(sportMonday(today), 7 * trainingOffset),
    end = sportShift(start, 6);
  const plans = personalEvents
    .filter((e) => planType(e) && e.date >= start && e.date <= end)
    .sort((a, b) => a.start.localeCompare(b.start));
  const rows = rowsForRange(start, end);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = sportShift(start, i);
    const items = plans.filter((e) => e.date === date);
    const done = new Set(rows.filter((r) => r.date === date).map((r) => r.id));
    const logged = [...gymEntries, ...(health?.workouts || [])].some((r) => r.date === date && date <= today);
    return `<div class="planColumn" data-drop="${date}"><button data-sport-date="${date}" ${today === date ? 'aria-current="date"' : ''}><span>${['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'][i]}</span><b>${dayFromKey(date).getDate()}</b><i class="${done.size || logged ? 'trained' : ''}"></i></button>
 ${items.map((e) => `<button draggable="true" class="planned" style="--zone:${routines[planType(e)].color}" data-plan-id="${esc(e.id)}">${done.has(planType(e)) ? '✓ ' : ''}${['Pecs', 'Dos', 'Jambes', 'Course', 'Vélo'][Object.keys(routines).indexOf(planType(e))]}<small>${e.start}</small></button>`).join('')}</div>`;
  }).join('');
  return `<div class="volumeTitle"><h3>Programme</h3><div class="planNav"><button class="tool" data-sport-week="-1" aria-label="Semaine précédente">${icon('chevron-left', 16)}</button><button data-sport-week="0">${sportLabel(start)} – ${sportLabel(end)}</button><button class="tool" data-sport-week="1" aria-label="Semaine suivante">${icon('chevron-right', 16)}</button></div></div>
 <div class="planWeek">${days}</div>
 <form id="planForm"><input aria-label="Planifier une séance en une phrase" id="planText" maxlength="120" placeholder="Dos biceps demain à 19h…" value="${esc(planText)}"><button class="btn" aria-label="Planifier dans l’agenda">${icon('calendar-plus', 19)} Planifier</button></form>
 <small class="sub">Les jours actifs s’allument. Touche une séance pour la déplacer ou la valider.</small>`;
}
function refreshTrainingPlan() {
  if ($('trainingPlan')) $('trainingPlan').innerHTML = planContent();
}
function trainingCards() {
  return `<section class="trainingCards"><div id="trainingPlan" class="card">${planContent()}</div><div id="waterTracker" class="card">${waterContent()}</div></section>`;
}
function parseTraining(text) {
  const plain = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const type = /\bpush\b/.test(plain)
    ? 'push'
    : /\bpull\b/.test(plain)
      ? 'pull'
      : gymAreas({ exercise: plain })[0]?.[0];
  const time = plain.match(/\b([01]?\d|2[0-3])\s*(?:h|:)(?:\s*([0-5]\d))?\b/);
  const day = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'].findIndex((d) =>
    plain.includes(d),
  );
  const today = gymDate();
  const shift = /apres[ -]demain/.test(plain)
    ? 2
    : plain.includes('demain')
      ? 1
      : day >= 0
        ? (day - ((new Date().getDay() + 6) % 7) + 7) % 7
        : 0;
  const start = time ? time[1].padStart(2, '0') + ':' + (time[2] || '00') : '18:00';
  const end = start >= '23:00' ? '23:59' : String(+start.slice(0, 2) + 1).padStart(2, '0') + start.slice(2);
  return { type, date: sportShift(today, shift), start, end };
}
function writePlan(event, remove = false) {
  if (appointmentDraft?.id && appointmentDraft.id === event.id)
    return toast('Termine la modification en cours dans Agenda.');
  const entries = personalEvents.filter((e) => e.id !== event.id);
  if (!remove) {
    if (!validEventTime(event)) return toast('Vérifie les heures de début et de fin.');
    if (entries.length >= 300) return toast('Agenda plein.');
    if (entries.some((e) => e.date === event.date && e.start === event.start && e.title === event.title))
      return toast('Séance déjà planifiée.');
    entries.push(event);
  }
  if (!persist(scheduleKey, entries)) return;
  personalEvents = entries;
  trainingOffset = Math.round(
    (Date.parse(sportMonday(event.date)) - Date.parse(sportMonday(gymDate()))) / (7 * 86400000),
  );
  planText = '';
  closeModal();
  refreshTrainingPlan();
  toast(remove ? 'Séance retirée de l’agenda.' : 'Agenda mis à jour.');
}
function editPlan(info, event) {
  const type = event ? planType(event) : info.type;
  modal(
    event ? 'Séance prévue' : 'Planifier dans l’agenda',
    `<form id="sportEditor" class="stack">
 <label class="stack">Activité<select required id="plannedType"><option value="">Choisir une séance</option>${Object.entries(
   routines,
 )
   .map(([id, r]) => `<option value="${id}" ${type === id ? 'selected' : ''}>${r.title}</option>`)
   .join('')}</select></label>
 <label class="stack">Date<input type="date" id="plannedDate" value="${info.date}" required></label>
 <div class="row"><label>Début<input id="plannedStart" type="time" value="${info.start}" required></label><label>Fin<input id="plannedEnd" type="time" required value="${info.end}"></label></div>
 <div class="row"><button class="btn primary">Enregistrer</button><button type="button" class="btn" id="delayPlan">+ 1 jour</button></div></form>
 ${event ? `<div class="row"><button class="btn" id="markDone" ${event.date > gymDate() ? 'disabled' : ''}>Séance effectuée</button><button class="btn danger" id="removePlan">Retirer de l’agenda</button></div>` : ''}`,
  );
  $('delayPlan').onclick = () => {
    if ($('plannedDate').value) $('plannedDate').value = sportShift($('plannedDate').value, 1);
  };
  $('sportEditor').onsubmit = (e) => {
    e.preventDefault();
    writePlan({
      id: crypto.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2),
      place: '',
      ...event,
      title: 'Sport · ' + routines[$('plannedType').value].title,
      date: $('plannedDate').value,
      start: $('plannedStart').value,
      end: $('plannedEnd').value,
    });
  };
  if (event) {
    $('sportEditor').oninput = () => {
      $('markDone').disabled = true;
    };
    $('delayPlan').addEventListener('click', () => {
      $('markDone').disabled = true;
    });
    $('markDone').onclick = () => editSessions(event.date, type);
    $('removePlan').onclick = () => {
      if (confirm('Retirer cette séance de l’agenda ?')) writePlan(event, true);
    };
  }
}
document.addEventListener('input', (e) => {
  if (e.target.id === 'planText') planText = e.target.value;
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'planForm') return;
  e.preventDefault();
  editPlan(parseTraining($('planText').value));
});
document.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  const { planId, sportWeek, sportDate, water: drink } = button.dataset;
  if (sportWeek) {
    trainingOffset = sportWeek === '0' ? 0 : trainingOffset + Number(sportWeek);
    refreshTrainingPlan();
  }
  if (sportDate) editPlan({ ...parseTraining(''), date: sportDate });
  if (planId) {
    const event = personalEvents.find((e) => e.id === planId);
    if (event) editPlan(event, event);
  }
  if (drink === 'goal') {
    modal(
      'Objectif personnel',
      `<form class="stack" id="waterForm"><label>Verres de 25 cl par jour<input type="number" id="goalWater" value="${water.goal}" min="1" max="20" required></label><button class="btn primary">Enregistrer</button></form>`,
    );
    $('waterForm').onsubmit = (event) => {
      event.preventDefault();
      saveDrink(Number($('goalWater').value));
      closeModal();
    };
  } else if (drink) saveDrink(water.goal, Number(drink));
});
document.addEventListener('dragstart', (e) => {
  if (e.target.dataset?.planId) e.dataTransfer.setData('application/x-jarvis-plan', e.target.dataset.planId);
});
document.addEventListener('dragover', (e) => {
  if (e.target.closest('[data-drop]') && e.dataTransfer.types.includes('application/x-jarvis-plan'))
    e.preventDefault();
});
document.addEventListener('drop', (e) => {
  const date = e.target.closest('[data-drop]')?.dataset.drop;
  if (!date) return;
  const id = e.dataTransfer.getData('application/x-jarvis-plan');
  const event = personalEvents.find((x) => x.id === id && planType(x));
  if (event) {
    e.preventDefault();
    if (event.date !== date) writePlan({ ...event, date });
  }
});
// Ville dessinée localement. Un jour actif éclaire davantage de fenêtres.
function drawTrainingCity() {
  const canvas = $('cityLights');
  if (!canvas || canvas.dataset.ready) return;
  canvas.dataset.ready = '1';
  const ctx = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height;
  let seed = 412;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const end = muscleDate || gymDate(),
    from = sportShift(end, 1 - muscleSpan);
  const days = new Set(
    [...gymEntries, ...completed, ...(health?.workouts || [])]
      .filter((x) => x.date >= from && x.date <= end)
      .map((x) => x.date),
  );
  for (let plane = 0; plane < 3; plane++) {
    for (let x = -15; x < w;) {
      const width = Math.round(14 + random() * 30 + plane * 9),
        top = Math.round(h - (0.25 + random() ** 2 * 0.67) * (340 - 80 * plane));
      ctx.fillStyle = ['#331e29', '#281a24', '#18141f'][plane];
      ctx.fillRect(x, top, width, h - top);
      if (random() < 0.18) {
        ctx.fillRect(x + 5, top - 23, 2, 24);
        ctx.fillStyle = '#ff876a';
        ctx.fillRect(x + 5, top - 23, 2, 2);
      }
      for (let y = top + 6; y < h; y += 7)
        for (let k = x + 4; k < x + width - 3; k += 6) {
          if (random() > 0.14 + 0.46 * Math.min(days.size / 5, 1)) continue;
          ctx.fillStyle = random() > 0.6 ? '#ffcd83' : '#e78047';
          ctx.globalAlpha = 0.17 + 0.7 * random();
          ctx.fillRect(k, y, random() > 0.7 ? 4 : 2, 2);
        }
      ctx.globalAlpha = 1;
      x += width + 2;
    }
  }
}
