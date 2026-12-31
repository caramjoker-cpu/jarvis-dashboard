'use strict';
// L'interface locale reste indépendante du chargement des trois services.
const MINUTE = 60000;
const BENFICA_ENDPOINT = 'https://jarvis-benfica.caramjoker.workers.dev/';
const BENFICA_CACHE = 'jarvisBenficaCacheV061';
const WEATHER_CACHE = 'jarvisWeatherV11';
const TRAIN_LINK = 'https://www.transilien.com/fr/horaires/prochains-departs';
function validFootball(data) {
  return ['lastMatches', 'nextMatches', 'standings'].every(
    (k) => Array.isArray(data?.[k]) && data[k].every((x) => x && typeof x === 'object'),
  );
}
function feed(period, key, valid) {
  const cached = key && readJSON(key, null);
  const known = cached && Number.isFinite(cached.at) && cached.at <= Date.now() && valid(cached.data);
  return {
    period: period * MINUTE,
    key,
    data: known ? cached.data : null,
    at: known ? cached.at : 0,
    attempt: 0,
    loading: false,
    error: '',
    request: null,
  };
}
const weather = feed(
  15,
  WEATHER_CACHE,
  (d) =>
    d?.city === state.city &&
    Number.isFinite(d.temp) &&
    Array.isArray(d.days) &&
    d.days.every((x) => typeof x?.date === 'string' && Number.isFinite(dayFromKey(x.date).getTime())),
);
const football = feed(10, BENFICA_CACHE, validFootball);
const trains = feed(1, null);
function resetFeed(f) {
  f.request?.abort();
  Object.assign(f, { request: null, data: null, at: 0, attempt: 0, error: '', loading: false });
}
async function requestJSON(url, signal) {
  const response = await fetch(url, {
    signal,
    credentials: 'omit',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw Error('Service indisponible (' + response.status + ').');
  try {
    return await response.json();
  } catch {
    throw Error('Réponse illisible.');
  }
}
async function updateFeed(f, load, force = false) {
  if (!navigator.onLine || f.loading || (!force && Date.now() - Math.max(f.at, f.attempt) < f.period)) return;
  const controller = new AbortController();
  f.request = controller;
  f.attempt = Date.now();
  f.loading = true;
  f.error = '';
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const data = await load(controller.signal);
    if (f.request !== controller) return;
    f.data = data;
    f.at = Date.now();
    if (f.key) writeValue(f.key, JSON.stringify({ data, at: f.at }), true);
  } catch (e) {
    if (f.request !== controller) return;
    f.error = controller.signal.aborted
      ? 'Délai dépassé.'
      : e instanceof TypeError
        ? 'Service inaccessible.'
        : e.message;
  } finally {
    clearTimeout(timeout);
    if (f.request === controller) {
      f.request = null;
      f.loading = false;
      paintService(f);
      if (![weather, football, trains].some((feed) => feed.loading)) $('sync').classList.remove('spinning');
    }
  }
}
function stale(f) {
  return !!f.data && (!navigator.onLine || !!f.error || Date.now() - f.at > f.period * 2);
}
function freshness(f) {
  if (!f.data) return !navigator.onLine ? 'Hors ligne' : f.error || 'Chargement…';
  const when =
    localDayKey(new Date(f.at)) === localDayKey(new Date())
      ? timeLabel(f.at)
      : new Date(f.at).toLocaleString('fr-FR', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        });
  return (stale(f) ? 'En mémoire · ' : 'À jour · ') + when;
}
function paintService(f) {
  if (state.tab === 'Accueil') {
    if (f === weather) paintWeather();
    if (f === football) replaceContents('matchHome', matchPreview());
    if (f === trains) replaceContents('trainHome', trainPreview());
  } else if (state.tab === 'Benfica' && f === football) replaceContents('cards', benficaPage());
  if ($('modal').open) {
    if (f === weather && $('forecast')) replaceContents('forecast', forecastBody());
    if (f === trains && $('departures')) replaceContents('departures', departureBody());
  }
}
function replaceContents(id, markup) {
  const el = $(id);
  if (!el || el.innerHTML === markup) return;
  // Garder le focus au clavier pendant les actualisations.
  const prev = el.contains(document.activeElement) ? document.activeElement : null;
  el.innerHTML = markup;
  if (prev)
    Array.from(el.querySelectorAll('button,a'))
      .find((x) => x.dataset.action === prev.dataset.action && x.href === prev.href)
      ?.focus({ preventScroll: true });
}
async function refresh(force = false) {
  if (!navigator.onLine) {
    if (force) toast('Hors ligne. Les données seront actualisées à la reconnexion.');
    return;
  }
  if (
    !force &&
    ![weather, football, ...(state.trainEndpoint ? [trains] : [])].some(
      (f) => !f.loading && Date.now() - Math.max(f.at, f.attempt) >= f.period,
    )
  )
    return;
  $('sync').classList.add('spinning');
  await Promise.all([
    updateFeed(weather, getWeather, force),
    updateFeed(football, getFootball, force),
    fetchTrains(force),
  ]);
  if ([weather, football, trains].some((f) => f.loading)) return;
  $('sync').classList.remove('spinning');
  if (force) {
    const failed = [weather.error && 'météo', football.error && 'Benfica', trains.error && 'trains'].filter(
      Boolean,
    );
    toast(
      failed.length ? 'Actualisation impossible pour ' + failed.join(', ') + '.' : 'Données actualisées.',
    );
  }
}
async function getWeather(signal) {
  const city = state.city;
  const geo = await requestJSON(
    'https://geocoding-api.open-meteo.com/v1/search?name=' +
      encodeURIComponent(city) +
      '&count=1&language=fr&format=json',
    signal,
  );
  const location = geo.results?.[0];
  if (!Number.isFinite(location?.latitude) || !Number.isFinite(location?.longitude))
    throw Error('Ville introuvable.');
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: location.latitude,
    longitude: location.longitude,
    timezone: 'auto',
    forecast_days: 5,
    current: 'temperature_2m,weather_code,wind_speed_10m,is_day,apparent_temperature,relative_humidity_2m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
  });
  const { current: c, daily: d } = await requestJSON(url, signal);
  if (!Number.isFinite(c?.temperature_2m) || !Number.isFinite(c.weather_code))
    throw Error('Prévisions incomplètes.');
  const days = (Array.isArray(d?.time) ? d.time : [])
    .map((date, i) => ({
      date,
      code: d.weather_code?.[i],
      min: d.temperature_2m_min?.[i],
      max: d.temperature_2m_max?.[i],
      rain: d.precipitation_probability_max?.[i],
    }))
    .filter(
      (x) =>
        Number.isFinite(x.min) && Number.isFinite(x.max) && Number.isFinite(dayFromKey(x.date).getTime()),
    );
  return {
    city,
    name: location.name || city,
    temp: c.temperature_2m,
    wind: c.wind_speed_10m,
    humidity: c.relative_humidity_2m,
    feels: c.apparent_temperature,
    code: c.weather_code,
    night: c.is_day === 0,
    days,
  };
}
function conditions(code, night = false) {
  if (code === 0) return [night ? 'moon' : 'sun', 'Ciel dégagé'];
  if (code === 1 || code === 2)
    return [night ? 'cloud-moon' : 'cloud-sun', code === 1 ? 'Éclaircies' : 'Peu nuageux'];
  if (code === 3) return ['cloudy', 'Couvert'];
  if (code === 45 || code === 48) return ['cloud-fog', 'Brouillard'];
  if (code >= 51 && code <= 57) return ['cloud-drizzle', 'Bruine'];
  if (code >= 61 && code <= 67) return ['cloud-rain', 'Pluie'];
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['cloud-snow', 'Neige'];
  if (code >= 80 && code <= 82) return ['cloud-sun-rain', 'Averses'];
  if (code >= 95) return ['cloud-lightning', 'Orages'];
  return ['cloud', 'Ciel variable'];
}
function measure(n, unit = '°') {
  return Number.isFinite(n) ? Math.round(n) + unit : '—';
}
function paintWeather() {
  const w = weather.data;
  const [glyph, label] = w ? conditions(w.code, w.night) : ['cloud', freshness(weather)];
  const day = stale(weather) ? null : w?.days[0];
  $('weather').innerHTML =
    `<span class="location">${icon('map-pin', 16)} ${esc(w?.name || state.city)} ${icon('chevron-right', 16)}</span>
  <span class="degrees ${glyph}">${icon(glyph, 45)}${w ? measure(w.temp) : '—'}</span>
  <span class="conditions">${esc(label)} ${stale(weather) ? '· En mémoire' : day ? `<span>↑ ${measure(day.max)} &nbsp; ↓ ${measure(day.min)}</span>` : ''}</span>`;
  $('weekWeather').hidden = !w?.days.length || stale(weather) || state.tab !== 'Accueil';
  if (!$('weekWeather').hidden)
    $('weekWeather').innerHTML = w.days
      .map((d) => {
        const label = dayFromKey(d.date).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });
        return `<span><small>${esc(cap(label))}</small>${icon(conditions(d.code)[0], 24)}<span>${measure(d.max)} <small>${measure(d.min)}</small></span></span>`;
      })
      .join('');
  $('weather').setAttribute(
    'aria-label',
    `Météo à ${$('weather').textContent.trim().replace(/\s+/g, ' ')}. Voir les prévisions`,
  );
}
function forecastBody() {
  const w = weather.data;
  const list = w?.days
    .map((d) => {
      const [glyph, description] = conditions(d.code);
      return `<div class="forecastRow"><strong>${esc(cap(dayFromKey(d.date).toLocaleDateString('fr', { weekday: 'short', day: 'numeric' })))}</strong><span>${icon(glyph, 22)}<small>${description}</small></span><span class="rain">${icon('droplets', 15)} ${measure(d.rain, ' %')}</span><span>${measure(d.min)} / <b>${measure(d.max)}</b></span></div>`;
    })
    .join('');
  return `${
    w
      ? `<div class="row"><strong class="degreeLarge">${measure(w.temp)}</strong><div><b>${conditions(w.code, w.night)[1]}</b><div class="soft">Ressenti ${measure(w.feels)}</div></div></div>
  <p class="row soft">${icon('wind')}Vent ${measure(w.wind, ' km/h')} ${icon('droplets')}Humidité ${measure(w.humidity, ' %')}</p>
  ${list}`
      : ''
  }<p class="sub">Open-Meteo · ${esc(freshness(weather))}</p>
  <div class="row"><button class="btn" data-action="weather-refresh">${icon('refresh-cw', 17)} Actualiser</button><button class="btn" data-action="city-settings">Changer de ville</button></div>`;
}

// Seule l'URL du relais est conservée. Les horaires ne sont pas mis en cache sur disque.
function endpointOK(url) {
  try {
    const u = new URL(url);
    return (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.hash &&
      ![...u.searchParams.keys()].some((k) => /key|token|secret|password|auth/i.test(k))
    );
  } catch {
    return false;
  }
}
function fetchTrains(force = false) {
  if (!state.trainEndpoint) return;
  if (!endpointOK(state.trainEndpoint)) {
    trains.error = 'Vérifie l’adresse du service.';
    paintService(trains);
    return;
  }
  return updateFeed(
    trains,
    async (signal) => {
      const data = await requestJSON(state.trainEndpoint, signal);
      if (!['paris', 'pontoise'].every((k) => Array.isArray(data?.[k])))
        throw Error('Horaires incompatibles.');
      const result = {};
      for (const key of ['paris', 'pontoise']) {
        result[key] = data[key].map((t) => parseTrain(t)).filter(Boolean);
        if (data[key].length && !result[key].length) throw Error('Heure de départ illisible.');
      }
      return result;
    },
    force,
  );
}
const parisClock = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
function departureTime(value) {
  if (!value || typeof value !== 'string') return NaN;
  if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(value)) return Date.parse(value);
  // Une heure seule désigne le prochain passage en heure parisienne, y compris vers minuit.
  const minutes = (hm) => {
    const [h, m] = hm.split(':');
    return Number(h) * 60 + Number(m);
  };
  const now = Date.now();
  const diff = minutes(value) - minutes(parisClock.format(now));
  return Math.floor(now / MINUTE) * MINUTE + (diff < -720 ? diff + 1440 : diff) * MINUTE;
}
function parseTrain(t) {
  if (!t || typeof t !== 'object') return null;
  const planned = departureTime(t.scheduled);
  const expected = [t.expected, t.time, t.scheduled].map(departureTime).find(Number.isFinite);
  if (!Number.isFinite(expected)) return null;
  const delay = Math.round((expected - planned) / MINUTE);
  const raw = String(t.line || t.lineName || t.route || t.routeName || t.lineCode || '')
    .trim()
    .toUpperCase();
  const line = raw.match(/(?:^|RER|TRANSILIEN|\s)([CH])\b/)?.[1] || '';
  const status = String(t.status || '').trim();
  const labels = {
    ontime: 'À l’heure',
    delayed: 'Retard',
    cancelled: 'Supprimé',
    canceled: 'Supprimé',
    early: 'En avance',
    noreport: 'Théorique',
    unknown: 'Annoncé',
  };
  const cancelled = /cancel|supprim/i.test(status);
  const note = cancelled
    ? 'Supprimé'
    : delay && Math.abs(delay) < 360
      ? `${delay > 0 ? '+' : ''}${delay} min`
      : Object.hasOwn(labels, status.toLowerCase())
        ? labels[status.toLowerCase()]
        : status || 'Annoncé';
  return { expected, line, note, cancelled, destination: String(t.destination || '') };
}
function badge(line) {
  return line ? `<span class="lineBadge line${line}" aria-label="Ligne ${line}">${line}</span>` : '';
}
function trainList(limit) {
  return `<div class="directions">${['paris', 'pontoise']
    .map((key) => {
      const rows = trains.data[key]
        .filter((t) => t.expected > Date.now() - MINUTE)
        .sort((a, b) => a.expected - b.expected)
        .slice(0, limit);
      const list = rows
        .map(
          (t) =>
            `<div class="departure ${t.cancelled ? 'cancelled' : ''}">${badge(t.line)}<b>${parisClock.format(t.expected)}</b><span class="${t.note === 'À l’heure' ? 'ok' : t.note === 'Annoncé' || t.note === 'Théorique' ? 'sub' : 'alert'}">${esc(t.note)}</span>${limit > 2 ? `<small>${esc(t.destination)}</small>` : ''}</div>`,
        )
        .join('');
      return `<div><div class="direction">${icon('arrow-right', 16)}${cap(key)}</div>${list || '<p class="sub">Aucun départ annoncé.</p>'}</div>`;
    })
    .join('')}</div>`;
}
function transilienLink() {
  return `<a class="btn" target="_blank" rel="noopener noreferrer" href="${TRAIN_LINK}">Horaires SNCF ${icon('external-link', 16)}</a>`;
}
function trainPreview() {
  const intro = `<div class="station">Franconville – Le Plessis-Bouchard</div>`;
  const config = `<button class="btn" data-action="transit">${icon('settings-2', 17)} Configurer</button>`;
  if (!trains.data)
    return (
      intro +
      `<div class="route"><span>Paris</span><span>Franconville</span><span>Pontoise</span></div>
  ${state.trainEndpoint ? `<div class="sub">${esc(freshness(trains))}</div>` : ''}<div class="row">${transilienLink()}${config}</div>`
    );
  return (
    intro +
    trainList(2) +
    `<div class="sub ${stale(trains) ? 'alert' : ''}">${esc(freshness(trains))} · Heures de Paris</div>`
  );
}
function departureBody() {
  return `<p class="soft">Franconville – Le Plessis-Bouchard · Lignes H et C</p>
  ${trains.data ? trainList(12) : ''}
  <p class="soft">${state.trainEndpoint ? esc(freshness(trains)) + ' · Heures de Paris' : 'Tu peux consulter les horaires sur Transilien ou connecter ton service pour afficher les départs ici.'}</p>
  <div class="row">${state.trainEndpoint ? '<button class="btn" data-action="trains-refresh">Actualiser</button>' : ''}${transilienLink()}<button class="btn" data-action="transit">Configurer</button></div>`;
}

async function getFootball(signal) {
  const data = await requestJSON(BENFICA_ENDPOINT, signal);
  if (!validFootball(data)) throw Error('Calendrier indisponible.');
  return data;
}
function matchList(past = false) {
  const source = football.data?.[past ? 'lastMatches' : 'nextMatches'] || [];
  return source
    .filter(
      (m) =>
        Number.isFinite(Date.parse(m.utcDate)) &&
        (past || Date.parse(m.utcDate) > Date.now() - 2 * 3600000) &&
        !(!past && /cancel|postponed/i.test(m.status)),
    )
    .sort((a, b) => (past ? -1 : 1) * (Date.parse(a.utcDate) - Date.parse(b.utcDate)))
    .slice(0, 5);
}
function matchTime(m) {
  const d = new Date(m.utcDate);
  const date = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  return cap(date) + ' · ' + (m.status === 'SCHEDULED' ? 'Horaire à confirmer' : timeLabel(d));
}
function team(name) {
  return /benfica/i.test(name) ? 'Benfica' : name || 'À confirmer';
}
function matchPreview() {
  const m = matchList()[0];
  if (!m)
    return `<strong>Prochain match</strong><span class="soft">${football.data ? 'Date à confirmer' : esc(freshness(football))}</span>`;
  const days =
    (Date.parse(localDayKey(new Date(m.utcDate))) - Date.parse(localDayKey(new Date()))) / 86400000;
  const delta = Date.parse(m.utcDate) - Date.now();
  const label =
    days >= 1
      ? 'J−' + days
      : m.status === 'SCHEDULED'
        ? 'Aujourd’hui'
        : delta <= 0
          ? 'Match commencé'
          : `Dans ${Math.floor(delta / 3600000)} h ${Math.floor(delta / MINUTE) % 60} min`;
  return `<strong>${esc(team(m.home))} <span class="vs">–</span> ${esc(team(m.away))}</strong><span class="soft">${esc(matchTime(m))}</span><small>${stale(football) ? 'En mémoire · ' : ''}${label} · ${esc(m.competition || 'Prochain match')}</small>`;
}
function matchRows(past) {
  return (
    matchList(past)
      .map(
        (m) =>
          `<div class="matchRow"><span class="sub">${esc(matchTime(m))} · ${esc(m.competition)}</span><strong>${esc(team(m.home))} <b>${past && Number.isInteger(m.homeScore) && Number.isInteger(m.awayScore) ? m.homeScore + ' – ' + m.awayScore : '–'}</b> ${esc(team(m.away))}</strong></div>`,
      )
      .join('') || '<p class="soft">Aucun match disponible.</p>'
  );
}
function benficaPage() {
  const standings = football.data?.standings || [];
  const table = standings.length
    ? `<table><thead><tr><th>Rang</th><th>Club</th><th>MJ</th><th>Pts</th></tr></thead><tbody>${standings.map((r) => `<tr class="${/benfica/i.test(r.team) ? 'club' : ''}"><td>${esc(r.position)}</td><td>${esc(r.team)}</td><td>${esc(r.played)}</td><td>${esc(r.points)}</td></tr>`).join('')}</tbody></table>`
    : '<p class="soft">Classement indisponible.</p>';
  return (
    `<div class="clubColumn">${card('Prochain match', `<div class="preview">${matchPreview()}</div><p class="sub">football-data.org · ${esc(freshness(football))} · Heure locale</p><div class="row"><button class="btn" data-action="refresh-benfica">${icon('refresh-cw', 16)} Actualiser</button><a class="btn" href="https://www.slbenfica.pt/" target="_blank" rel="noopener noreferrer">Site officiel ${icon('external-link', 16)}</a></div>`, false, 'benfica') + card('Calendrier', matchRows(false)) + card('Derniers résultats', matchRows(true))}</div>` +
    card('Liga Portugal · Classement', table, true, 'league')
  );
}
document.addEventListener('click', (e) => {
  const action = e.target.closest('[data-action]')?.dataset.action;
  if (action === 'sync') refresh(true);
  if (action === 'weather')
    modal('Météo · ' + (weather.data?.name || state.city), `<div id="forecast">${forecastBody()}</div>`);
  if (action === 'trains') modal('Prochains départs', `<div id="departures">${departureBody()}</div>`);
  if (action === 'transit' || action === 'city-settings') {
    navigate('Réglages');
    $(action === 'transit' ? 'trainEndpoint' : 'city').focus();
  }
  if (['weather-refresh', 'trains-refresh', 'refresh-benfica'].includes(action)) {
    if (!navigator.onLine) return toast('Actualisation impossible hors ligne.');
    if (action === 'trains-refresh') fetchTrains(true);
    else if (action === 'weather-refresh') updateFeed(weather, getWeather, true);
    else updateFeed(football, getFootball, true);
    toast('Actualisation en cours…');
  }
});
