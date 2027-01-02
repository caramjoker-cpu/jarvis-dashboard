'use strict';
function tileHeader(symbol, title, control, extras = '') {
  return `<div class="tileHead"><h2>${icon(symbol, 21)}${title}</h2>${extras}<div class="end">${control}</div></div>`;
}
function jump(tab, title = 'Ouvrir') {
  return `<button class="tool jump" data-tab="${tab}" aria-label="${esc(title + ' ' + tab)}">${icon('arrow-up-right', 19)}</button>`;
}
function agendaPreview() {
  const now = new Date();
  const events = [];
  for (let i = 0; i < 15 && events.length < 2; i++) {
    const d = addDays(now, i);
    const date =
      i === 0
        ? 'Aujourd’hui'
        : i === 1
          ? 'Demain'
          : cap(d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }));
    for (const ev of eventsForDate(d)) {
      if (eventEnds(ev) <= now) continue;
      events.push(`<button class="slot ${ev.type}" data-action="agenda-date" data-day="${ev.date}">
      <span class="slotTime">${ev.start}<small>${ev.end}</small></span><i></i>
      <span class="slotInfo"><strong>${esc(ev.title)}</strong><small>${esc(ev.place)}</small></span>
      <span class="dayTag">${esc(date)}</span></button>`);
      if (events.length === 2) break;
    }
  }
  return events.join('') || '<p class="soft">Aucune activité dans les 15 prochains jours.</p>';
}
function mealPreview() {
  const fed = kishta.lastPaste === kishtaToday();
  const days = kishtaDays();
  const label = days === null ? 'Suivi de la pâtée' : days <= 0 ? 'Pâtée à donner' : kishtaStatus();
  const detail =
    days === null
      ? 'Tous les deux jours'
      : days < 0
        ? kishtaStatus()
        : days === 0
          ? 'Aujourd’hui'
          : fed
            ? 'Pâtée donnée aujourd’hui'
            : 'Tous les deux jours';
  return `<strong>${esc(label)}</strong><span class="soft">${esc(detail)}</span>
    ${fed ? `<small>${icon('check', 16)} Enregistrée</small>` : `<button class="textAction" data-action="kishta-fed">${icon('check', 17)} Pâtée donnée</button>`}`;
}
function mediaPreview() {
  const first = deezerLinks[0];
  return `<strong>${first ? esc(first.title) : 'Deezer'}</strong>
    <span class="soft">${first ? 'Favori · Deezer' : 'Playlists et favoris'}</span>
    <a class="textAction" target="_blank" rel="noopener noreferrer" href="${esc(first?.url || 'https://www.deezer.com/')}">${icon('play', 16)} ${first ? 'Écouter' : 'Ouvrir Deezer'}</a>`;
}
function homePage() {
  return `${life.home()}
    <section class="tile connections">
    ${tileHeader('train-front', 'Transilien', tool('trains', 'arrow-up-right', 'Voir les départs'), badge('H') + badge('C'))}
    <div id="trainHome">${trainPreview()}</div>
    </section>
    <section class="tile small benfica">
    ${tileHeader('football', 'SL Benfica', jump('Benfica'))}
    <div class="preview" id="matchHome">${matchPreview()}</div></section>
    <section class="tile small cat">
    ${tileHeader('cat', 'Kishta', jump('Kishta'))}
    ${kishta.photo ? `<div class="watermark"><img src="${esc(kishta.photo)}" alt=""></div>` : ''}
    <div class="preview" id="mealHome">${mealPreview()}</div></section>
    <section class="tile small music">
    ${tileHeader('audio-lines', 'Multimédia', jump('Multimédia'))}
    <div class="preview">${mediaPreview()}</div></section>`;
}
function newAppointment() {
  if (appointmentDraft?.id) {
    if (!confirm('Abandonner la modification en cours pour créer un rendez-vous ?')) return;
    appointmentDraft = null;
  }
  openAgenda();
  $('eventTitle').focus();
  $('eventTitle').scrollIntoView({ block: 'center' });
}
const commands = [
  ...life.commands,
  ['Noter un repas', 'utensils', () => dailyProgress.meals()],
  ['Mes compléments alimentaires', 'pill', () => supplements.open()],
  ['Ajouter un rendez-vous', 'calendar-plus', newAppointment],
  ['Ajouter un proche', 'user-round-plus', () => people.add()],
  [
    'Enregistrer un exercice',
    'dumbbell',
    () => {
      navigate('Sport');
      $('gym-exercise').focus();
    },
  ],
  ['Prévisions météo', 'cloud-sun', () => $('weather').click()],
  [
    'Départs des trains H et C',
    'train-front',
    () => modal('Prochains départs', `<div id="departures">${departureBody()}</div>`),
  ],
  ['Mode horloge', 'maximize', () => setFocusMode(true)],
  ...Object.entries(tabs).map(([name, [symbol]]) => [name, symbol, () => navigate(name)]),
];
function showCommands() {
  modal(
    'Commandes rapides',
    `<input type="search" id="searchBox" aria-label="Filtrer les commandes" placeholder="Rechercher une action ou un espace…" autofocus autocomplete="off"><div id="results"></div>`,
    'commands',
  );
  $('searchBox').addEventListener('input', filterCommands);
  $('searchBox').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const first = $('results').querySelector('button');
      if (e.key === 'Enter') first?.click();
      else first?.focus();
    }
  });
  $('searchBox').focus();
  filterCommands();
}
function filterCommands() {
  const plain = (s) =>
    s
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .trim();
  const query = plain($('searchBox').value);
  $('results').innerHTML =
    commands
      .map(([name, symbol], i) =>
        plain(name).includes(query)
          ? `<button class="command" data-command="${i}">${icon(symbol)}${name}${icon('chevron-right', 17)}</button>`
          : '',
      )
      .join('') || '<p class="soft">Aucune commande trouvée.</p>';
}
function setFocusMode(on) {
  if (on) navigate('Accueil');
  document.body.classList.toggle('focusMode', on);
  if (on) $('exit-focus').focus({ preventScroll: true });
  else document.querySelector('#top [data-action="focus"]').focus({ preventScroll: true });
}
document.addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (!$('modal').open) showCommands();
  }
  if (event.key === 'Escape' && !$('modal').open && document.body.classList.contains('focusMode'))
    setFocusMode(false);
});
document.addEventListener('click', (e) => {
  const cmd = e.target.closest('[data-command]');
  if (cmd) {
    closeModal();
    commands[Number(cmd.dataset.command)][2]();
    return;
  }
  const a = e.target.closest('[data-action]');
  if (!a) return;
  switch (a.dataset.action) {
    case 'commands':
      showCommands();
      break;
    case 'agenda-date':
      openAgenda(a.dataset.day);
      break;
    case 'new-event':
      newAppointment();
      break;
    case 'focus':
      setFocusMode(!document.body.classList.contains('focusMode'));
      break;
  }
});

// Horloge locale et passage à minuit sans reconstruire un formulaire ouvert.
let lastMinute = -1;
function tick() {
  if (document.hidden) return;
  const now = new Date();
  const [hours, minutes, seconds] = now.toTimeString().slice(0, 8).split(':');
  life.tick(now);
  $('sec').textContent = seconds;
  const minute = Math.floor(now.getTime() / MINUTE);
  if (minute === lastMinute) return;
  lastMinute = minute;
  people.rollover(now);
  supplements.rollover(now);
  $('hm').textContent = hours + ':' + minutes;
  $('date').textContent = cap(
    now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
  );
  if (state.tab === 'Accueil') {
    life.refreshAgenda();
    replaceContents('mealHome', mealPreview());
    paintService(trains);
    paintService(football);
    paintWeather();
  }
  if (state.tab === 'Kishta') kishtaRefreshDay();
  if (state.tab === 'Sport') refreshSportDay();
}
function resume() {
  if (document.hidden) return;
  lastMinute = -1;
  tick();
  showNetwork();
  refresh();
}
function connectivity() {
  showNetwork();
  for (const feed of [weather, trains, football]) {
    feed.attempt = 0;
    paintService(feed);
  }
  if (navigator.onLine) refresh();
}
initLayout();
life.init();
const openSync = location.hash === '#connexion-sante';
if (openSync || location.hash === '#sport') state.tab = 'Sport';
window.addEventListener('hashchange', () => {
  if (location.hash === '#sport') navigate('Sport');
});
document.body.classList.toggle('static', readValue('jarvisReducedMotion') === '1');
render();
resume();
if (openSync) {
  history.replaceState(null, '', '#sport');
  if (!connection) syncSetup();
  else $('autoHealth')?.scrollIntoView();
}
setInterval(tick, 1000);
setInterval(() => {
  if (!document.hidden) refresh();
}, 15000);
document.addEventListener('visibilitychange', resume);
window.addEventListener('online', connectivity);
window.addEventListener('offline', connectivity);

if ('serviceWorker' in navigator && isSecureContext && location.protocol !== 'file:') {
  navigator.serviceWorker
    .register('./sw.js', { updateViaCache: 'none' })
    .then((registration) => {
      function status() {
        if (registration.waiting)
          updateCacheStatus(
            'Mise à jour prête. Enregistre tes saisies puis utilise le bouton ci-dessous pour l’installer.',
          );
        else if (registration.active)
          updateCacheStatus('Application disponible hors ligne sur cet appareil.');
      }
      const watch = () =>
        registration.installing?.addEventListener('statechange', (event) => {
          if (event.target.state === 'redundant' && !registration.active)
            updateCacheStatus('Installation incomplète. Recharge la page avec une connexion.');
          else status();
        });
      registration.addEventListener('updatefound', watch);
      watch();
      status();
      navigator.serviceWorker.ready.then(status);
    })
    .catch(() =>
      updateCacheStatus('Installation hors ligne indisponible. Recharge la page avec une connexion.'),
    );
} else updateCacheStatus('Ouvre le site en HTTPS dans Safari pour activer le mode hors ligne.');
