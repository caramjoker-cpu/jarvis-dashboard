'use strict';
// Carnet local. Les données Santé et les secrets du relais restent séparés.
const life = (() => {
  const storageKey = 'jarvisCarnetV1',
    timerKey = 'jarvisTimerV1';
  const themes = { aurore: 'Aurore', alpes: 'Alpages', crepuscule: 'Crépuscule' };
  const marks = {
    dumbbell: 'Sport',
    'book-open': 'Lecture',
    leaf: 'Pause',
    'graduation-cap': 'EPS',
    sunrise: 'Matin',
    footprints: 'Marche',
    'pen-line': 'Écriture',
    heart: 'Soin',
    cat: 'Kishta',
    moon: 'Soir',
    headphones: 'Musique',
    target: 'Objectif',
  };
  const sections = {
    week: ['chart-column-big', 'Ma semaine'],
    tasks: ['list-checks', 'Tâches'],
    goals: ['flag', 'Objectifs'],
    journal: ['notebook-pen', 'Journal'],
    timer: ['timer', 'Focus'],
  };
  const today = () => localDayKey(new Date());
  const uid = () => crypto.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2);
  const when = (date) =>
    date === today() ? 'Aujourd’hui' : date === sportShift(today(), 1) ? 'Demain' : cap(sportLabel(date));
  const weekOf = (date) => Array.from({ length: 7 }, (_, i) => sportShift(sportMonday(date), i));
  const dayName = (d, weekday = 'short') =>
    cap(dayFromKey(d).toLocaleDateString('fr-FR', { weekday }).replace('.', ''));
  const str = (v, n) => typeof v === 'string' && v.length <= n;
  const isDay = (v) => typeof v === 'string' && Number.isFinite(dayFromKey(v).getTime());
  const between = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
  function valid(x) {
    const list = (a, test) =>
      Array.isArray(a) &&
      a.every(
        (r) =>
          r &&
          str(r.id, 90) &&
          /^[a-zA-Z0-9-]+$/.test(r.id) &&
          str(r.title, 100) &&
          r.title.trim() &&
          test(r),
      ) &&
      a.length === new Set(a.map((r) => r.id)).size;
    return !!(
      x &&
      str(x.name, 30) &&
      Object.hasOwn(themes, x.theme) &&
      typeof x.theme === 'string' &&
      list(
        x.tasks,
        (r) =>
          isDay(r.date) && typeof r.important === 'boolean' && (!r.done ? r.done === null : isDay(r.done)),
      ) &&
      list(
        x.habits,
        (r) =>
          Object.hasOwn(marks, r.icon) &&
          typeof r.icon === 'string' &&
          between(r.goal, 1, 7) &&
          Array.isArray(r.days) &&
          r.days.every(isDay) &&
          r.days.length === new Set(r.days).size,
      ) &&
      (x.goals === undefined ||
        list(
          x.goals,
          (r) =>
            str(r.unit, 28) &&
            r.unit.trim() &&
            between(r.target, 1, 999999) &&
            between(r.current, 0, r.target) &&
            (r.deadline === '' || isDay(r.deadline)),
        )) &&
      list(x.books, (r) => str(r.author, 80) && between(r.pages, 1, 99999) && between(r.page, 0, r.pages)) &&
      x.notes &&
      typeof x.notes === 'object' &&
      !Array.isArray(x.notes) &&
      Object.entries(x.notes).every(([d, v]) => isDay(d) && str(v, 12000)) &&
      Array.isArray(x.sessions) &&
      x.sessions.every((s) => s && isDay(s.date) && between(s.minutes, 1, 180) && str(s.title, 100))
    );
  }
  let data = readJSON(storageKey, null);
  if (!valid(data))
    data = {
      name: '',
      theme: 'aurore',
      goals: [],
      tasks: [],
      notes: {},
      sessions: [],
      books: [],
      habits: [
        { id: 'move', title: 'Bouger 30 min', icon: 'dumbbell', goal: 4, days: [] },
        { id: 'read', title: 'Lire 10 pages', icon: 'book-open', goal: 5, days: [] },
        { id: 'breathe', title: 'Méditer 5 min', icon: 'leaf', goal: 7, days: [] },
      ],
    };
  data.goals ??= [];
  let lastHour = -1,
    view = 'week',
    offset = 0,
    journalDay = today(),
    taskFilter = 'pending',
    showTasks = false,
    lastDay = today();
  function save(changes) {
    const next = { ...data, ...changes };
    if (!valid(next)) {
      toast('Vérifie les informations saisies.');
      return false;
    }
    if (!persist(storageKey, next)) return false;
    data = next;
    return true;
  }
  function update(area, record, remove = false) {
    const rows = data[area].slice(),
      i = rows.findIndex((r) => r.id === record.id);
    if (remove && i < 0) return false;
    if (remove) rows.splice(i, 1);
    else if (i < 0) rows.push(record);
    else rows[i] = record;
    return save({ [area]: rows });
  }
  function action(key, symbol, label, id = '') {
    return `<button type="button" class="tool" data-life="${key}" data-id="${esc(id)}" aria-label="${esc(label)}" title="${esc(label)}">${icon(symbol, 19)}</button>`;
  }
  function open(section) {
    view = section;
    if (section === 'journal') journalDay = today();
    if (state.tab === 'Carnet') render();
    navigate('Carnet');
  }
  function appearance() {
    return card(
      'Ton espace',
      `<form id="personal" class="stack"><div class="scenes">${Object.entries(themes)
        .map(
          ([id, name]) =>
            `<button type="button" data-life="theme" data-id="${id}" aria-pressed="${data.theme === id}"><img src="assets/${id}.webp" alt=""><span>${name}${icon('check', 16)}</span></button>`,
        )
        .join('')}</div>
 <label>Prénom sur l’accueil (facultatif)<input maxlength="30" autocomplete="given-name" id="greetName" value="${esc(data.name)}" placeholder="Ton prénom"></label>
 <div><button class="btn primary">${icon('check', 17)} Enregistrer</button></div></form>`,
      false,
      'fullPanel',
    );
  }
  function greet() {
    const h = new Date().getHours();
    const greeting = h >= 18 || h < 5 ? 'Bonsoir' : 'Bonjour';
    const name = data.name ? ', ' + esc(data.name) : '';
    $('hello').innerHTML = `${greeting}${name}<span>.</span>`;
    $('hello').classList.toggle('longName', name.length > 8);
  }
  function init() {
    document.body.dataset.theme = data.theme;
    $('quick').firstElementChild.innerHTML = icon('sparkles', 21);
    $('quick').lastElementChild.innerHTML = icon('arrow-up', 21);
    $('orb').style.setProperty('--secondOffset', -new Date().getSeconds() + 's');
    const dust = document.querySelector('.starlight');
    for (let i = 1; i <= 38; i++) {
      const star = document.createElement('i');
      star.style.cssText = `left:${(i * 47) % 100}%;top:${(i * 71) % 97}%;animation-delay:-${(i * 5.73) % 19}s;animation-duration:${8 + (i % 9)}s`;
      dust.append(star);
    }
    greet();
  }
  function weekStrip() {
    return `<div class="weekStrip">${weekOf(today())
      .map(
        (d) =>
          `<button data-action="agenda-date" data-day="${d}" ${d === today() ? 'aria-current="date"' : ''} title="${esc(formatDay(dayFromKey(d)))}"><span>${dayName(d)}</span><b>${Number(d.slice(-2))}</b><i class="${eventsForDate(dayFromKey(d)).length || countTasks(d) ? 'hasEvent' : ''}"></i></button>`,
      )
      .join('')}</div>`;
  }
  function tasks() {
    return data.tasks
      .slice()
      .sort((a, b) => Number(b.important) - Number(a.important) || a.date.localeCompare(b.date, 'fr'));
  }
  function taskRow(x) {
    return `<div class="taskLine ${x.done ? 'checked' : ''}"><button data-life="check-task" data-id="${x.id}" aria-pressed="${!!x.done}" aria-label="Valider ${esc(x.title)}"><span class="seal">${icon('check', 15)}</span></button>
 <button data-life="edit-task" data-id="${x.id}"><span>${x.important ? icon('flag', 15) : ''}${esc(x.title)}</span><small class="${x.date < today() && !x.done ? 'alert' : ''}">${when(x.date)}</small></button></div>`;
  }
  function countTasks(date) {
    return data.tasks.filter((t) => t.date === date && !t.done).length;
  }
  function agendaTasks(date) {
    return tasks()
      .filter((t) => t.date === date)
      .map(taskRow)
      .join('');
  }
  function overviewAgenda() {
    const list = tasks().filter((t) => !t.done);
    const controls = showTasks
      ? action('new-task', 'plus', 'Créer une tâche') + action('tasks', 'arrow-up-right', 'Toutes mes tâches')
      : tool('new-event', 'plus', 'Ajouter un rendez-vous') + jump('Agenda');
    return `<div class="tileHead"><h2><button data-life="schedule" aria-pressed="${!showTasks}">${icon('calendar-days')}Agenda</button></h2>
 <button class="altTab" data-life="priority" aria-pressed="${showTasks}">Tâches${list.length ? ` <b>${list.length}</b>` : ''}</button><div class="end">${controls}</div></div>
 ${showTasks ? `<div class="shortTasks">${list.slice(0, 3).map(taskRow).join('') || '<p class="soft">Toutes tes tâches sont à jour.</p>'}<button class="textAction" data-life="${list.length > 3 ? 'tasks' : 'new-task'}">${list.length > 3 ? 'Voir toutes mes tâches ' + icon('arrow-right', 16) : icon('plus', 17) + ' Nouvelle tâche'}</button></div>` : weekStrip() + `<div id="slots">${agendaPreview()}</div>`}`;
  }
  function refreshAgenda() {
    if ($('slots')) replaceContents('slots', agendaPreview());
  }
  function homeHabits() {
    const n = water.days[today()] || 0;
    const completed = data.habits.filter((h) => h.days.includes(today())).length + Number(n >= water.goal);
    return `${tileHeader('target', 'Habitudes', action('week', 'arrow-up-right', 'Suivre mes habitudes'), `<span class="counter">${completed}/${data.habits.length + 1}</span>`)}
 <div class="habitList">
 <button class="habitLine" data-life="water" aria-label="Hydratation ${gymNumber(n * 0.25)} L · ${n} verres sur ${water.goal}"><span class="sigil" data-mark="droplets">${icon('droplets')}</span><span>Hydratation</span>
 <span class="waterMeter">${gymNumber(n * 0.25)} L</span><span class="seal ${n >= water.goal ? 'full' : ''}">${icon(n >= water.goal ? 'check' : 'plus', 16)}</span></button>
 ${data.habits
   .slice(0, 3)
   .map(
     (h) =>
       `<button class="habitLine" data-life="habit" data-id="${h.id}" aria-pressed="${h.days.includes(today())}"><span class="sigil" data-mark="${h.icon}">${icon(h.icon, 19)}</span><span>${esc(h.title)}</span><span class="seal">${icon('check', 16)}</span></button>`,
   )
   .join('')}
 ${data.habits.length !== 3 ? `<button class="textAction" data-life="${data.habits.length > 3 ? 'week' : 'new-habit'}">${data.habits.length > 3 ? 'Toutes les habitudes' : '+ Nouvelle habitude'}</button>` : ''}</div>`;
  }
  function home() {
    return `<section class="tile today" id="daily">${overviewAgenda()}</section><section class="tile habits" id="habits">${homeHabits()}</section><section class="tile timerTile">${tileHeader('timer', 'Focus', action('timer-open', 'arrow-up-right', 'Ouvrir Focus'))}${timerFace()}</section>`;
  }
  function refreshLocal() {
    if (state.tab === 'Accueil') {
      replaceContents('daily', overviewAgenda());
      replaceContents('habits', homeHabits());
    } else if (['Carnet', 'Agenda', 'Multimédia'].includes(state.tab)) render();
  }
  function taskEditor(task, quick = false) {
    const x = task || { title: '', date: today() };
    const from = quick ? $('quickTitle').value.trim() : '';
    const parsed = quick ? parseTraining(from) : null;
    if (quick) {
      x.date = parsed.date;
      x.title =
        from
          .replace(
            /\b(?:après[ -]demain|demain|aujourd['’]hui|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/gi,
            '',
          )
          .replace(/(?:à\s*)?\b([01]?\d|2[0-3])(?:h|:)(?:[0-5]\d)?\b/i, '')
          .replace(/\s+/g, ' ')
          .trim() || from;
    }
    const sport =
      quick &&
      parsed.type &&
      !/\bcourses\b/i.test(from) &&
      /\b(?:sport|s[ée]ance|dos|biceps|jambes|push|pull|pectoraux|footing|abdos|running|jogging|v[ée]lo|course (?:à|a) pied)\b/i.test(
        from,
      );
    const appointment = quick && !sport && /\b\d{1,2}(h|:)\d{0,2}\b/i.test(from);
    modal(
      task ? 'Modifier la tâche' : 'Nouvelle entrée',
      `<form id="taskForm" class="stack">
 ${quick ? `<label>Ajouter à<select id="entryKind"><option value="task">Mes tâches</option><option value="event" ${appointment ? 'selected' : ''}>Mon agenda</option><option value="sport" ${sport ? 'selected' : ''}>Mon programme sportif</option></select></label>` : ''}
 <label>Intitulé<input id="todoLabel" autofocus maxlength="100" required value="${esc(x.title)}" placeholder="Préparer le cours de natation"></label>
 <label>Date<input type="date" id="todoDate" required value="${x.date}"></label>
 <label class="motion" id="todoOption"><input id="important" type="checkbox" ${x.important ? 'checked' : ''}> Prioritaire</label>
 <div class="row"><button id="submitTask" class="btn primary">Enregistrer</button>${task ? action('tomorrow', 'calendar-clock', 'Reporter à demain') + action('remove-task', 'trash-2', 'Supprimer la tâche', x.id) : ''}</div></form>`,
    );
    const kind = $('entryKind');
    if (kind) {
      const choose = () => {
        $('todoOption').hidden = kind.value !== 'task';
        $('submitTask').textContent = kind.value === 'task' ? 'Enregistrer' : 'Choisir les horaires';
      };
      kind.onchange = choose;
      choose();
    }
    const delay = $('taskForm').querySelector('[data-life=tomorrow]');
    if (delay)
      delay.onclick = () => {
        $('todoDate').value = sportShift(today(), 1);
      };
    $('taskForm').onsubmit = (e) => {
      e.preventDefault();
      const title = $('todoLabel').value.trim(),
        date = $('todoDate').value;
      if (!title || !isDay(date)) return;
      if (kind?.value === 'event') {
        if (appointmentDraft && !confirm('Remplacer le brouillon de rendez-vous en cours ?')) return;
        appointmentDraft = { title, date, start: parsed.start, end: parsed.end, place: '' };
        openAgenda(date);
        $('eventStart').focus();
        $('eventStart').scrollIntoView({ block: 'center' });
      } else if (kind?.value === 'sport') {
        closeModal();
        navigate('Sport');
        editPlan({ ...parsed, date, type: parseTraining(title).type });
      } else {
        if (
          !update('tasks', {
            id: x.id || uid(),
            title,
            date,
            important: $('important').checked,
            done: x.done || null,
          })
        )
          return;
        showTasks = true;
        if (!task) taskFilter = 'pending';
        closeModal();
        refreshLocal();
        toast('Tâche enregistrée · ' + when(date));
      }
      if (quick) $('quickTitle').value = '';
    };
  }
  function taskPage() {
    const groups = { pending: 'À faire', day: 'Pour aujourd’hui', done: 'Terminées' };
    const matches = tasks().filter((t) =>
      taskFilter === 'done' ? t.done : !t.done && (taskFilter !== 'day' || t.date <= today()),
    );
    if (taskFilter === 'done') matches.sort((a, b) => b.done.localeCompare(a.done));
    return (
      card(
        'Mes tâches',
        `<div class="row options">${Object.entries(groups)
          .map(
            ([k, name]) =>
              `<button class="btn" data-life="filter-tasks" data-id="${k}" aria-pressed="${taskFilter === k}">${name}</button>`,
          )
          .join('')}</div>
 <div class="taskList">${matches.map(taskRow).join('') || '<p class="soft">Aucune tâche dans cette liste.</p>'}</div>
 <button data-life="new-task" class="btn primary">${icon('plus', 18)} Ajouter une tâche</button>`,
        true,
      ) +
      card(
        'Pour avancer',
        `<p class="soft">Choisis un créneau pour ta prochaine priorité.</p>${[
          ['timer-open', 'timer', 'Lancer une session Focus'],
          ['lesson', 'graduation-cap', 'Préparer le prochain cours EPS'],
          ['training', 'dumbbell', 'Planifier une séance'],
        ]
          .map(
            ([key, symbol, title]) =>
              `<button class="command" data-life="${key}">${icon(symbol)}${title}${icon('chevron-right')}</button>`,
          )
          .join('')}`,
        true,
      )
    );
  }
  function habitEditor(h) {
    modal(
      h ? 'Modifier l’habitude' : 'Nouvelle habitude',
      `<form id="habitForm" class="stack">
 <label>Habitude<input id="habitName" required maxlength="54" autofocus value="${esc(h?.title)}" placeholder="Marcher 20 minutes"></label>
 <label>Symbole<select id="habitIcon">${Object.entries(marks)
   .map(([v, name]) => `<option value="${v}" ${h?.icon === v ? 'selected' : ''}>${name}</option>`)
   .join('')}</select></label>
 <label>Objectif par semaine<select id="habitGoal">${Array.from({ length: 7 }, (_, i) => `<option value="${i + 1}" ${i + 1 === (h?.goal || 7) ? 'selected' : ''}>${i + 1} jour${i ? 's' : ''}</option>`).join('')}</select></label>
 <label class="motion"><input type="checkbox" id="pinHabit"> Placer en premier sur l’accueil</label>
 <div class="row"><button class="btn primary">Enregistrer</button>${h ? action('remove-habit', 'trash-2', 'Supprimer l’habitude', h.id) : ''}</div></form>`,
    );
    $('habitForm').onsubmit = (e) => {
      e.preventDefault();
      const title = $('habitName').value.trim();
      const record = {
        id: h?.id || uid(),
        days: h?.days || [],
        title,
        icon: $('habitIcon').value,
        goal: +$('habitGoal').value,
      };
      if (!title) return;
      if ($('pinHabit').checked) {
        if (!save({ habits: [record, ...data.habits.filter((other) => other.id !== record.id)] })) return;
      } else if (!update('habits', record)) return;
      closeModal();
      refreshLocal();
    };
  }
  function scoreRing(current, target) {
    const n = Math.floor((current * 100) / target);
    return `<span class="scoreRing"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" pathLength="100"/><circle cx="50" cy="50" r="44" pathLength="100" style="--score:${n}"/></svg><b>${n}%</b></span>`;
  }
  function goalPage() {
    const list = data.goals
      .map((g) => {
        const done = g.current === g.target;
        return `<section class="card wide goal"><div class="weekHead"><h2>${esc(g.title)}</h2>${action('edit-goal', 'pencil', 'Modifier l’objectif', g.id)}</div>
 <div class="goalDetails">${scoreRing(g.current, g.target)}
 <div><strong>${g.current} / ${g.target} ${esc(g.unit)}</strong>
 <p class="${done ? 'ok' : g.deadline && g.deadline < today() ? 'alert' : 'soft'}">${done ? 'Objectif atteint' : g.deadline ? 'Échéance le ' + dayFromKey(g.deadline).toLocaleDateString('fr-FR') : 'Sans échéance'}</p>
 <div class="row"><button class="btn" aria-label="Retirer une unité" data-life="subtract" data-id="${g.id}" ${g.current ? '' : 'disabled'}>${icon('minus', 18)}</button>
 <button class="btn primary" aria-label="Ajouter une unité" data-life="add" data-id="${g.id}" ${done ? 'disabled' : ''}>${icon('plus', 18)}</button></div></div></div></section>`;
      })
      .join('');
    return `<section class="card fullPanel"><div class="weekHead"><h2>Mes objectifs</h2><button class="btn primary" data-life="new-goal">${icon('plus', 18)} Nouvel objectif</button></div>
 ${list ? '' : '<p class="soft">Définis ce que tu veux accomplir, par exemple préparer 6 fiches EPS. Ajuste ensuite ta progression à ton rythme.</p>'}</section>${list}`;
  }
  function goalEditor(g) {
    modal(
      g ? 'Modifier l’objectif' : 'Nouvel objectif',
      `<form id="goalForm" class="stack">
 <label>Objectif<input id="goalTitle" required maxlength="100" value="${esc(g?.title)}" placeholder="Préparer le cycle de natation"></label>
 <label>Unité<input id="unit" maxlength="28" required value="${esc(g?.unit)}" placeholder="fiches EPS"></label>
 <label>Cible<input id="target" type="number" min="1" max="999999" required value="${g?.target || ''}" placeholder="6"></label>
 <label>Déjà réalisé<input id="current" type="number" min="0" required value="${g?.current || 0}"></label>
 <label>Échéance (facultatif)<input type="date" id="deadline" value="${g?.deadline || ''}"></label>
 <div class="row"><button class="btn primary">Enregistrer</button>${g ? action('remove-goal', 'trash-2', 'Supprimer l’objectif', g.id) : ''}</div></form>`,
    );
    const max = () => {
      $('current').max = $('target').value;
    };
    $('target').oninput = max;
    max();
    $('goalForm').onsubmit = (e) => {
      e.preventDefault();
      const title = $('goalTitle').value.trim(),
        unit = $('unit').value.trim();
      if (
        !title ||
        !unit ||
        !update('goals', {
          id: g?.id || uid(),
          title,
          unit,
          current: +$('current').value,
          target: +$('target').value,
          deadline: $('deadline').value,
        })
      )
        return;
      closeModal();
      render();
    };
  }
  function weekPage() {
    const week = weekOf(sportShift(today(), offset * 7));
    const sum = (fn) => week.reduce((s, d) => s + fn(d), 0);
    const minutes = (d) => data.sessions.filter((r) => r.date === d).reduce((s, r) => s + r.minutes, 0);
    const tasksDone = sum((d) => data.tasks.filter((t) => t.done === d).length);
    const total = sum((d) => data.habits.filter((h) => h.days.includes(d)).length);
    const waterDone = sum((d) => Number((water.days[d] || 0) >= water.goal));
    const trained = new Set([...gymEntries, ...completed, ...(health?.workouts || [])].map((r) => r.date));
    const workouts = sum((d) => Number(trained.has(d) && d <= today()));
    const progress = data.habits.reduce(
      (n, h) =>
        n +
        Math.min(
          h.goal,
          sum((d) => Number(h.days.includes(d))),
        ),
      waterDone,
    );
    const target = data.habits.reduce((n, h) => n + h.goal, 7);
    const header = `<div class="weekHead"><h2>${sportLabel(week[0])} – ${sportLabel(week[6])} ${week[6].slice(0, 4)}</h2>
 <div class="row">${action('prev', 'chevron-left', 'Semaine précédente')}<button class="btn" data-life="now">Aujourd’hui</button>${action('next', 'chevron-right', 'Semaine suivante')}</div></div>`;
    return `<section class="card fullPanel">${header}
 <div class="metrics"><button data-life="overview" class="weekScore" title="Progression des habitudes">${scoreRing(progress, target)}Habitudes</button>${[
   ['timer-open', 'timer', sum(minutes) + ' min', 'Focus'],
   ['finished', 'list-checks', tasksDone, 'Tâches terminées'],
   ['journal', 'notebook-pen', sum((d) => Number(!!data.notes[d]?.trim())) + ' / 7', 'Jours écrits'],
   ['workouts', 'dumbbell', workouts + ' / 7', 'Jours de sport'],
 ]
   .map(
     ([key, sym, n, label]) =>
       `<button data-life="${key}">${icon(sym)}<strong>${n}</strong>${label}</button>`,
   )
   .join('')}</div></section>
 <section class="card fullPanel" id="weekHabits"><div class="weekHead"><h2>Mes habitudes</h2><button class="btn" data-life="new-habit">${icon('plus', 17)} Ajouter</button></div>
 <div class="tracker"><div class="trackTitle">${total + waterDone} validation${total + waterDone === 1 ? '' : 's'}</div>${week.map((d) => `<div class="dayTitle ${d === today() ? 'isNow' : ''}">${dayName(d, 'narrow')}<b>${+d.slice(8)}</b></div>`).join('')}
 ${[
   { icon: 'droplets', title: 'Hydratation', goal: 7, days: week.filter((d) => water.days[d] >= water.goal) },
   ...data.habits,
 ]
   .map((h) => {
     const count = sum((d) => Number(h.days.includes(d)));
     return `<button class="trackTitle" data-life="${h.id ? 'edit-habit' : 'water'}" data-id="${h.id || ''}"><span class="sigil" data-mark="${h.icon}">${icon(h.icon, 18)}</span><span>${esc(h.title)}<small>${count} / ${h.goal} j ${count >= h.goal ? '✓' : ''}</small></span>${icon('pencil', 14)}</button>
 ${week
   .map((d) => {
     const done = h.days.includes(d);
     return `<button class="trackDay" ${d > today() || (!h.id && d !== today()) ? 'disabled' : ''} data-life="${h.id ? 'habit' : 'water'}" data-id="${h.id || ''}" data-day="${d}" aria-label="${esc(h.title)} · ${sportLabel(d)}${!h.id ? ' · ' + (water.days[d] || 0) + ' verres' : ''}" aria-pressed="${done}"><span>${done ? icon('check', 16) : !h.id && water.days[d] ? water.days[d] : '·'}</span></button>`;
   })
   .join('')}`;
   })
   .join(
     '',
   )}</div><p class="sub">Touche une case pour valider la journée ou le nom pour modifier l’habitude. Les trois premières figurent sur l’accueil. L’hydratation reprend les verres enregistrés dans Sport.</p></section>`;
  }
  function entryList() {
    const list = Object.keys(data.notes).sort().reverse();
    return list
      .map(
        (date) =>
          `<button class="entry" data-life="read" data-id="${date}" aria-pressed="${date === journalDay}"><strong>${cap(formatDay(dayFromKey(date)))} ${date.slice(0, 4)}</strong><small>${esc(data.notes[date].slice(0, 130))}</small></button>`,
      )
      .join('');
  }
  function journal() {
    const entries = entryList();
    return `<section class="card wide journalPage"><div class="weekHead"><h2>${cap(formatDay(dayFromKey(journalDay)))}</h2><input type="date" id="journalDate" aria-label="Page du journal" value="${journalDay}" max="${today()}"></div>
 <textarea id="journalText" aria-label="Mon journal" maxlength="12000" placeholder="Quel moment de cette journée veux-tu retenir ?">${esc(data.notes[journalDay] || '')}</textarea>
 <div class="weekHead"><span id="written" class="soft" role="status">Enregistrement automatique sur cet appareil</span>${action('erase', 'trash-2', 'Effacer cette page')}</div></section>
 ${card(
   'Mes pages',
   `<button class="btn" data-life="read" data-id="${today()}">${icon('pen-line', 17)} Écrire aujourd’hui</button>
 <div id="entries">${entries || '<p class="soft">Tes pages s’afficheront ici.</p>'}</div>`,
   true,
 )}`;
  }
  function timerState(minutes) {
    return { minutes, left: minutes * 60000, until: null, title: '' };
  }
  function loadTimer() {
    const t = readJSON(timerKey, null);
    return between(t?.minutes, 1, 180) &&
      between(t.left, 1, t.minutes * 60000) &&
      str(t.title, 100) &&
      (t.until === null || between(t.until, 1, 8640000000000000))
      ? t
      : timerState(25);
  }
  let timer = loadTimer();
  // Une session ouverte dans plusieurs fenêtres reste un seul décompte.
  window.addEventListener('storage', (e) => {
    if (e.key === timerKey) {
      timer = loadTimer();
      drawTimer();
    }
    if (e.key === storageKey) {
      const snapshot = readJSON(storageKey, null);
      if (!valid(snapshot)) return;
      data = { goals: [], ...snapshot };
      document.body.dataset.theme = data.theme;
      if (state.tab === 'Accueil') {
        greet();
        refreshLocal();
      }
      if (state.tab === 'Carnet' && view !== 'journal' && !$('modal').open) render();
    }
  });
  const elapsed = () => timer.until !== null || timer.left !== timer.minutes * 60000;
  function remaining() {
    return timer.until === null ? timer.left : Math.max(0, timer.until - Date.now());
  }
  function faceTime(ms) {
    const sec = Math.ceil(ms / 1000);
    return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  }
  function timerFace() {
    return `<div class="countdown">
 <button class="dial" data-life="timer-open" title="Durée et historique de Focus">
 <svg viewBox="0 0 160 160" aria-hidden="true"><circle cx="80" cy="80" r="73" pathLength="300" class="rail"/><circle cx="80" cy="80" r="73" pathLength="300" class="arc"/><circle cx="80" cy="80" r="63" pathLength="240" class="ticks"/></svg>
 <b id="remaining">${faceTime(remaining())}</b><span id="timerLabel">Concentration</span></button>
 <div class="timerControls">${action('duration', 'settings-2', 'Régler la durée')}<button class="startFocus" data-life="start"></button>${action('reset', 'rotate-ccw', 'Réinitialiser')}</div>
 </div>`;
  }
  function timerPage() {
    const log = data.sessions.slice(-15).reverse();
    return `<section class="card wide focusPanel"><h2>${icon('timer')} Session Focus</h2>${timerFace()}
 <label>Priorité en cours<select id="focusTitle"><option value="">Concentration libre</option>${Array.from(
   new Set([
     timer.title,
     ...tasks()
       .filter((t) => !t.done)
       .map((t) => t.title),
   ]),
 )
   .filter(Boolean)
   .map((s) => `<option ${timer.title === s ? 'selected' : ''} value="${esc(s)}">${esc(s)}</option>`)
   .join('')}</select></label>
 <p class="sub">Le minuteur continue quand tu changes d’espace. Si Jarvis est fermé, la session sera comptée à la réouverture.</p></section>
 ${card('Dernières sessions', log.map((s) => `<div class="sessionLog">${icon('circle-check', 18)}<div>${esc(s.title) || 'Concentration'}<small>${when(s.date)}</small></div><b>${s.minutes} min</b></div>`).join('') || '<p class="soft">Ta première session terminée apparaîtra ici.</p>', true)}`;
  }
  function drawTimer() {
    const ms = remaining(),
      clock = faceTime(ms);
    $('running').hidden = !elapsed() || !!$('remaining');
    if (!$('running').hidden)
      $('running').innerHTML = icon(timer.until ? 'timer' : 'pause', 16) + ' ' + clock;
    if (!$('remaining')) return;
    if ($('remaining').textContent !== clock) $('remaining').textContent = clock;
    const status = timer.until ? 'En cours' : elapsed() ? 'En pause' : 'Concentration';
    if ($('timerLabel').textContent !== status) $('timerLabel').textContent = status;
    const dial = document.querySelector('.dial');
    dial.classList.toggle('longTimer', clock.length > 5);
    dial.style.setProperty('--remaining', 300 * Math.min(1, ms / (timer.minutes * 60000)));
    const start = document.querySelector('[data-life=start]');
    const label = timer.until ? 'Pause' : elapsed() ? 'Reprendre' : 'Démarrer';
    if (start.getAttribute('aria-label') !== label) {
      start.innerHTML = icon(timer.until ? 'pause' : 'play', 16) + label;
      start.setAttribute('aria-label', label);
    }
  }
  function setTimer(next) {
    if (!persist(timerKey, next)) return false;
    timer = next;
    drawTimer();
    return true;
  }
  function resetTimer(minutes) {
    if (elapsed() && !confirm('Abandonner la session en cours ?')) return;
    if (setTimer({ ...timerState(minutes), title: timer.title })) closeModal();
  }
  function chooseMinutes() {
    modal(
      'Durée de la session',
      `<form id="minutesForm" class="stack"><div class="row options">${[5, 15, 25, 45, 60].map((n) => `<button type="button" class="btn" data-life="preset" data-id="${n}" aria-pressed="${n === timer.minutes}">${n} min</button>`).join('')}</div>
 <label>Durée en minutes<input id="customMinutes" type="number" min="1" max="180" required value="${timer.minutes}"></label>
 <button class="btn primary">Appliquer</button></form>`,
    );
    $('minutesForm').onsubmit = (e) => {
      e.preventDefault();
      resetTimer(+$('customMinutes').value);
    };
  }
  function tick(now) {
    const date = today();
    if (lastDay !== date) {
      lastDay = date;
      if (state.tab === 'Accueil' || (state.tab === 'Carnet' && view !== 'journal')) refreshLocal();
    }
    if (now.getHours() !== lastHour) {
      greet();
      lastHour = now.getHours();
    }
    if (timer.until && timer.until <= now.getTime()) {
      const saved = loadTimer();
      if (saved.until !== timer.until) {
        timer = saved;
        drawTimer();
        return;
      }
      const latest = readJSON(storageKey, null);
      if (valid(latest)) data = { goals: [], ...latest };
      const finished = {
        minutes: timer.minutes,
        date: localDayKey(new Date(timer.until)),
        title: timer.title,
      };
      if (save({ sessions: [...data.sessions, finished] }) && setTimer(timerState(timer.minutes))) {
        if (state.tab === 'Carnet' && (view === 'timer' || view === 'week')) render();
        toast('Session terminée · ' + finished.minutes + ' min de concentration');
      }
    }
    drawTimer();
  }
  function page() {
    return (
      `<div class="notebookNav">${Object.entries(sections)
        .map(
          ([id, [mark, title]]) =>
            `<button data-life="section" data-id="${id}" aria-pressed="${id === view}">${icon(mark, 18)}${title}</button>`,
        )
        .join('')}</div>` +
      { week: weekPage, tasks: taskPage, goals: goalPage, journal, timer: timerPage }[view]()
    );
  }
  function library() {
    const books = data.books
      .map((b, i) => {
        const n = Math.floor((b.page / b.pages) * 100);
        return `<button data-life="edit-book" data-id="${b.id}" class="book">
 <span class="cover tone${i % 4}">${icon('mountain', 48)}<strong>${esc(b.title)}</strong><small>${esc(b.author)}</small></span>
 <span class="readBar"><i style="width:${n}%"></i></span>
 <span>${n === 100 ? 'Terminé' : n + ' %'}<small>${b.page} / ${b.pages} p.</small></span></button>`;
      })
      .join('');
    return `<section class="card fullPanel"><div class="weekHead"><h2>${icon('book-open')} Mes lectures</h2><button class="btn" data-life="new-book">${icon('plus', 18)} Ajouter un livre</button></div>
 ${books ? `<div class="books">${books}</div>` : '<p class="soft">Garde ta page et retrouve tes lectures en cours.</p>'}</section>`;
  }
  function bookEditor(b) {
    modal(
      b ? 'Ma lecture' : 'Nouveau livre',
      `<form id="bookForm" class="stack">
 <label>Titre<input id="bookName" autofocus required maxlength="100" value="${esc(b?.title)}"></label>
 <label>Auteur (facultatif)<input id="author" maxlength="80" value="${esc(b?.author)}"></label>
 <label>Nombre de pages<input type="number" id="pages" min="1" max="99999" required value="${b?.pages || ''}"></label>
 <label>Page actuelle<input type="number" id="bookPage" min="0" required value="${b?.page || 0}"></label>
 <div class="row"><button class="btn primary">Enregistrer</button>${b ? action('remove-book', 'trash-2', 'Supprimer le livre', b.id) : ''}</div></form>`,
    );
    const max = () => {
      $('bookPage').max = $('pages').value;
    };
    $('pages').oninput = max;
    max();
    $('bookForm').onsubmit = (e) => {
      e.preventDefault();
      const title = $('bookName').value.trim();
      if (
        !title ||
        !update('books', {
          id: b?.id || uid(),
          title,
          author: $('author').value.trim(),
          page: +$('bookPage').value,
          pages: +$('pages').value,
        })
      )
        return;
      closeModal();
      render();
    };
  }
  function mount() {
    if (state.tab === 'Accueil') greet();
    drawTimer();
  }
  function remove(area, id, label) {
    if (confirm('Supprimer ' + label + ' et son suivi ?') && update(area, { id }, true)) {
      closeModal();
      refreshLocal();
    }
  }
  function toggleHabit(id, day) {
    const h = data.habits.find((r) => r.id === id);
    if (!h || !isDay(day) || day > today()) return;
    const days = h.days.includes(day) ? h.days.filter((v) => v !== day) : [...h.days, day];
    if (update('habits', { ...h, days })) {
      refreshLocal();
      if (days.includes(day) && weekOf(day).filter((d) => days.includes(d)).length === h.goal)
        toast('Objectif atteint · ' + h.title);
    }
  }
  document.addEventListener('submit', (e) => {
    if (e.target.id === 'quick') {
      e.preventDefault();
      if ($('quickTitle').value.trim()) taskEditor(null, true);
      else $('quickTitle').focus();
    }
    if (e.target.id === 'personal') {
      e.preventDefault();
      if (save({ name: $('greetName').value.trim() })) {
        greet();
        toast('Prénom enregistré.');
      }
    }
  });
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'journalText') return;
    const notes = { ...data.notes, [journalDay]: e.target.value };
    if (!e.target.value) delete notes[journalDay];
    const ok = save({ notes });
    $('written').textContent = ok ? 'Enregistré sur cet appareil' : 'Échec de l’enregistrement';
    if (ok) {
      $('entries').innerHTML = entryList() || '<p class="soft">Tes pages s’afficheront ici.</p>';
    }
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'journalDate' && isDay(e.target.value) && e.target.value <= today()) {
      journalDay = e.target.value;
      render();
    }
    if (e.target.id === 'focusTitle') setTimer({ ...timer, title: e.target.value });
  });
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-life]');
    if (!btn) return;
    const { life: key, id, day } = btn.dataset;
    const task = data.tasks.find((t) => t.id === id);
    switch (key) {
      case 'theme':
        if (save({ theme: id })) {
          document.body.dataset.theme = id;
          for (const el of document.querySelectorAll('.scenes button'))
            el.setAttribute('aria-pressed', el === btn);
        }
        break;
      case 'section':
        view = id;
        render();
        break;
      case 'schedule':
      case 'priority':
        showTasks = key === 'priority';
        replaceContents('daily', overviewAgenda());
        break;
      case 'week':
        offset = 0;
        open('week');
        break;
      case 'prev':
      case 'next':
      case 'now':
        offset = key === 'now' ? 0 : offset + (key === 'next' ? 1 : -1);
        render();
        break;
      case 'overview':
        $('weekHabits').scrollIntoView({ block: 'nearest' });
        break;
      case 'new-goal':
        goalEditor();
        break;
      case 'edit-goal':
        goalEditor(data.goals.find((g) => g.id === id));
        break;
      case 'remove-goal':
        remove('goals', id, 'cet objectif');
        break;
      case 'add':
      case 'subtract': {
        const goal = data.goals.find((g) => g.id === id);
        const current = goal.current + (key === 'add' ? 1 : -1);
        if (update('goals', { ...goal, current })) {
          render();
          if (current === goal.target) toast('Objectif atteint · ' + goal.title);
        }
        break;
      }
      case 'workouts':
        navigate('Sport');
        break;
      case 'finished':
      case 'tasks':
        taskFilter = key === 'finished' ? 'done' : 'pending';
        open('tasks');
        break;
      case 'new-task':
        taskEditor();
        break;
      case 'edit-task':
        taskEditor(task);
        break;
      case 'check-task':
        if (task && update('tasks', { ...task, done: task.done ? null : today() })) {
          refreshLocal();
          toast(task.done ? 'Tâche rouverte.' : 'Tâche terminée.');
        }
        break;
      case 'filter-tasks':
        taskFilter = id;
        render();
        break;
      case 'remove-task':
        remove('tasks', id, 'cette tâche');
        break;
      case 'training':
        navigate('Sport');
        editPlan(parseTraining(''));
        break;
      case 'lesson':
        openEPS();
        break;
      case 'journal':
        open('journal');
        break;
      case 'read':
        journalDay = id;
        render();
        $('journalText').focus({ preventScroll: true });
        $('journalText').scrollIntoView({ block: 'nearest' });
        break;
      case 'erase':
        if (confirm('Effacer la page du ' + formatDay(dayFromKey(journalDay)) + ' ?')) {
          const notes = { ...data.notes };
          delete notes[journalDay];
          if (save({ notes })) render();
        }
        break;
      case 'water':
        modal('Hydratation', `<div id="waterTracker">${waterContent()}</div>`);
        break;
      case 'habit':
        toggleHabit(id, day || today());
        break;
      case 'edit-habit':
        habitEditor(data.habits.find((r) => r.id === id));
        break;
      case 'new-habit':
        habitEditor();
        break;
      case 'remove-habit':
        remove('habits', id, 'cette habitude');
        break;
      case 'timer-open':
        if (state.tab === 'Carnet' && view === 'timer') chooseMinutes();
        else open('timer');
        break;
      case 'start':
        if (timer.until && remaining() === 0) {
          tick(new Date());
          break;
        }
        setTimer(
          timer.until
            ? { ...timer, until: null, left: remaining() }
            : { ...timer, until: Date.now() + timer.left },
        );
        break;
      case 'reset':
        resetTimer(timer.minutes);
        break;
      case 'duration':
        chooseMinutes();
        break;
      case 'preset':
        resetTimer(+id);
        break;
      case 'edit-book':
        bookEditor(data.books.find((b) => b.id === id));
        break;
      case 'new-book':
        bookEditor();
        break;
      case 'remove-book':
        remove('books', id, 'ce livre');
        break;
    }
  });
  const commands = [
    ['Ajouter une tâche', 'list-checks', () => taskEditor()],
    ['Suivre mes habitudes', 'target', () => open('week')],
    ['Écrire dans le journal', 'notebook-pen', () => open('journal')],
    ['Mes objectifs', 'flag', () => open('goals')],
    ['Minuteur Focus', 'timer', () => open('timer')],
    ['Mes lectures', 'book-open', () => navigate('Multimédia')],
  ];
  return {
    init,
    mount,
    page,
    home,
    appearance,
    library,
    tick,
    countTasks,
    agendaTasks,
    refreshAgenda,
    refreshLocal,
    commands,
    valid,
    storageKey,
    exportData: () => data,
  };
})();
