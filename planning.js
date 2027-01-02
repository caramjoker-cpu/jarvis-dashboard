// Emploi du temps local : aucune information scolaire n'est envoyée à un serveur.
const fixedSchedule = [
  {
    day: 1,
    start: '08:05',
    end: '09:55',
    title: 'EPS · 4e ME1',
    place: 'Collège Jean-François Oeben',
    type: 'oeben',
  },
  {
    day: 1,
    start: '10:00',
    end: '12:00',
    title: 'EPS · 5e ME4',
    place: 'Collège Jean-François Oeben',
    type: 'oeben',
  },
  {
    day: 1,
    start: '13:30',
    end: '15:20',
    title: 'Natation · 6e Agatha et Manouchian',
    place: 'Collège Germaine Tillion',
    type: 'tillion',
  },
  {
    day: 1,
    start: '15:35',
    end: '16:35',
    title: 'EPS · 5e Jaurès',
    place: 'Collège Germaine Tillion',
    type: 'tillion',
  },
  {
    day: 2,
    start: '13:25',
    end: '14:45',
    title: 'EPS · 5e Austen',
    place: 'Collège Germaine Tillion',
    type: 'tillion',
  },
  {
    day: 2,
    start: '15:35',
    end: '16:35',
    title: 'Natation · 6e Orphée',
    place: 'Collège Germaine Tillion',
    type: 'tillion',
  },
  {
    day: 3,
    start: '08:05',
    end: '09:55',
    title: 'EPS · 4e ME1 (1 semaine sur 2)',
    place: 'Collège Jean-François Oeben',
    type: 'oeben',
    alternate: true,
  },
  {
    day: 5,
    start: '08:55',
    end: '10:00',
    title: 'EPS · 5e Austen',
    place: 'Collège Germaine Tillion',
    type: 'tillion',
  },
  {
    day: 5,
    start: '10:00',
    end: '11:25',
    title: 'EPS · 5e Jaurès',
    place: 'Collège Germaine Tillion',
    type: 'tillion',
  },
  { day: 0, start: '11:00', end: '20:00', title: 'Travail · Primark', place: 'Primark', type: 'primark' },
];
const scheduleKey = 'jarvisV04PersonalEvents';

const epsStorageKey = 'jarvisEPSLessonsV041';
const localDayKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
function dayFromKey(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  const day = match && new Date(+match[1], +match[2] - 1, +match[3]);
  return day && localDayKey(day) === key ? day : new Date(NaN);
}
function formatDay(d) {
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}
function validEventTime({ date, start, end }) {
  if (![date, start, end].every((value) => typeof value === 'string')) return false;
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  return Number.isFinite(dayFromKey(date).getTime()) && time.test(start) && time.test(end) && end > start;
}
function loadPersonalEvents() {
  const entries = readJSON(scheduleKey, []);
  return Array.isArray(entries)
    ? entries
        .filter((e) => e && typeof e.id === 'string' && typeof e.title === 'string' && validEventTime(e))
        .slice(0, 300)
    : [];
}
let personalEvents = loadPersonalEvents();
let epsLessons = readJSON(epsStorageKey, {});
if (!epsLessons || typeof epsLessons !== 'object' || Array.isArray(epsLessons)) epsLessons = {};

// L’ordre des créneaux détermine les identifiants des fiches existantes.
const epsCourses = fixedSchedule
  .filter((e) => ['oeben', 'tillion'].includes(e.type))
  .map((e, i) => ({ ...e, id: `eps-${i}` }));
function wednesdayActive(date) {
  // L'écart entre deux dates civiles est indépendant du passage à l'heure d'été.
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return (day - Date.UTC(2026, 9, 14)) % (14 * 86400000) === 0;
}
function eventsForDate(d) {
  const date = localDayKey(d);
  const regular = fixedSchedule
    .filter((e) => e.day === d.getDay() && (!e.alternate || wednesdayActive(d)))
    .map((e) => ({
      ...e,
      date,
      personal: false,
      courseId: epsCourses.find((c) => c.day === e.day && c.start === e.start)?.id,
    }));
  const custom = personalEvents
    .filter((e) => e.date === date)
    .map((e) => ({
      ...e,
      type: 'perso',
      place: e.place || 'Rendez-vous personnel',
      personal: true,
      courseId: null,
    }));
  return regular.concat(custom).sort((a, b) => a.start.localeCompare(b.start));
}
function eventEnds(event) {
  const end = dayFromKey(event.date);
  const [h, m] = event.end.split(':').map(Number);
  end.setHours(h, m);
  return end;
}
function nextEvent(onlyEPS = false) {
  const now = new Date();
  for (let i = 0; i < 15; i++) {
    const event = eventsForDate(addDays(now, i)).find((e) => (!onlyEPS || e.courseId) && eventEnds(e) > now);
    if (event) return event;
  }
  return null;
}
function nextEPSCourse() {
  const event = nextEvent(true);
  return event && { ...epsCourses.find((c) => c.id === event.courseId), date: event.date };
}

let courseOpen = false;
let agendaDay = null;
let agendaWholeWeek = false;
let appointmentDraft = null;
function openAgenda(date = localDayKey(new Date())) {
  agendaDay = Number.isFinite(dayFromKey(date).getTime()) ? date : null;
  agendaWholeWeek = false;
  if (state.tab === 'Agenda' && !courseOpen) render();
  navigate('Agenda');
}
function selectedDay() {
  return agendaDay ? dayFromKey(agendaDay) : new Date();
}
function agendaWeek() {
  const day = selectedDay();
  const monday = addDays(day, -((day.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i);
    return { d, date: localDayKey(d), events: eventsForDate(d) };
  });
}
function eventMarkup(e) {
  const edit = e.personal
    ? `<button class="btn agendaIcon" data-action="edit-event" data-id="${esc(e.id)}" aria-label="Modifier ${esc(e.title)}">${icon('pencil', 17)}</button>`
    : e.courseId
      ? `<button class="btn agendaIcon" data-action="course-eps" data-id="${e.courseId}" aria-label="Préparer la fiche ${esc(e.title)}">${icon('book-open', 18)}</button>`
      : '';
  return `<div class="agendaEvent ${e.type}">
    <div class="agendaTime">${esc(e.start)}<span>${esc(e.end)}</span></div>
    <div class="agendaDetails"><strong>${esc(e.title)}</strong><span>${esc(e.place)}</span>${e.personId ? people.eventPerson(e.personId) : ''}</div>
    ${edit}
  </div>`;
}
function dayPicker(week, today, selected) {
  const days = week
    .map(({ d, date, events }) => {
      const shortDay = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'][(d.getDay() + 6) % 7];
      const pending = life.countTasks(date);
      const reminders = people.countOn(date);
      const label = `${shortDay} ${d.getDate()} ${d.toLocaleDateString('fr-FR', { month: 'long' })}, ${events.length} activité${events.length === 1 ? '' : 's'}${pending ? ', ' + pending + ' tâche' + (pending > 1 ? 's' : '') : ''}${reminders ? ', ' + reminders + ' rappel(s) de proches' : ''}`;
      const dots = [...new Set(events.map((e) => e.type).concat(pending || reminders ? ['todo'] : []))]
        .map((type) => `<i class="${type}"></i>`)
        .join('');
      return `<button class="agendaDay" data-action="agenda-day" data-date="${date}"
      aria-label="${esc(label)}" aria-pressed="${date === selected}" ${date === today ? 'aria-current="date"' : ''}>
      <span>${shortDay}</span>
      <strong>${d.getDate()}</strong><span class="agendaDots">${dots}</span>
    </button>`;
    })
    .join('');
  return `<div class="agendaControls">
      <button class="btn agendaIcon" data-action="prev-week" aria-label="Semaine précédente">${icon('chevron-left')}</button>
      <button class="btn" data-action="agenda-today">Aujourd’hui</button>
      <label class="btn agendaIcon agendaJump" title="Aller à une date">
        ${icon('calendar-days', 18)}
        <input id="agenda-jump" type="date" aria-label="Aller à une date" value="${selected}">
      </label>
      <button class="btn agendaIcon" data-action="next-week" aria-label="Semaine suivante">${icon('chevron-right')}</button>
    </div>
    <div class="agendaDays">${days}</div>`;
}
function agendaForm(selected) {
  const e = appointmentDraft || { date: selected, title: '', start: '09:00', end: '10:00', place: '' };
  return `<form id="appointment" class="agendaForm">
    <label class="planFull">Intitulé<input required id="eventTitle" maxlength="100" placeholder="Réunion, rendez-vous…" value="${esc(e.title)}"></label>
    <label class="planFull">Date<input required id="eventDate" type="date" value="${esc(e.date)}"></label>
    <label>Début<input required id="eventStart" type="time" value="${esc(e.start)}"></label>
    <label>Fin<input required id="eventEnd" type="time" value="${esc(e.end)}"></label>
    <label class="planFull">Lieu (facultatif)<input id="eventPlace" maxlength="100" placeholder="Adresse ou lieu" value="${esc(e.place || '')}"></label>
    ${people.agendaField(e.personId)}
    <div class="planFull planActions">
      <button type="submit" class="btn primary" data-action="add-event">${icon(e.id ? 'check' : 'plus', 18)} ${e.id ? 'Enregistrer' : 'Ajouter'}</button>
      <button type="button" class="btn" data-action="cancel-event">Annuler</button>
      ${e.id ? `<button type="button" class="btn danger" data-action="delete-event" data-id="${esc(e.id)}">${icon('trash-2', 17)} Supprimer</button>` : ''}
    </div>
    <div id="agenda-feedback" class="sub planFull" role="status">Enregistrement sur cet appareil.</div>
  </form>`;
}
function upcomingAppointments() {
  const now = new Date();
  const items = personalEvents
    .filter((e) => eventEnds(e) > now)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  if (!items.length) return '';
  const rows = items.map(
    (e) => `<button class="agendaUpcoming" data-action="edit-event" data-id="${esc(e.id)}">
    <span>${esc(e.title)}</span><span>${esc(
      dayFromKey(e.date).toLocaleDateString('fr-FR', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    )} · ${esc(e.start)}</span>${icon('pencil', 16)}</button>`,
  );
  const rest =
    rows.length > 5
      ? `<details><summary>Autres rendez-vous (${rows.length - 5})</summary>${rows.slice(5).join('')}</details>`
      : '';
  return `<div class="agendaUpcomingList"><h3>Rendez-vous à venir · ${items.length}</h3>${rows.slice(0, 5).join('')}${rest}</div>`;
}
function agendaPage() {
  if (courseOpen) return epsPage();
  const today = localDayKey(new Date());
  const selected = agendaDay || today;
  const week = agendaWeek();
  const range = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  const title = range.formatRange
    ? range.formatRange(week[0].d, week[6].d)
    : `${range.format(week[0].d)} – ${range.format(week[6].d)}`;
  const timeline = week
    .filter((day) => agendaWholeWeek || day.date === selected)
    .map(
      ({ d, date, events }) =>
        `<div class="agendaSection">
      <h3>${esc(formatDay(d))}${date === today ? '<span>Aujourd’hui</span>' : ''}</h3>
      ${people.agendaItems(date)}
      ${life.agendaTasks(date)}
      ${events.map(eventMarkup).join('') || '<div class="sub">Aucun créneau prévu.</div>'}
    </div>`,
    )
    .join('');
  return (
    card(
      esc(title),
      `${dayPicker(week, today, selected)}${timeline}
    <div class="planActions agendaLinks">
      <button class="btn" data-action="agenda-week" aria-pressed="${agendaWholeWeek}">${icon('calendar-days', 17)} ${agendaWholeWeek ? 'Jour sélectionné' : 'Toute la semaine'}</button>
      <button class="btn" data-action="export-week">${icon('download', 17)} Semaine (.ics)</button>
    </div>
    <a class="agendaExternal" href="https://calendar.google.com/calendar/u/0/r" target="_blank" rel="noopener noreferrer">Ouvrir Google Agenda ${icon('external-link', 15)}</a>`,
      true,
      'agendaPanel',
    ) +
    card(
      appointmentDraft?.id ? 'Modifier le rendez-vous' : 'Nouveau rendez-vous',
      agendaForm(selected) + upcomingAppointments(),
      true,
      'agendaEditor',
    )
  );
}

function readAppointment() {
  return {
    id: appointmentDraft?.id,
    date: $('eventDate').value,
    start: $('eventStart').value,
    end: $('eventEnd').value,
    title: $('eventTitle').value,
    place: $('eventPlace').value,
    ...($('eventPerson')?.value ? { personId: $('eventPerson').value } : {}),
  };
}
function editEvent(id) {
  const current = personalEvents.find((e) => e.id === id);
  if (!current) return;
  if (appointmentDraft?.id !== id) {
    if (appointmentDraft && !confirm('Remplacer la saisie en cours par ce rendez-vous ?')) return;
    appointmentDraft = { ...current };
  }
  agendaDay = current.date;
  render();
  $('eventTitle').focus();
}
function updateAppointments(entries, date, message) {
  if (!persist(scheduleKey, entries)) return;
  personalEvents = entries;
  appointmentDraft = null;
  agendaDay = date;
  agendaWholeWeek = false;
  render();
  toast(message);
  document.querySelector('.agendaSection')?.scrollIntoView({ block: 'nearest' });
}
function saveAppointment() {
  const e = readAppointment();
  e.title = e.title.trim();
  e.place = e.place.trim();
  if (!e.title || !validEventTime(e)) {
    $('agenda-feedback').textContent = !e.title
      ? 'Ajoute un intitulé.'
      : 'Vérifie la date et choisis une fin après le début.';
    $(!e.title ? 'eventTitle' : 'eventEnd').focus();
    return;
  }
  if (e.id) {
    updateAppointments(
      personalEvents.map((item) => (item.id === e.id ? e : item)),
      e.date,
      'Rendez-vous modifié.',
    );
  } else if (personalEvents.length >= 300) {
    toast('300 rendez-vous enregistrés. Supprime un ancien rendez-vous pour faire de la place.');
  } else {
    e.id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    updateAppointments([...personalEvents, e], e.date, 'Rendez-vous ajouté.');
  }
}

// iCalendar : les horaires restent en heure locale et les lignes font au plus 75 octets.
function exportAgendaWeek() {
  const week = agendaWeek();
  const escapeValue = (value) =>
    String(value)
      .replace(/[\\;,]/g, '\\$&')
      .replace(/\r\n?|\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//JARVIS//Agenda//FR'];
  for (const { date, events } of week) {
    const ymd = date.replaceAll('-', '');
    for (const e of events) {
      const dt = (time) => `${ymd}T${time.replace(':', '')}00`;
      const uid = e.personal ? e.id : `${ymd}-${e.start}`;
      lines.push(
        'BEGIN:VEVENT',
        `UID:${escapeValue(uid)}@jarvis.local`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${dt(e.start)}`,
        `DTEND:${dt(e.end)}`,
        `SUMMARY:${escapeValue(e.title)}`,
        `LOCATION:${escapeValue(e.place)}`,
        'END:VEVENT',
      );
    }
  }
  lines.push('END:VCALENDAR');
  const encoder = new TextEncoder();
  const folded = lines.map((line) => {
    let n = 0,
      result = '';
    for (const letter of line) {
      const bytes = encoder.encode(letter).length;
      if (n + bytes > 75) {
        result += '\r\n ';
        n = 1;
      }
      result += letter;
      n += bytes;
    }
    return result;
  });
  const calendar = new Blob([folded.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(calendar);
  link.download = `jarvis-semaine-${week[0].date}.ics`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

// Une fiche enregistrée par créneau. Changer d’onglet ou de groupe conserve le brouillon en mémoire.
const epsFields = [
  ['apsa', 'APSA / activité', 'Basketball, natation, demi-fond…'],
  ['numero', 'Numéro de séance', 'Ex. 5'],
  ['objectif', 'Objectif de la séance', 'Ce que les élèves doivent apprendre'],
  ['situation', 'Situations et organisation', 'Consignes, groupes, matériel, durée…'],
  ['realisation', 'Critères de réalisation', 'Comment réaliser la tâche ?'],
  ['reussite', 'Critères de réussite', 'Comment savoir si la tâche est réussie ?'],
  ['bilan', 'Bilan après le cours', 'Réussites, difficultés, ajustements…'],
];
const epsDrafts = new Map();
let epsSelected = nextEPSCourse()?.id || epsCourses[0].id;
const epsDay = (c) => ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'][c.day];

function openEPS(id = nextEPSCourse()?.id) {
  if (epsCourses.some((c) => c.id === id)) epsSelected = id;
  if (state.tab !== 'Agenda') navigate('Agenda');
  courseOpen = true;
  render();
  window.scrollTo(0, 0);
}
function epsFeedback() {
  if (epsDrafts.has(epsSelected)) return 'Brouillon en mémoire. Enregistre la fiche avant de fermer JARVIS.';
  const saved = epsLessons[epsSelected]?.savedAt;
  return saved ? `Enregistrée sur cet appareil le ${saved}.` : 'Fiche vierge pour ce créneau hebdomadaire.';
}
function epsPage() {
  const course = epsCourses.find((c) => c.id === epsSelected);
  const lesson = epsDrafts.get(epsSelected) || epsLessons[epsSelected] || {};
  const options = epsCourses
    .map((c) => {
      const status = epsDrafts.has(c.id) ? ' · Brouillon' : epsLessons[c.id]?.savedAt ? ' · Enregistrée' : '';
      return `<option value="${c.id}" ${c.id === epsSelected ? 'selected' : ''}>${epsDay(c)} ${c.start} · ${esc(c.title)}${status}</option>`;
    })
    .join('');
  const fields = epsFields
    .map(([id, label, placeholder]) => {
      const value = esc(lesson[id] || '');
      const field =
        id === 'apsa' || id === 'numero'
          ? `<input id="eps-${id}" maxlength="180" value="${value}" placeholder="${placeholder}">`
          : `<textarea id="eps-${id}" rows="4" maxlength="5000" placeholder="${placeholder}">${value}</textarea>`;
      return `<label class="${id === 'bilan' ? 'planFull' : ''}">${label}${field}</label>`;
    })
    .join('');
  return `<div class="fullPanel"><button class="btn" data-tab="Agenda">${icon('chevron-left', 18)} Retour à l’agenda</button></div>` + card(
    'Fiche de séance',
    `
    <div class="epsCourse">
      <label>Classe et créneau<select id="eps-course">${options}</select></label>
      <button class="btn" data-action="prepare-eps">${icon('calendar-days', 17)} Prochain cours</button>
    </div>
    <div class="epsPlace">${esc(course.place)} · ${course.start} – ${course.end}${course.alternate ? ' · Une semaine sur deux' : ''}</div>
    <div class="epsForm" id="eps-fields">${fields}</div>
    <div class="planActions">
      <button class="btn primary" data-action="save-eps">${icon('check', 18)} Enregistrer la fiche</button>
      <button class="btn" data-action="copy-eps">${icon('copy', 17)} Copier</button>
      <button class="btn" data-action="print-eps">${icon('printer', 17)} Imprimer / PDF</button>
      <button class="btn danger" data-action="clear-eps">${icon('trash-2', 17)} Effacer</button>
    </div>
    <div class="sub" id="eps-feedback" role="status">${esc(epsFeedback())}</div>`,
    true,
    'epsPanel',
  );
}
function epsReadForm() {
  return Object.fromEntries(epsFields.map(([id]) => [id, $('eps-' + id).value]));
}
function epsSave() {
  const lesson = { ...epsReadForm(), savedAt: new Date().toLocaleString('fr-FR') };
  const next = { ...epsLessons, [epsSelected]: lesson };
  if (!persist(epsStorageKey, next)) return;
  epsLessons = next;
  epsDrafts.delete(epsSelected);
  render();
  toast('Fiche EPS enregistrée.');
}
function epsText() {
  const c = epsCourses.find((x) => x.id === epsSelected);
  const data = epsReadForm();
  return [
    `FICHE EPS — ${c.title}`,
    c.place,
    `${epsDay(c)} · ${c.start} – ${c.end}`,
    ...epsFields.map(([id, label]) => `${label}\n${data[id]}`),
  ].join('\n\n');
}
async function copyEPS() {
  const text = epsText();
  try {
    await navigator.clipboard.writeText(text);
    toast('Fiche copiée.');
  } catch {
    // Safari peut refuser l’accès au presse-papiers. Garder les sauts de ligne de la fiche.
    modal(
      'Copier la fiche EPS',
      `<label>Maintiens le texte sélectionné et choisis Copier.
      <textarea id="eps-copy" rows="12" readonly>${esc(text)}</textarea></label>`,
    );
    $('eps-copy').focus();
    $('eps-copy').select();
  }
}
function printEPS() {
  // Imprimer du texte, car les champs longs sont tronqués dans l'aperçu d'impression Safari.
  $('eps-print')?.remove();
  const sheet = document.createElement('article');
  sheet.id = 'eps-print';
  sheet.textContent = epsText();
  document.body.append(sheet);
  document.body.classList.add('epsPrinting');
  window.print();
}
window.addEventListener('afterprint', () => {
  $('eps-print')?.remove();
  document.body.classList.remove('epsPrinting');
});

document.addEventListener('input', (e) => {
  if (e.target.closest('#appointment')) appointmentDraft = readAppointment();
  if (e.target.closest('#eps-fields')) {
    epsDrafts.set(epsSelected, epsReadForm());
    $('eps-feedback').textContent = epsFeedback();
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'agenda-jump' && e.target.value) openAgenda(e.target.value);
  if (e.target.id === 'eps-course') {
    openEPS(e.target.value);
    $('eps-course').focus({ preventScroll: true });
  }
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'appointment') return;
  e.preventDefault();
  saveAppointment();
});
document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-action]');
  if (!button) return;
  const { action, id, date } = button.dataset;
  switch (action) {
    case 'prev-week':
    case 'next-week':
      agendaDay = localDayKey(addDays(selectedDay(), action === 'prev-week' ? -7 : 7));
      render();
      document.querySelector(`[data-action="${action}"]`)?.focus({ preventScroll: true });
      break;
    case 'agenda-day':
    case 'agenda-today':
      agendaDay = date || null;
      agendaWholeWeek = false;
      render();
      document.querySelector('.agendaDay[aria-pressed="true"]')?.focus({ preventScroll: true });
      break;
    case 'agenda-week':
      agendaWholeWeek = !agendaWholeWeek;
      render();
      break;
    case 'export-week':
      exportAgendaWeek();
      break;
    case 'edit-event':
      editEvent(id);
      break;
    case 'cancel-event':
      appointmentDraft = null;
      render();
      break;
    case 'delete-event':
      if (confirm('Supprimer ce rendez-vous personnel ?')) {
        updateAppointments(
          personalEvents.filter((e) => e.id !== id),
          localDayKey(selectedDay()),
          'Rendez-vous supprimé.',
        );
      }
      break;
    case 'course-eps':
      openEPS(id);
      break;
    case 'prepare-eps':
      openEPS();
      break;
    case 'save-eps':
      epsSave();
      break;
    case 'copy-eps':
      copyEPS();
      break;
    case 'print-eps':
      printEPS();
      break;
    case 'clear-eps': {
      if (!confirm('Effacer la fiche et le brouillon de ce créneau EPS ?')) return;
      const next = { ...epsLessons };
      delete next[epsSelected];
      if (!persist(epsStorageKey, next)) return;
      epsLessons = next;
      epsDrafts.delete(epsSelected);
      render();
      toast('Fiche effacée.');
      break;
    }
  }
});
