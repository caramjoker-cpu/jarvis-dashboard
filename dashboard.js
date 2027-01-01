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
// Vignettes décoratives de l’accueil.
function stadium() {
  const lamps = Array.from(
    { length: 31 },
    (_, i) => `<circle cx="${5 * i + 6}" cy="${71 - 18 * Math.sin((i * Math.PI) / 26)}" r=".9"/>`,
  ).join('');
  return `<svg viewBox="0 0 160 110" aria-hidden="true">
    <defs>
      <linearGradient id="stands" x2="0" y2="1">
        <stop stop-color="#f77589" stop-opacity=".85"/><stop offset="1" stop-color="#8d294e" stop-opacity="0"/>
      </linearGradient>
      <pattern id="seats" width="6" height="4" patternUnits="userSpaceOnUse" patternTransform="skewY(-7)">
        <path stroke="#ffaebe" stroke-width="1" opacity=".6" d="M1 0h3"/>
      </pattern>
      <radialGradient id="lights"><stop stop-color="#ff93ac" stop-opacity=".55"/><stop offset="1" stop-color="#ff93ac" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse cx="93" cy="50" rx="70" ry="50" fill="url(#lights)"/>
    <path d="M0 72 Q75 19 168 73 L170 90 Q68 72 0 88Z" fill="url(#stands)" opacity=".8"/>
    <path d="M12 69 Q70 31 171 72 L160 81 Q67 53 12 82Z" fill="#341f39"/>
    <path d="M0 76 Q64 43 165 73 V110 H0Z" fill="url(#seats)"/>
    <g fill="none" stroke="#ff8fa9">
      <path d="M0 72 Q75 18 174 76 M6 75 Q78 41 164 72 M3 89 Q78 55 168 81 M0 103 Q78 63 167 91" opacity=".67"/>
      <path d="M27 58 Q56 -15 116 49 M28 59 Q58 -9 114 49 M125 56 Q141 18 180 24" stroke-width="1.5"/>
      <path d="M35 42 V58 M43 32 V54 M51 25 V51 M60 20 V49 M70 18 V47 M80 20 V47 M90 26 V48 M100 33 V48 M110 43 V50" opacity=".65" stroke-width=".65"/>
    </g>
    <g fill="#ffcbd0">${lamps}</g>
    <path d="M0 104 Q99 73 160 94 V110 H0Z" fill="#1e1a2a"/>
  </svg>`;
}
function nightCat() {
  return `<svg viewBox="0 0 160 125" aria-hidden="true">
    <defs>
      <radialGradient id="sunset"><stop stop-color="#f5ac69" stop-opacity=".78"/><stop offset="1" stop-color="#f5ac69" stop-opacity="0"/></radialGradient>
    </defs>
    <circle cx="92" cy="76" r="72" fill="url(#sunset)"/>
    <g fill="#ffdb9a">
      <path d="M76 17a13 13 0 1 0 14 19 15 15 0 1 1-14-19"/>
      <path d="M119 14l1.2 4.7L125 20l-4.8 1.3L119 26l-1.2-4.7L113 20l4.8-1.3ZM37 49l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/>
      <circle cx="135" cy="50" r="1.3"/><circle cx="55" cy="24" r="1.2"/><circle cx="94" cy="39" r="1.3"/>
    </g>
    <path fill="#c98565" opacity=".5" d="M0 69q44-19 77 3t93-16v80H0"/>
    <path fill="#734956" d="M0 80q44-19 77 3t93-16v80H0"/>
    <path fill="#473243" d="M0 84q31-13 70 7t96-9v52H0"/>
    <g fill="#171724">
      <path d="M0 117Q40 93 86 99T160 88V125H0"/>
      <path d="M83 101Q74 91 86 75L92 67Q82 62 87 53L85 42Q85 40 95 48L103 47L111 39Q113 38 111 53Q115 61 107 67C104 78 124 90 112 102Z" stroke="#eab477" stroke-width=".9"/>
      <path d="M104 95C139 114 140 74 149 81" fill="none" stroke="#171724" stroke-linecap="round" stroke-width="6"/>
    </g>
  </svg>`;
}
function soundBars() {
  const waves = Array.from(
    { length: 38 },
    (_, i) =>
      `<path d="M0 ${66 + i * 0.8} C57 ${86 - i * 2.7} 76 ${-44 + i * 4.4} 114 ${38 + i * 1.3} S163 ${93 - i * 3} 210 ${28 + i * 0.5}"/>`,
  ).join('');
  return `<svg aria-hidden="true" viewBox="0 0 192 118" fill="none">
    <defs><linearGradient id="musicWave">
      <stop stop-color="#7273ff"/><stop offset=".44" stop-color="#a48aff"/>
      <stop offset=".75" stop-color="#e699fe"/><stop offset="1" stop-color="#9984ff"/>
    </linearGradient></defs>
    <g stroke="url(#musicWave)" stroke-width=".75" opacity=".78">${waves}</g>
  </svg>`;
}
function homePage() {
  return `<section class="tile today">
    ${tileHeader('calendar-days', 'Agenda', tool('new-event', 'plus', 'Ajouter un rendez-vous') + jump('Agenda'))}
    <div id="slots">${agendaPreview()}</div></section>
    <section class="tile connections">
    ${tileHeader('train-front', 'Transilien', tool('trains', 'arrow-up-right', 'Voir les départs'), badge('H') + badge('C'))}
    <div id="trainHome">${trainPreview()}</div>
    </section>
    <section class="tile small benfica">
    ${tileHeader('football', 'SL Benfica', jump('Benfica'))}
    <div class="watermark">${stadium()}</div>
    <div class="preview" id="matchHome">${matchPreview()}</div></section>
    <section class="tile small cat">
    ${tileHeader('cat', 'Kishta', jump('Kishta'))}
    <div class="watermark">${kishta.photo ? `<img src="${esc(kishta.photo)}" alt="">` : nightCat()}</div>
    <div class="preview" id="mealHome">${mealPreview()}</div></section>
    <section class="tile small music">
    ${tileHeader('audio-lines', 'Multimédia', jump('Multimédia'))}
    <div class="watermark">${soundBars()}</div>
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
  ['Ajouter un rendez-vous', 'calendar-plus', newAppointment],
  ['Préparer le prochain cours EPS', 'graduation-cap', () => openEPS()],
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
  $('sec').textContent = seconds;
  const minute = Math.floor(now.getTime() / MINUTE);
  if (minute === lastMinute) return;
  lastMinute = minute;
  $('hm').textContent = hours + ':' + minutes;
  $('date').textContent = cap(
    now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
  );
  if (state.tab === 'Accueil') {
    replaceContents('slots', agendaPreview());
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
            'Mise à jour prête. Ferme toutes les fenêtres de JARVIS puis rouvre l’application.',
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
