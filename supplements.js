'use strict';
// Suivi déclaratif uniquement. Aucun calcul de dose ni échange avec le relais Santé.
const supplements = (() => {
  const storageKey = 'jarvisComplementsV1';
  const labels = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  const forms = {
    pill: 'Gélule',
    'pill-bottle': 'Comprimé',
    'glass-water': 'Poudre',
    milk: 'Boisson',
    droplets: 'Gouttes',
  };
  const presets = [
    ['Créatine', 'glass-water'],
    ['Vitamine D', 'droplets'],
    ['Oméga-3', 'pill'],
    ['Magnésium', 'pill-bottle'],
    ['Protéines', 'milk'],
  ];
  const text = (s, max) => typeof s === 'string' && s.length <= max;
  const normalized = (name) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
  const unique = (a) => new Set(a).size === a.length;
  const isDay = (d) => typeof d === 'string' && Number.isFinite(dayFromKey(d).getTime());
  function valid(list) {
    return (
      Array.isArray(list) &&
      list.length <= 100 &&
      list.every(
        (s) =>
          s &&
          text(s.id, 90) &&
          /^[a-zA-Z0-9-]+$/.test(s.id) &&
          text(s.name, 80) &&
          !!s.name.trim() &&
          text(s.dose, 60) &&
          text(s.form, 20) &&
          Object.hasOwn(forms, s.form) &&
          isDay(s.since) &&
          text(s.time, 5) &&
          (s.time === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(s.time)) &&
          Array.isArray(s.days) &&
          s.days.length > 0 &&
          s.days.length <= 7 &&
          unique(s.days) &&
          s.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) &&
          (s.supply === null || (Number.isSafeInteger(s.supply) && s.supply >= 0 && s.supply <= 1000000)) &&
          Array.isArray(s.taken) &&
          s.taken.every((d) => isDay(d) && d >= s.since) &&
          unique(s.taken),
      ) &&
      unique(list.map((s) => s.id)) &&
      unique(list.map((s) => normalized(s.name)))
    );
  }
  let items = readJSON(storageKey, []);
  if (!valid(items)) items = [];
  let day = gymDate(),
    show = false,
    offset = 0;
  const scheduled = (s, d) => d >= s.since && s.days.includes((dayFromKey(d).getDay() + 6) % 7);
  const onDay = (s, d) => scheduled(s, d) || s.taken.includes(d);
  const ordered = () =>
    [...items].sort(
      (a, b) => (a.time || '24:00').localeCompare(b.time || '24:00') || a.name.localeCompare(b.name, 'fr'),
    );
  const remaining = (s) => (s.supply === null ? null : Math.max(0, s.supply - s.taken.length));
  const stock = (s) =>
    s.supply === null ? '' : `Stock actuel · ${remaining(s)} prise${remaining(s) > 1 ? 's' : ''}`;
  function streak(s) {
    const dates = new Set(s.taken);
    let count = 0;
    for (let d = day; dates.size && d >= s.since && count < dates.size; d = sportShift(d, -1)) {
      if (dates.has(d)) count++;
      else if (d !== day && scheduled(s, d)) break;
    }
    return count;
  }
  function refresh() {
    if ($('suppPanel')) $('suppPanel').innerHTML = panelContent();
    if ($('habits')) life.refreshLocal();
  }
  function rollover(now) {
    const date = localDayKey(now);
    if (day === date) return;
    day = date;
    offset = 0;
    refresh();
    if ($('modal').open && $('suppWeek')) open();
  }
  function save(list) {
    if (!valid(list) || !persist(storageKey, list)) return false;
    items = list;
    refresh();
    return true;
  }
  const link = (action, mark, label) =>
    `<button type="button" class="tool" data-supp="${action}" title="${label}" aria-label="${label}">${icon(mark, 18)}</button>`;
  function progress(rows) {
    return rows.filter((s) => s.taken.includes(day)).length + '/' + rows.length;
  }
  function header(count) {
    const due = items.filter((s) => onDay(s, day));
    const total = count ? `<span class="counter">${count}</span>` : '';
    return `<div class="tileHead routineHead">
      <h2><button data-supp="habits" aria-pressed="${!show}">Habitudes${show ? '' : total}</button></h2>
      <button class="altTab" data-supp="home" aria-pressed="${show}">Compléments${show ? total : due.some((s) => !s.taken.includes(day)) ? '<i role="img" aria-label="Prise prévue" title="Prise prévue"></i>' : ''}</button>
      <div class="end">${show ? link('open', 'arrow-up-right', 'Suivi des compléments alimentaires') : '<button class="tool" data-life="week" aria-label="Suivre mes habitudes">' + icon('arrow-up-right', 19) + '</button>'}</div></div>`;
  }
  function checkButton(s) {
    const on = s.taken.includes(day);
    const low = s.supply !== null && remaining(s) <= 3;
    const sub = [s.time, s.dose, low ? 'Stock · ' + remaining(s) : ''].filter(Boolean).join(' · ');
    return `<button class="habitLine supplementCheck" data-supp="toggle" data-id="${s.id}" data-date="${day}" aria-pressed="${on}">
      <span class="sigil">${icon(s.form, 19)}</span><span><b>${esc(s.name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>
      <span class="seal">${icon('check', 15)}</span></button>`;
  }
  function home() {
    const rows = ordered().filter((s) => onDay(s, day));
    return (
      header(rows.length ? progress(rows) : '') +
      `<div class="habitList supplementRows">
      ${rows.map(checkButton).join('') || `<p class="soft">${items.length ? 'Aucune prise prévue aujourd’hui.' : 'Ajoute tes compléments pour noter tes prises du jour.'}</p>`}
      ${rows.length < 4 ? `<button class="textAction" data-supp="new">${icon('plus', 17)} Ajouter un complément</button>` : ''}</div>`
    );
  }
  function panelContent() {
    const rows = ordered().filter((s) => onDay(s, day));
    return `<div class="suppHeading"><h2>${icon('pill', 20)} Compléments alimentaires</h2>
      <div class="row">${items.length ? `<button class="btn" data-supp="open">Suivi et stock</button>` : ''}
      <button class="btn" data-supp="new">${icon('plus', 17)} Ajouter</button></div></div>
      ${
        rows.length
          ? `<p class="soft">Aujourd’hui · ${progress(rows)}</p><div class="suppGrid">${rows.map(checkButton).join('')}</div>`
          : `<p class="soft">${items.length ? 'Aucune prise prévue aujourd’hui.' : 'Choisis les jours et les heures, puis coche tes prises depuis l’accueil.'}</p>`
      }`;
  }
  function weekRow(s, dates) {
    const run = streak(s);
    const detail = [
      s.time,
      s.dose,
      s.days.length === 7 ? 'Tous les jours' : s.days.map((n) => labels[n]).join(' · '),
    ]
      .filter(Boolean)
      .join(' · ');
    const metric = [stock(s), run ? run + ' prise' + (run === 1 ? '' : 's') + ' de suite' : '']
      .filter(Boolean)
      .join(' · ');
    return `<section class="weekItem"><button class="suppEdit" data-supp="edit" data-id="${s.id}" title="Modifier ${esc(s.name)}">
      <span class="sigil"><span class="accessibleLabel">Modifier </span>${icon(s.form)}</span>
      <span><strong>${esc(s.name)}</strong> <small>${esc(detail)}</small>
      ${metric ? `<small class="stock">${esc(metric)}</small>` : ''}</span>${icon('pencil', 17)}</button>
      <div class="suppDays">${dates
        .map((d, i) => {
          const on = s.taken.includes(d),
            active = onDay(s, d);
          return `<button data-supp="toggle" data-date="${d}" data-id="${s.id}" aria-label="${labels[i]} ${sportLabel(d)} · ${esc(s.name)}${!active ? ' · non prévu' : ''}" aria-pressed="${on}" ${d === day ? 'aria-current="date"' : ''} ${!active || d > day ? 'disabled' : ''}>
          <span>${labels[i]} ${+d.slice(-2)}</span><i>${on ? icon('check', 16) : !active ? '–' : ''}</i></button>`;
        })
        .join('')}</div></section>`;
  }
  function open(keep = false) {
    if (!keep) offset = 0;
    const dates = labels.map((_, i) => sportShift(sportMonday(day), i + offset * 7));
    const first = items.reduce((date, s) => (s.since < date ? s.since : date), day);
    const scrolled = keep ? $('modal').scrollTop : 0;
    modal(
      'Compléments alimentaires',
      `<div id="suppWeek">
      <div class="suppHeading"><button data-supp="prev" class="tool" aria-label="Semaine précédente" ${dates[0] <= first ? 'disabled' : ''}>${icon('chevron-left')}</button>
      <button data-supp="open" class="weekTitle" title="Semaine en cours">${sportLabel(dates[0])} – ${sportLabel(dates[6])} ${dates[6].slice(0, 4)}</button>
      <button data-supp="next" class="tool" aria-label="Semaine suivante" ${offset === 0 ? 'disabled' : ''}>${icon('chevron-right')}</button></div>
      ${
        ordered()
          .map((s) => weekRow(s, dates))
          .join('') || '<p class="soft">Aucun complément enregistré.</p>'
      }
      <button class="btn primary" data-supp="new">${icon('plus', 16)} Ajouter un complément</button>
      <p class="sub">Coche uniquement les prises effectuées. Une nouvelle pression annule la saisie. L’horaire s’affiche dans Jarvis.</p></div>`,
      'suppSheet',
    );
    $('modal').scrollTop = scrolled;
  }
  function toggle(s, date) {
    if (!s || date > gymDate() || !onDay(s, date)) return;
    const on = s.taken.includes(date);
    const taken = on ? s.taken.filter((d) => d !== date) : [...s.taken, date];
    if (!save(items.map((x) => (s.id === x.id ? { ...s, taken } : x)))) return;
    if ($('modal').open && $('suppWeek')) open(true);
    document
      .querySelector(
        `${$('modal').open ? '#suppWeek' : '#cards'} [data-supp="toggle"][data-id="${s.id}"][data-date="${date}"]`,
      )
      ?.focus({ preventScroll: true });
  }
  function edit(s) {
    if (!s && items.length >= 100) return toast('Limite de 100 compléments atteinte.');
    const manager = $('modal').open && !!$('suppWeek');
    const days = s?.days || [0, 1, 2, 3, 4, 5, 6];
    modal(
      s ? 'Modifier le complément' : 'Ajouter un complément',
      `<form id="suppForm" class="stack" autocomplete="off">
      <label>Nom<input maxlength="80" id="suppName" placeholder="Nom du complément" value="${esc(s?.name)}" required></label>
      ${
        s
          ? ''
          : `<div class="presetList">${presets
              .filter(([n]) => !items.some((item) => normalized(item.name) === normalized(n)))
              .map(([n, form]) => `<button type="button" data-form="${form}">${n}</button>`)
              .join('')}</div>`
      }
      <div class="suppPair"><label>Forme<select id="suppFormType">${Object.entries(forms)
        .map(([v, name]) => `<option value="${v}" ${v === s?.form ? 'selected' : ''}>${name}</option>`)
        .join('')}</select></label>
      <label>Quantité par prise<input id="suppDose" maxlength="60" placeholder="Facultatif" value="${esc(s?.dose)}"></label></div>
      <div class="suppPair"><label>Heure (facultatif)<input type="time" id="suppTime" value="${s?.time || ''}"></label>
      <label>Stock actuel en prises<input id="suppStock" placeholder="Facultatif" type="number" inputmode="numeric" min="0" max="99999" value="${s ? (remaining(s) ?? '') : ''}"></label></div>
      <fieldset><legend>Jours de prise</legend><div class="suppDays">${labels
        .map(
          (name, n) => `<label>
      <input type="checkbox" name="weekday" value="${n}" ${days.includes(n) ? 'checked' : ''}><span>${name}</span></label>`,
        )
        .join('')}</div></fieldset>
      <label>Début du suivi<input id="suppSince" type="date" required value="${s?.since || day}" max="${day}" ${s ? 'disabled' : ''}></label>
      <div class="sub">Une case par jour prévu. Chaque case cochée retire une prise du stock si tu l’as renseigné.</div>
      <div class="row"><button class="btn primary">Enregistrer</button>${s ? '<button id="suppDelete" type="button" class="btn danger">Supprimer</button>' : ''}
      ${manager ? '<button id="suppBack" type="button" class="btn">Retour</button>' : ''}</div></form>`,
    );
    const name = $('suppName');
    const finish = () => (manager ? open(true) : closeModal());
    if (manager) $('suppBack').onclick = finish;
    if (s)
      $('suppDelete').onclick = () => {
        if (
          confirm('Supprimer ce complément et son historique ?') &&
          save(items.filter((x) => x.id !== s.id))
        )
          finish();
      };
    $('suppForm').oninput = () => {
      name.setCustomValidity('');
      $('suppForm').querySelector('[name=weekday]').setCustomValidity('');
    };
    for (const preset of document.querySelectorAll('.presetList button'))
      preset.onclick = () => {
        name.value = preset.textContent;
        name.setCustomValidity('');
        $('suppFormType').value = preset.dataset.form;
      };
    $('suppForm').onsubmit = (e) => {
      e.preventDefault();
      const value = name.value.trim(),
        selected = new FormData(e.target).getAll('weekday').map(Number);
      if (!value || items.some((x) => x.id !== s?.id && normalized(x.name) === normalized(value))) {
        name.setCustomValidity(value ? 'Ce nom est déjà utilisé.' : 'Saisis le nom du complément.');
        return name.reportValidity();
      }
      if (!selected.length) {
        const first = e.target.querySelector('[name=weekday]');
        first.setCustomValidity('Choisis au moins un jour.');
        return first.reportValidity();
      }
      const taken = s?.taken || [];
      const next = {
        id: s?.id || crypto.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2),
        name: value,
        form: $('suppFormType').value,
        dose: $('suppDose').value.trim(),
        time: $('suppTime').value,
        days: selected,
        since: s?.since || $('suppSince').value,
        taken,
        supply: $('suppStock').value === '' ? null : Number($('suppStock').value) + taken.length,
      };
      if (save(s ? items.map((x) => (x.id === s.id ? next : x)) : [...items, next])) {
        finish();
        if (!manager) toast(s ? 'Complément modifié.' : 'Complément ajouté.');
      }
    };
  }
  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-supp]');
    if (!button) return;
    const { supp, id, date } = button.dataset;
    const item = items.find((s) => s.id === id);
    switch (supp) {
      case 'home':
      case 'habits':
        show = supp === 'home';
        refresh();
        document.querySelector(`[data-supp="${supp}"]`)?.focus({ preventScroll: true });
        break;
      case 'toggle':
        toggle(item, date);
        break;
      case 'open':
        open();
        break;
      case 'prev':
        offset--;
        open(true);
        break;
      case 'next':
        offset++;
        open(true);
        break;
      case 'new':
        edit();
        break;
      case 'edit':
        edit(item);
        break;
    }
  });
  return {
    storageKey,
    valid,
    exportData: () => items,
    home,
    header,
    open,
    rollover,
    visible: () => show,
    panel: () => `<section class="card fullPanel" id="suppPanel">${panelContent()}</section>`,
  };
})();
