'use strict';
const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const cap = (str) => str.charAt(0).toLocaleUpperCase('fr') + str.slice(1);
const timeLabel = (ms) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const state = {
  tab: 'Accueil',
  city: readValue('jarvisCity') || 'Paris',
  trainEndpoint: readValue('jarvisTrainEndpoint') || '',
};
const tabs = {
  Accueil: ['layout-dashboard', 'Centre de contrôle'],
  Agenda: ['calendar-days', 'Mon agenda'],
  Carnet: ['notebook-pen', 'Mon carnet'],
  Proches: ['users-round', 'Mes proches'],
  Sport: ['activity', 'Santé et entraînements'],
  Benfica: ['football', 'SL Benfica'],
  Multimédia: ['audio-lines', 'Multimédia'],
  Kishta: ['cat', 'Kishta'],
  Réglages: ['settings', 'Réglages'],
};
function readValue(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function readJSON(key, fallback) {
  try {
    return JSON.parse(readValue(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function writeValue(key, value, silent = false) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    if (!silent) toast('Échec de l’enregistrement. Vérifie l’espace libre et les autorisations de Safari.');
    return false;
  }
}
function persist(key, value) {
  return writeValue(key, JSON.stringify(value));
}
let toastTimeout;
function toast(message) {
  clearTimeout(toastTimeout);
  const el = $('notice');
  el.textContent = message;
  el.classList.add('visible');
  toastTimeout = setTimeout(() => {
    el.classList.remove('visible');
    el.textContent = '';
  }, 4000);
}
function card(title, content, wide = false, extraClasses = '') {
  return `<section class="card ${wide ? 'wide' : ''} ${extraClasses}"><h2>${title}</h2>${content}</section>`;
}
function tool(action, name, label) {
  return `<button type="button" class="tool" data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}">${icon(name)}</button>`;
}
function modal(title, body, kind = '') {
  const dialog = $('modal');
  dialog.className = kind;
  dialog.innerHTML = `<div class="modalHead"><h2 id="modalHeading">${esc(title)}</h2>${tool('close', 'x', 'Fermer')}</div><div class="modalBody">${body}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function closeModal() {
  if ($('modal').open) $('modal').close();
}
$('modal').addEventListener('click', (event) => {
  if (event.target !== $('modal')) return;
  const r = event.target.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)
    closeModal();
});
function render() {
  const home = state.tab === 'Accueil';
  document.body.classList.toggle('homeView', home);
  document.body.classList.toggle('kishtaView', state.tab === 'Kishta');
  $('overview').hidden = !home;
  if (!home) $('weekWeather').hidden = true;
  document.querySelectorAll('#nav [data-tab]').forEach((button) => {
    const active = button.dataset.tab === state.tab;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  document
    .querySelector('.overflowBtn')
    .classList.toggle('active', Object.keys(tabs).indexOf(state.tab) >= 5);
  const title = tabs[state.tab][1];
  $('pageTitle').textContent = title;
  document.title = `JARVIS · ${title}`;
  const pages = {
    Accueil: homePage,
    Agenda: agendaPage,
    Carnet: life.page,
    Proches: people.page,
    Sport: gymPage,
    Benfica: benficaPage,
    Multimédia: deezerPage,
    Kishta: kishtaPage,
    Réglages: settingsPage,
  };
  $('cards').innerHTML = pages[state.tab]();
  life.mount();
  people.mount();
  if (home) paintWeather();
  mountKishtaProjection();
  if (state.tab === 'Sport') mountBody();
}
function navigate(tab) {
  if (!Object.hasOwn(tabs, tab)) return;
  closeModal();
  if (document.body.classList.contains('focusMode')) setFocusMode(false);
  const changed = state.tab !== tab || courseOpen;
  courseOpen = false;
  state.tab = tab;
  if (changed) render();
  window.scrollTo(0, 0);
  $('main').focus({ preventScroll: true });
}
function showNetwork() {
  const offline = !navigator.onLine;
  $('network').classList.toggle('offline', offline);
  $('network').textContent = offline ? 'Hors ligne' : 'En ligne';
}
function initLayout() {
  const buttons = Object.entries(tabs).map(
    ([name, [symbol]]) => `<button data-tab="${name}">${icon(symbol, 22)}<span>${name}</span></button>`,
  );
  $('nav').innerHTML =
    buttons.join('') +
    `<button class="overflowBtn" data-action="more">${icon('ellipsis', 22)}<span>Plus</span></button>`;
  for (const [key, name] of Object.entries({ commands: 'search', sync: 'refresh-cw', focus: 'maximize' })) {
    document.querySelector(`#top [data-action="${key}"]`).innerHTML = icon(name);
  }
  showNetwork();
}
document.addEventListener('click', (event) => {
  const link = event.target.closest('[data-tab]');
  if (link) navigate(link.dataset.tab);
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (action === 'close') closeModal();
  if (action === 'more')
    modal(
      'Autres espaces',
      Object.entries(tabs)
        .slice(5)
        .map(
          ([name, [symbol]]) =>
            `<button class="command" data-tab="${name}">${icon(symbol)}${name}${icon('chevron-right')}</button>`,
        )
        .join(''),
    );
});
