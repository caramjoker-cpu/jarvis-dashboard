'use strict';
// Bilan du jour local. L'eau et les échanges restent dans leurs journaux d'origine.
const dailyProgress = (() => {
  const storageKey = 'jarvisDailyV1';
  const metrics = {
    meals: { label: 'Repas notés', unit: 'repas', max: 99 },
    kcal: { label: 'Calories consommées', unit: 'kcal', max: 99999 },
    protein: { label: 'Protéines', unit: 'g', max: 9999 },
  };
  const names = ['Petit-déjeuner', 'Déjeuner', 'Dîner', 'Collation'];
  const goal = (n, max) => Number.isInteger(n) && n > 0 && n <= max;
  const amount = (n, max) => n === null || (Number.isFinite(n) && n >= 0 && n <= max);
  function valid(d) {
    return !!(
      d &&
      typeof d.metric === 'string' &&
      Object.hasOwn(metrics, d.metric) &&
      goal(d.peopleGoal, 500) &&
      goal(d.goals?.meals, metrics.meals.max) &&
      ['kcal', 'protein'].every(
        (k) => (k !== d.metric && d.goals[k] === null) || goal(d.goals[k], metrics[k].max),
      ) &&
      Array.isArray(d.entries) &&
      d.entries.every(
        (m) =>
          m &&
          typeof m.id === 'string' &&
          /^[a-zA-Z0-9-]{1,90}$/.test(m.id) &&
          gymValidDate(m.date) &&
          names.includes(m.name) &&
          typeof m.note === 'string' &&
          m.note.length <= 120 &&
          amount(m.kcal, metrics.kcal.max) &&
          amount(m.protein, metrics.protein.max),
      ) &&
      new Set(d.entries.map((m) => m.id)).size === d.entries.length
    );
  }
  let data = readJSON(storageKey, null);
  if (!valid(data))
    data = { metric: 'meals', goals: { meals: 3, kcal: null, protein: null }, peopleGoal: 1, entries: [] };

  const entriesOn = (date) => data.entries.filter((m) => m.date === date);
  function total(rows, key) {
    if (key === 'meals') return rows.length;
    return Math.round(rows.reduce((sum, m) => sum + (m[key] ?? 0), 0) * 10) / 10;
  }
  function summary() {
    const day = gymDate(),
      rows = entriesOn(day),
      key = data.metric;
    const items = [
      {
        id: 'drink',
        title: 'Hydratation',
        mark: 'droplets',
        value: (water.days[day] || 0) / 4,
        target: water.goal / 4,
        unit: 'L',
        action: 'data-life="water"',
      },
      {
        id: 'meal',
        title: 'Nutrition',
        mark: 'utensils',
        value: total(rows, key),
        target: data.goals[key],
        unit: metrics[key].unit,
        action: 'data-progress="meals"',
      },
      {
        id: 'social',
        title: 'Proches',
        mark: 'users-round',
        value: people.contactedOn(day),
        target: data.peopleGoal,
        unit: '',
        action: 'data-person="today"',
      },
    ];
    // Chaque objectif vaut un tiers, sans compensation entre les catégories.
    for (const item of items) {
      item.ratio = Math.min(1, item.value / item.target);
      item.text = `${gymNumber(item.value)} / ${gymNumber(item.target)}${item.unit ? ' ' + item.unit : ''}`;
    }
    const average = items.reduce((sum, i) => sum + i.ratio, 0) / items.length;
    const percent = items.every((i) => i.ratio === 1) ? 100 : Math.min(99, Math.round(100 * average));
    return { items, percent };
  }

  function tile() {
    const { items, percent } = summary();
    return `<section class="tile dayTile" aria-label="Progression du jour">
      ${tileHeader('chart-no-axes-column-increasing', 'Ma journée', tool('day-goals', 'settings-2', 'Régler mes objectifs du jour'))}
      <div class="dayBody">
        <div class="dayRings">
        <svg viewBox="0 0 128 128" aria-hidden="true">${items
          .map(({ id, ratio }, i) => {
            const circle = `cx="64" cy="64" r="${59 - i * 10}"`;
            return `<g class="day-${id}"><circle ${circle} class="ringTrack"/>
          <circle ${circle} pathLength="100" class="ringValue" id="arc-${id}" stroke-dashoffset="${100 * (1 - ratio)}" opacity="${ratio ? 1 : 0}"/></g>`;
          })
          .join('')}</svg>
        <span id="dayScore" role="status" aria-label="Progression du jour">${percent}%</span>
        </div>
        <div class="dayItems">${items
          .map(
            (item) => `<button class="dayItem day-${item.id}" ${item.action} aria-haspopup="dialog">
          ${icon(item.mark, 18)}<span>${item.title}<small id="value-${item.id}">${item.text}</small></span>${icon('chevron-right', 15)}
        </button>`,
          )
          .join('')}</div>
      </div>
    </section>`;
  }
  function refresh() {
    if (!$('dayScore')) return;
    const { items, percent } = summary();
    $('dayScore').textContent = percent + '%';
    for (const { id, text, ratio } of items) {
      $('value-' + id).textContent = text;
      const arc = $('arc-' + id);
      arc.setAttribute('stroke-dashoffset', 100 * (1 - ratio));
      arc.setAttribute('opacity', ratio ? 1 : 0);
    }
  }

  function settings() {
    modal(
      'Objectifs du jour',
      `<form class="stack" id="dayGoals">
      <label><span class="goalName day-drink">${icon('droplets', 18)}Hydratation <span id="dayLitres"></span></span>
        <span class="sub">Verres de 25 cl par jour</span>
        <input aria-label="Nombre de verres de 25 cl" id="dayGlasses" type="number" inputmode="numeric" min="1" max="20" required value="${water.goal}"></label>
      <div class="stack"><span class="goalName day-meal">${icon('utensils', 18)}Nutrition</span>
        <div class="goalInputs">
        <label>Suivre<select id="dayMetric">${Object.entries(metrics)
          .map(([k, m]) => `<option value="${k}" ${k === data.metric ? 'selected' : ''}>${m.label}</option>`)
          .join('')}</select></label>
        <label><span id="goalUnit"></span><input id="nutritionGoal" type="number" inputmode="numeric" min="1" required></label>
        </div>
      </div>
      <label><span class="goalName day-social">${icon('users-round', 18)}Proches</span>
        <span class="sub">Personnes contactées par jour</span>
        <input aria-label="Nombre de proches" id="peopleGoal" type="number" inputmode="numeric" min="1" max="500" required value="${data.peopleGoal}"></label>
      <span class="sub">Chaque objectif compte pour un tiers. Un proche compte une fois par jour.</span>
      <button class="btn primary">Enregistrer</button>
    </form>`,
    );
    function litres() {
      const field = $('dayGlasses');
      $('dayLitres').textContent = field.validity.valid ? gymNumber(field.valueAsNumber / 4) + ' L' : '';
    }
    const goals = { ...data.goals };
    $('nutritionGoal').oninput = (e) => {
      if (e.target.validity.valid) goals[$('dayMetric').value] = e.target.valueAsNumber;
    };
    function setUnit() {
      const k = $('dayMetric').value;
      $('goalUnit').textContent = 'Objectif (' + metrics[k].unit + ')';
      $('nutritionGoal').max = metrics[k].max;
      $('nutritionGoal').value = goals[k] ?? '';
    }
    $('dayGlasses').oninput = litres;
    $('dayMetric').onchange = setUnit;
    litres();
    setUnit();
    $('dayGoals').onsubmit = (e) => {
      e.preventDefault();
      const metric = $('dayMetric').value;
      const next = {
        ...data,
        metric,
        goals: { ...goals, [metric]: $('nutritionGoal').valueAsNumber },
        peopleGoal: $('peopleGoal').valueAsNumber,
      };
      const nextWater = { ...water, goal: $('dayGlasses').valueAsNumber };
      if (!valid(next) || !validWater(nextWater)) return;
      const writes = [[storageKey, JSON.stringify(next)]];
      if (nextWater.goal !== water.goal) writes.push([waterKey, JSON.stringify(nextWater)]);
      if (!writeBatch(writes, 'Impossible d’enregistrer tes objectifs. Vérifie l’espace libre.')) return;
      water = nextWater;
      data = next;
      refresh();
      closeModal();
    };
  }

  function nutrients(entry) {
    return [
      entry.kcal !== null ? gymNumber(entry.kcal) + ' kcal' : '',
      entry.protein !== null ? gymNumber(entry.protein) + ' g de protéines' : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }
  function meals(date = gymDate()) {
    const rows = entriesOn(date);
    const current = gymDate();
    const recorded = (k) => (rows.some((m) => m[k] !== null) ? total(rows, k) : null);
    const quantities = nutrients({ kcal: recorded('kcal'), protein: recorded('protein') });
    const incomplete = ['kcal', 'protein'].some(
      (k) => (data.metric === k || rows.some((m) => m[k] !== null)) && rows.some((m) => m[k] === null),
    );
    modal(
      'Nutrition',
      `<div class="stack">
      <div class="mealDate">
        <button class="tool" aria-label="Jour précédent" id="mealPrev">${icon('chevron-left', 18)}</button>
        <input aria-label="Date des repas" type="date" id="mealDate" value="${date}" max="${current}" required>
        <button class="tool" aria-label="Jour suivant" id="mealNext" ${date >= current ? 'disabled' : ''}>${icon('chevron-right', 18)}</button>
      </div>
      <div class="mealTotals"><strong>${rows.length} repas</strong>
        ${quantities ? `<span>${quantities}</span>` : ''}</div>
      ${incomplete ? '<span class="sub">Les totaux incluent uniquement les quantités renseignées.</span>' : ''}
      ${
        rows.length
          ? `<div class="mealEntries">${rows
              .map(
                (m) => `<button data-meal="${m.id}">
        <span><strong>${m.name}</strong>${m.note ? `<span>${esc(m.note)}</span>` : ''}
        ${nutrients(m) ? `<small>${nutrients(m)}</small>` : ''}</span>
        ${icon('pencil', 17)}</button>`,
              )
              .join('')}</div>`
          : ''
      }
      <button id="addMeal" class="btn primary">${icon('plus', 18)} Ajouter un repas</button>
    </div>`,
    );
    $('mealPrev').onclick = () => meals(sportShift(date, -1));
    $('mealNext').onclick = () => meals(sportShift(date, 1));
    $('mealDate').onchange = (e) => {
      if (e.target.validity.valid && gymValidDate(e.target.value)) meals(e.target.value);
      else e.target.value = date;
    };
    $('addMeal').onclick = () => mealEditor(date);
    for (const button of $('modal').querySelectorAll('[data-meal]')) {
      button.onclick = () =>
        mealEditor(
          date,
          rows.find((r) => r.id === button.dataset.meal),
        );
    }
  }
  function mealEditor(date, entry) {
    const hour = new Date().getHours();
    const name = entry?.name || names[hour < 11 ? 0 : hour < 15 ? 1 : hour < 18 ? 3 : 2];
    modal(
      entry ? 'Modifier le repas' : 'Ajouter un repas',
      `<form id="mealForm" class="stack" autocomplete="off">
      <label>Repas du ${esc(sportLabel(date))}
        <select name="name">${names.map((n) => `<option ${name === n ? 'selected' : ''}>${n}</option>`).join('')}</select>
      </label>
      <label>Au menu (facultatif)<input maxlength="120" name="note" placeholder="Omelette, salade…" value="${esc(entry?.note)}"></label>
      <div class="mealAmounts">
        ${['kcal', 'protein']
          .map(
            (k) => `<label>${k === 'kcal' ? 'Énergie (kcal)' : 'Protéines (g)'}
        <input name="${k}" inputmode="decimal" type="text" pattern="[0-9]+([,.][0-9])?" maxlength="8" title="Nombre positif avec au plus une décimale" value="${entry?.[k] ?? ''}" placeholder="${k === data.metric ? 'À renseigner' : 'Facultatif'}" ${k === data.metric ? 'required' : ''}></label>`,
          )
          .join('')}
      </div>
      <div class="mealButtons">
        <button type="button" class="btn" id="backMeals">Retour</button>
        ${entry ? `<button type="button" class="tool danger" aria-label="Supprimer le repas" id="deleteMeal">${icon('trash-2', 18)}</button>` : ''}
        <button class="btn primary">Enregistrer</button>
      </div>
    </form>`,
    );
    for (const k of ['protein', 'kcal']) {
      const field = $('mealForm').elements.namedItem(k);
      field.oninput = () =>
        field.setCustomValidity(
          Number(field.value.replace(',', '.')) > metrics[k].max ? 'Quantité trop élevée.' : '',
        );
    }
    $('backMeals').onclick = () => meals(date);
    function save(entries) {
      const next = { ...data, entries };
      if (!valid(next)) return toast('Vérifie les informations du repas.');
      if (!persist(storageKey, next)) return;
      data = next;
      refresh();
      meals(date);
    }
    $('mealForm').onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const value = (k) => (f.get(k) === '' ? null : Number(f.get(k).replace(',', '.')));
      const row = {
        id: entry?.id || crypto.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2),
        date,
        name: f.get('name'),
        note: f.get('note').trim(),
        kcal: value('kcal'),
        protein: value('protein'),
      };
      save(entry ? data.entries.map((m) => (m.id === entry.id ? row : m)) : [...data.entries, row]);
    };
    if (entry)
      $('deleteMeal').onclick = () => {
        if (confirm('Supprimer ce repas du journal ?')) save(data.entries.filter((m) => m.id !== entry.id));
      };
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-action="day-goals"]')) settings();
    if (e.target.closest('[data-progress="meals"]')) meals();
  });
  return { tile, refresh, meals, storageKey, valid, exportData: () => data };
})();
