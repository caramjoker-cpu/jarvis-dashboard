'use strict';
// Les noms, dates et notes ne quittent pas ce navigateur. Un rendez-vous prévu
// ne devient jamais un échange confirmé sans intervention de l'utilisateur.
const people = (() => {
  const storageKey = 'jarvisProchesV1';
  const kinds = {
    call: ['Appel', 'phone'],
    text: ['Message', 'message-circle'],
    visit: ['Rencontre', 'coffee'],
  };
  const periods = {
    0: 'Aucun rappel',
    7: 'Tous les 7 jours',
    14: 'Tous les 14 jours',
    30: 'Tous les 30 jours',
    90: 'Tous les 90 jours',
  };
  const byName = (a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
  const validId = (id) => typeof id === 'string' && /^[a-zA-Z0-9-]{1,90}$/.test(id);
  const text = (value, n) => typeof value === 'string' && value.length <= n;
  const isDay = (date) => typeof date === 'string' && Number.isFinite(dayFromKey(date).getTime());
  const unique = (rows) => new Set(rows.map((r) => r.id)).size === rows.length;
  const makeId = () => crypto.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2);
  function valid(list) {
    return (
      Array.isArray(list) &&
      list.length <= 500 &&
      list.every(
        (p) =>
          p &&
          validId(p.id) &&
          text(p.name, 80) &&
          !!p.name.trim() &&
          text(p.note, 2000) &&
          isDay(p.created) &&
          Number.isInteger(p.every) &&
          Object.hasOwn(periods, p.every) &&
          (p.birthday === '' || (text(p.birthday, 5) && isDay('2000-' + p.birthday))) &&
          Array.isArray(p.log) &&
          p.log.every(
            (x) =>
              x &&
              validId(x.id) &&
              isDay(x.date) &&
              text(x.note, 1000) &&
              typeof x.kind === 'string' &&
              Object.hasOwn(kinds, x.kind),
          ) &&
          unique(p.log),
      ) &&
      unique(list)
    );
  }
  let list = readJSON(storageKey, []);
  if (!valid(list)) list = [];
  let day = gymDate(),
    onlyDue = false,
    query = '';
  const get = (id) => list.find((p) => p.id === id);
  const history = (p) => [...p.log].sort((a, b) => b.date.localeCompare(a.date));
  function reminder(p) {
    if (!p.every) return '';
    const last = p.log.reduce((date, x) => (x.date > date ? x.date : date), '');
    return sportShift(last || p.created, p.every);
  }
  const due = (p) => p.every > 0 && reminder(p) <= day;
  const birthday = (p, year) => {
    const date = year + '-' + p.birthday;
    return p.birthday === '02-29' && !isDay(date) ? year + '-02-28' : date;
  };
  const ofName = (name) => (/^[aeiouyàâäéèêëîïôöœùûü]/i.test(name) ? 'd’' : 'de ') + name;
  function nextBirthday(p) {
    if (!p.birthday) return '';
    const year = +day.slice(0, 4);
    const date = birthday(p, year);
    return date >= day ? date : birthday(p, year + 1);
  }
  function when(date) {
    if (date === day) return 'Aujourd’hui';
    if (date === sportShift(day, 1)) return 'Demain';
    if (date === sportShift(day, -1)) return 'Hier';
    if (date < day) {
      // Différence entre dates civiles, sans incidence du changement d’heure.
      const distance = (Date.parse(day) - Date.parse(date)) / 86400000;
      if (distance < 31) return 'Il y a ' + distance + ' jours';
    }
    return dayFromKey(date).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
      ...(day.slice(0, 4) === date.slice(0, 4) ? {} : { year: 'numeric' }),
    });
  }
  function commit(next) {
    if (!valid(next) || !persist(storageKey, next)) return false;
    list = next;
    if (!list.some(due)) onlyDue = false;
    closeModal();
    if (state.tab === 'Proches') render();
    else if (state.tab === 'Agenda' && !courseOpen) render();
    else {
      mount();
      dailyProgress.refresh();
    }
    return true;
  }
  const update = (p) => commit(list.map((x) => (x.id === p.id ? p : x)));
  function mount() {
    const badges = list.filter((p) => nextBirthday(p) === day);
    const dueCount = list.filter(due).length;
    const hint = $('peopleToday');
    hint.onclick = () => {
      onlyDue = false;
      query = '';
    };
    hint.hidden = !(badges.length || dueCount);
    const names =
      badges.length > 1
        ? badges.length + ' anniversaires'
        : badges.length
          ? 'Anniversaire ' + ofName(badges[0].name)
          : '';
    const label = [
      names,
      dueCount ? dueCount + (dueCount > 1 ? ' proches à contacter' : ' proche à contacter') : '',
    ]
      .filter(Boolean)
      .join(' · ');
    hint.innerHTML = label
      ? icon(badges.length ? 'cake' : 'users-round', 17) +
        '<span>' +
        esc(label) +
        '</span>' +
        icon('chevron-right', 15)
      : '';
  }
  function rollover(now) {
    if (day === localDayKey(now)) return;
    day = localDayKey(now);
    if (state.tab === 'Proches' && list.length) render();
    else if (state.tab === 'Agenda' && !courseOpen && !appointmentDraft) render();
    else mount();
  }
  function eventPerson(id) {
    const p = get(id);
    return p
      ? `<button class="eventPerson" data-person="view" data-id="${p.id}">${icon('users-round', 14)} ${esc(p.name)}</button>`
      : '';
  }
  function agendaField(selected) {
    return list.length
      ? `<label class="planFull">Proche (facultatif)<select id="eventPerson">
      <option value="">Aucun</option>${[...list]
        .sort(byName)
        .map((p) => `<option value="${p.id}" ${selected === p.id ? 'selected' : ''}>${esc(p.name)}</option>`)
        .join('')}</select></label>`
      : '';
  }
  function reminders(date) {
    const notes = [];
    for (const p of list) {
      if (p.birthday && birthday(p, date.slice(0, 4)) === date) notes.push([p, 'cake', 'Anniversaire ']);
      else if (date >= day && (reminder(p) === date || (date === day && due(p))))
        notes.push([p, 'users-round', 'Prendre des nouvelles ']);
    }
    return notes;
  }
  function agendaItems(date) {
    return reminders(date)
      .map(
        ([p, mark, title]) =>
          `<button class="personReminder" data-person="view" data-id="${p.id}">${icon(mark, 18)}<span>${esc(title + ofName(p.name))}</span>${icon('chevron-right', 16)}</button>`,
      )
      .join('');
  }
  function initials(p) {
    const parts = p.name.split(/\s+/);
    const value = Array.from(parts[0])[0] + (parts.length > 1 ? Array.from(parts.at(-1))[0] : '');
    return `<span class="monogram" aria-hidden="true">${esc(value.toLocaleUpperCase('fr'))}</span>`;
  }
  function personRow(p) {
    const last = history(p)[0];
    const label = last
      ? kinds[last.kind][0] + ' · ' + when(last.date).toLocaleLowerCase('fr')
      : 'Aucun échange noté';
    const today = nextBirthday(p) === day;
    return `<div class="personRow">
      <button data-person="view" data-id="${p.id}" class="personView">
        ${initials(p)}<span class="personName"><strong>${esc(p.name)}</strong><small>${esc(label)}</small>
        ${today || due(p) ? `<span class="personDue">${today ? 'Anniversaire aujourd’hui' : 'À contacter'}</span>` : ''}</span></button>
      <button class="btn" data-person="log" data-id="${p.id}" aria-label="Noter un échange avec ${esc(p.name)}">${icon('plus', 17)}<span>Échange</span></button></div>`;
  }
  function results() {
    const plain = (s) =>
      s
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .trim();
    return (
      list
        .filter((p) => (!onlyDue || due(p)) && plain(p.name).includes(plain(query)))
        .sort(
          (a, b) =>
            Number(due(b)) - Number(due(a)) ||
            Number(nextBirthday(b) === day) - Number(nextBirthday(a) === day) ||
            byName(a, b),
        )
        .map(personRow)
        .join('') ||
      (onlyDue && !query
        ? '<p class="soft">Aucun rappel en attente.</p>'
        : '<p class="soft">Aucun proche ne correspond à ta recherche.</p>')
    );
  }
  function upcoming(group, inDetails = false) {
    const upcoming = [];
    for (const p of group) {
      if (p.birthday)
        upcoming.push({ p, date: nextBirthday(p), title: 'Anniversaire ' + ofName(p.name), mark: 'cake' });
      const date = reminder(p);
      if (date > day && date !== nextBirthday(p))
        upcoming.push({ p, date, title: 'Recontacter ' + p.name, mark: 'bell' });
    }
    for (const e of personalEvents) {
      const p = group.find((x) => x.id === e.personId);
      if (p && eventEnds(e) > new Date()) {
        const title = e.title.toLocaleLowerCase('fr').includes(p.name.toLocaleLowerCase('fr'))
          ? e.title
          : e.title + ' · ' + p.name;
        upcoming.push({ p, date: e.date, title, start: e.start, mark: 'calendar-days' });
      }
    }
    const rows = upcoming
      .sort((a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || ''))
      .map(
        ({
          p,
          date,
          title,
          start,
          mark,
        }) => `<button class="personDate" ${start || inDetails ? `data-person="day" data-date="${date}"` : `data-person="view" data-id="${p.id}"`}>
        ${icon(mark, 19)}<span><small>${esc(when(date))}${start ? ' · ' + esc(start) : ''}</small><strong>${esc(title)}</strong></span>${icon('chevron-right', 16)}</button>`,
      );
    return (
      rows.slice(0, 5).join('') +
      (rows.length > 5
        ? `<details><summary>Voir les autres dates (${rows.length - 5})</summary>${rows.slice(5).join('')}</details>`
        : '')
    );
  }
  function page() {
    if (!list.length)
      return `<section class="peopleIntro fullPanel card">
      <div><div class="introMark">${icon('users-round', 32)}</div>
      <h2>Avec qui veux-tu garder le contact ?</h2>
      <p class="soft">Note un appel, un message ou un moment passé ensemble. Jarvis te rappellera quand reprendre des nouvelles.</p>
      <p class="sub">${icon('calendar-days', 17)} Les anniversaires s’affichent dans ton agenda.</p></div>
      <div><h2>Ajouter un proche</h2>${form()}</div></section>`;
    const n = list.filter(due).length;
    return `<div class="peopleLayout fullPanel"><section class="card">
      <div class="peopleHeading"><h2>Mon cercle</h2><button class="btn primary" data-person="new">${icon('plus', 18)} Ajouter un proche</button></div>
      <div class="peopleTools"><div><button data-person="all" aria-pressed="${!onlyDue}">Tous · ${list.length}</button>
      <button data-person="due" aria-pressed="${onlyDue}">À contacter · ${n}</button></div>
      ${list.length >= 5 ? `<input type="search" id="peopleSearch" aria-label="Rechercher un proche" placeholder="Rechercher…" value="${esc(query)}">` : ''}</div>
      <div id="peopleList">${results()}</div></section>
      <section class="card"><h2>À venir</h2>${upcoming(list) || '<p class="soft">Tes prochains rappels, anniversaires et rendez-vous s’afficheront ici.</p>'}</section></div>`;
  }
  function form(p) {
    return `<form id="personForm" class="stack" autocomplete="off">
      <label>Prénom ou nom<input id="personName" maxlength="80" placeholder="Prénom, surnom…" required value="${esc(p?.name)}"></label>
      <label>Prendre des nouvelles<select id="personPeriod">${Object.entries(periods)
        .map(
          ([n, s]) => `<option value="${n}" ${Number(n) === (p?.every ?? 7) ? 'selected' : ''}>${s}</option>`,
        )
        .join('')}</select></label>
      <label>Anniversaire (facultatif)<input id="personBirthday" placeholder="JJ/MM" maxlength="5" value="${p?.birthday.split('-').reverse().join('/') || ''}"></label>
      <label>Notes (facultatif)<textarea rows="2" id="personNote" maxlength="2000" placeholder="Une idée de cadeau, un sujet à aborder…">${esc(p?.note)}</textarea></label>
      <div class="row"><button class="btn primary">${p ? 'Enregistrer' : 'Ajouter ce proche'}</button>
      ${p ? `<button class="btn danger" type="button" data-person="delete" data-id="${p.id}">Supprimer</button>` : ''}</div>
      <span class="sub">Sur cet appareil uniquement. Les rappels apparaissent dans Jarvis.</span>
    </form>`;
  }
  function editor(p) {
    if (!p && !list.length && state.tab === 'Proches') {
      closeModal();
      $('personName').focus();
      return;
    }
    if (!p && list.length >= 500) return toast('Limite de 500 proches atteinte.');
    modal(p ? 'Modifier la fiche' : 'Ajouter un proche', form(p));
    $('personForm').dataset.id = p?.id || '';
    $('personName').focus();
  }
  function details(p) {
    const next = reminder(p);
    const status = !next
      ? 'Aucun rappel'
      : due(p)
        ? 'À contacter'
        : 'Prochain rappel le ' + formatDay(dayFromKey(next));
    const rows = history(p).map(
      (x) => `<button class="personDate" data-person="log" data-id="${p.id}" data-log="${x.id}">
      ${icon(kinds[x.kind][1], 18)}<span><strong>${kinds[x.kind][0]} · ${esc(when(x.date))}</strong>${x.note ? `<small>${esc(x.note)}</small>` : ''}</span>${icon('pencil', 16)}</button>`,
    );
    modal(
      p.name,
      `<div class="personDetail">
      <div class="peopleHeading"><span class="personDue">${esc(status)}</span>
      <button data-person="edit" data-id="${p.id}" class="btn">${icon('pencil', 16)} Modifier</button></div>
      ${p.note ? `<p class="contactNote">${esc(p.note)}</p>` : ''}
      <div class="row"><button class="btn primary" data-person="log" data-id="${p.id}">${icon('plus', 17)} Noter un échange</button>
      <button class="btn" data-person="plan" data-id="${p.id}">${icon('calendar-plus', 17)} Planifier</button></div>
      ${upcoming([p], true)}
      <h3>Échanges</h3>${rows.join('') || '<p class="soft">Aucun échange enregistré.</p>'}</div>`,
    );
  }
  const contacted = (p, date) => p.log.some((x) => x.date === date);
  function log(p, x) {
    if (!p && !list.length) {
      modal(
        'Mes proches',
        `<div class="stack"><span class="soft">Ajoute un premier proche pour noter vos appels, messages et rencontres.</span>
        <button class="btn primary" data-person="new">${icon('user-round-plus', 18)} Ajouter un proche</button></div>`,
      );
      return;
    }
    const picker = p
      ? ''
      : `<label>Avec qui ?
      <select name="person">${[...list]
        .sort(
          (a, b) =>
            Number(contacted(a, day)) - Number(contacted(b, day)) ||
            Number(due(b)) - Number(due(a)) ||
            byName(a, b),
        )
        .map(
          (item) =>
            `<option value="${item.id}">${esc(item.name)}${contacted(item, day) ? ' · échange aujourd’hui' : ''}</option>`,
        )
        .join('')}</select></label>`;
    modal(
      !p ? 'Noter un échange' : (x ? 'Modifier l’échange avec ' : 'Échange avec ') + p.name,
      `<form id="talkForm" class="stack" autocomplete="off">
      ${picker}
      <div class="talkKinds" role="group" aria-label="Type d’échange">${Object.entries(kinds)
        .map(
          ([k, [name, mark]]) => `<label>
      <input type="radio" name="kind" value="${k}" ${k === (x?.kind || 'call') ? 'checked' : ''}><span>${icon(mark, 19)}${name}</span></label>`,
        )
        .join('')}</div>
      <label>Date<input type="date" name="date" value="${x?.date || day}" max="${day}" required></label>
      <label>Note (facultatif)<textarea rows="3" name="note" maxlength="1000" placeholder="À retenir pour la prochaine fois…">${esc(x?.note)}</textarea></label>
      <div class="row"><button class="btn primary">Enregistrer</button>${x ? '<button type="button" class="btn danger" id="deleteTalk">Supprimer</button>' : ''}${!p ? '<button type="button" class="btn" data-tab="Proches">Mes proches</button>' : ''}</div></form>`,
    );
    const others = (person) => person.log.filter((item) => item.id !== x?.id);
    $('talkForm').onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const entry = {
        id: x?.id || makeId(),
        date: f.get('date'),
        kind: f.get('kind'),
        note: f.get('note').trim(),
      };
      if (!isDay(entry.date) || entry.date > gymDate()) return;
      const person = p || get(f.get('person'));
      if (person && update({ ...person, log: [entry, ...others(person)] })) toast('Échange enregistré.');
    };
    if (x)
      $('deleteTalk').onclick = () => {
        if (confirm('Supprimer cet échange ?')) update({ ...p, log: others(p) });
      };
  }
  document.addEventListener('input', (e) => {
    if (e.target.id === 'peopleSearch') {
      query = e.target.value;
      $('peopleList').innerHTML = results();
    }
    if (e.target.closest('#personForm')) e.target.setCustomValidity('');
  });
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'personForm') return;
    e.preventDefault();
    const p = get(e.target.dataset.id);
    const field = $('personBirthday'),
      name = $('personName').value.trim();
    const bday = field.value.trim();
    const match = /^(\d{1,2})[./-](\d{1,2})$/.exec(bday);
    const birthday = match ? match[2].padStart(2, '0') + '-' + match[1].padStart(2, '0') : '';
    if (!name) {
      $('personName').setCustomValidity('Précise le nom du proche.');
      return $('personName').reportValidity();
    }
    if (bday && !isDay('2000-' + birthday)) {
      field.setCustomValidity('Indique le jour et le mois, par exemple 24/05.');
      return field.reportValidity();
    }
    const next = {
      ...(p || { id: makeId(), created: gymDate(), log: [] }),
      name,
      birthday,
      every: +$('personPeriod').value,
      note: $('personNote').value.trim(),
    };
    onlyDue = false;
    query = '';
    if (p ? update(next) : commit([...list, next])) toast(p ? 'Fiche modifiée.' : 'Proche ajouté.');
  });
  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-person]');
    if (!button) return;
    const { person, id, date } = button.dataset;
    const p = get(id);
    switch (person) {
      case 'all':
      case 'due':
        onlyDue = person === 'due';
        render();
        document.querySelector(`[data-person="${person}"]`)?.focus({ preventScroll: true });
        break;
      case 'new':
        editor();
        break;
      case 'view':
        if (p) details(p);
        break;
      case 'edit':
        editor(p);
        break;
      case 'today':
        log();
        break;
      case 'log':
        log(
          p,
          p.log.find((x) => x.id === button.dataset.log),
        );
        break;
      case 'day':
        openAgenda(date);
        break;
      case 'plan':
        if (appointmentDraft && !confirm('Remplacer la saisie de rendez-vous en cours ?')) return;
        appointmentDraft = {
          title: 'Rendez-vous avec ' + p.name,
          personId: p.id,
          date: sportShift(day, 1),
          start: '12:00',
          end: '13:00',
          place: '',
        };
        openAgenda(appointmentDraft.date);
        $('eventTitle').focus();
        $('eventTitle').select();
        break;
      case 'delete':
        if (confirm('Supprimer cette fiche et son historique ? Les rendez-vous restent dans ton agenda.')) {
          query = '';
          if (commit(list.filter((x) => x.id !== p.id))) toast('Fiche supprimée.');
        }
        break;
    }
  });
  return {
    page,
    mount,
    rollover,
    agendaField,
    eventPerson,
    agendaItems,
    contactedOn: (date) => list.filter((p) => contacted(p, date)).length,
    countOn: (date) => reminders(date).length,
    add: () => editor(),
    valid,
    validId,
    storageKey,
    exportData: () => list,
  };
})();
