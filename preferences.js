'use strict';
const deezerKey = 'jarvisDeezerLinksV07';
const deezerDraft = { title: '', url: '' };
function deezerUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      ['deezer.com', 'www.deezer.com', 'link.deezer.com', 'deezer.page.link'].includes(url.hostname)
      ? url.href
      : null;
  } catch {
    return null;
  }
}
function validShortcut(x) {
  return typeof x?.title === 'string' && x.title.trim() && typeof x.url === 'string' && !!deezerUrl(x.url);
}
const savedLinks = readJSON(deezerKey, []);
let deezerLinks = Array.isArray(savedLinks) ? savedLinks.filter(validShortcut) : [];
function deezerPage() {
  const links = deezerLinks
    .map(
      (
        x,
        i,
      ) => `<div class="shortcut"><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${icon('play', 18)} ${esc(x.title)}</a>
    <button class="tool" data-action="delete-deezer" data-index="${i}" aria-label="Supprimer ${esc(x.title)}">${icon('trash-2', 18)}</button></div>`,
    )
    .join('');
  return (
    life.library() +
    card(
      'Deezer',
      `<p class="soft">Ouvre tes playlists, albums et artistes dans Deezer.</p>
    <a class="btn" href="https://www.deezer.com/" target="_blank" rel="noopener noreferrer">Ouvrir Deezer ${icon('external-link', 17)}</a>
    <h3>Mes favoris · ${deezerLinks.length}/12</h3>${links || '<p class="soft">Aucun favori enregistré.</p>'}`,
      true,
      'mediaPanel',
    ) +
    card(
      'Ajouter un favori',
      `<form id="deezerForm" class="stack">
    <label>Nom du raccourci<input required id="deezer-title" maxlength="70" value="${esc(deezerDraft.title)}" placeholder="Ma playlist préférée"></label>
    <label>Lien Deezer<input required type="url" id="deezer-url" maxlength="2048" autocapitalize="off" spellcheck="false" value="${esc(deezerDraft.url)}" placeholder="https://www.deezer.com/…"></label>
    <div><button class="btn primary" data-action="add-deezer">${icon('plus', 18)} Ajouter</button></div>
    <div class="sub">Dans Deezer, choisis Partager puis Copier le lien.</div></form>`,
      true,
    )
  );
}
function setShortcuts(links, added = false) {
  if (!persist(deezerKey, links)) return;
  deezerLinks = links;
  if (added) deezerDraft.title = deezerDraft.url = '';
  render();
  toast('Favoris enregistrés.');
}
document.addEventListener('input', (e) => {
  if (e.target.id === 'deezer-title') deezerDraft.title = e.target.value;
  if (e.target.id === 'deezer-url') deezerDraft.url = e.target.value;
});
document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-action="delete-deezer"]');
  if (!button) return;
  const i = Number(button.dataset.index);
  if (deezerLinks[i] && confirm('Supprimer ce favori Deezer ?'))
    setShortcuts(deezerLinks.filter((_, n) => n !== i));
});
document.addEventListener('submit', (e) => {
  if (e.target.id === 'deezerForm') {
    e.preventDefault();
    const title = $('deezer-title').value.trim(),
      url = deezerUrl($('deezer-url').value.trim());
    if (!title || !url) return toast('Saisis un nom et un lien HTTPS de Deezer.');
    if (deezerLinks.length >= 12) return toast('Retire un favori pour en ajouter un nouveau.');
    if (deezerLinks.some((x) => x.url === url)) return toast('Ce lien figure déjà dans tes favoris.');
    setShortcuts([...deezerLinks, { title, url }], true);
  }
  if (e.target.id === 'cityForm') {
    e.preventDefault();
    const value = $('city').value.trim();
    if (!value) return toast('Saisis un nom de ville.');
    if (!writeValue('jarvisCity', value)) return;
    if (value !== state.city) resetFeed(weather);
    state.city = value;
    navigate('Accueil');
    updateFeed(weather, getWeather, true);
  }
  if (e.target.id === 'transitForm') {
    e.preventDefault();
    const value = $('trainEndpoint').value.trim();
    if (value && !endpointOK(value)) return toast('Utilise une adresse HTTPS sans identifiant ni clé.');
    if (!writeValue('jarvisTrainEndpoint', value)) return;
    resetFeed(trains);
    state.trainEndpoint = value;
    navigate('Accueil');
    fetchTrains(true);
    toast(value ? 'Service d’horaires enregistré.' : 'Service déconnecté.');
  }
});
function settingsPage() {
  return (
    life.appearance() +
    card(
      'Météo',
      `<form id="cityForm" class="stack">
    <label>Ville<input id="city" required maxlength="60" value="${esc(state.city)}" placeholder="Paris"></label>
    <div><button class="btn primary" data-action="city">Enregistrer la ville</button></div>
    <span class="sub">Open-Meteo utilise le nom de la ville pour les prévisions. Actualisation toutes les 15 minutes.</span></form>`,
      true,
    ) +
    card(
      'Transilien · H et C',
      `<form id="transitForm" class="stack">
    <label>Adresse HTTPS du service d’horaires<input id="trainEndpoint" type="url" autocapitalize="off" spellcheck="false" autocomplete="off" value="${esc(state.trainEndpoint)}" placeholder="https://…/api/trains"></label>
    <div><button class="btn primary" data-action="train-endpoint">Enregistrer</button></div>
    <span class="sub">Utilise un relais sécurisé sans clé dans l’adresse. Pour le déconnecter, vide le champ et enregistre.</span>
    <details><summary>Format du service</summary><p class="soft">Deux listes JSON « paris » et « pontoise ». Chaque départ contient time (ISO 8601 avec fuseau ou HH:mm, heure de Paris), destination, status et line. Pour les retards, ajoute scheduled et expected. Actualisation chaque minute.</p></details></form>`,
      true,
    ) +
    card(
      'Sauvegarde locale',
      `<p class="soft">Enregistre dans Fichiers tes rendez-vous, fiches EPS, séances, suivi d’hydratation, repas, objectifs du jour, favoris, le profil et le journal de Kishta, ta ville, ton carnet, tes lectures, tes proches et tes compléments alimentaires.</p>
    <div class="row"><button class="btn primary" data-action="backup">${icon('download', 17)} Exporter</button>
    <button class="btn" data-action="restore">${icon('upload', 17)} Restaurer</button><input id="backupFile" type="file" accept=".json,application/json" hidden></div>
    <p class="sub">Le fichier JSON contient tes données personnelles en clair, y compris les notes sur tes proches et la photo. Garde-le en lieu sûr. Les données importées de Santé, l’adresse du service de trains et les brouillons sont exclus.</p>`,
      true,
    ) +
    card(
      'JARVIS · 0.19.2',
      `<p class="soft">Dans Safari, touche Partager puis Sur l’écran d’accueil. Ouvre JARVIS une première fois avec Internet pour préparer le mode hors ligne.</p>
    <p id="cacheStatus" class="sub" role="status">${cacheStatus}</p>
    <div class="row"><a class="btn" href="./actualiser.html">Vérifier les mises à jour en ligne</a></div>
    <label class="motion"><input type="checkbox" id="motion" ${document.body.classList.contains('static') ? 'checked' : ''}> Réduire les animations</label>
    <p class="sub">Les données sont stockées sur cet appareil dans cette installation. Elles ne sont pas synchronisées avec iCloud. Exporte-les avant d’effacer les données de Safari.</p>`,
      true,
    )
  );
}
let cacheStatus = 'Préparation du mode hors ligne…';
function updateCacheStatus(message) {
  cacheStatus = message;
  if ($('cacheStatus')) $('cacheStatus').textContent = message;
}
function makeBackup() {
  return {
    format: 'jarvis-dashboard',
    version: 1,
    created: new Date().toISOString(),
    city: state.city,
    events: personalEvents,
    lessons: epsLessons,
    gym: gymEntries,
    routines: completed,
    water,
    links: deezerLinks,
    kishta,
    life: life.exportData(),
    people: people.exportData(),
    supplements: supplements.exportData(),
    dailyProgress: dailyProgress.exportData(),
  };
}
function exportBackup() {
  const a = document.createElement('a');
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(makeBackup(), null, 2)], { type: 'application/json' }),
  );
  a.href = url;
  a.download = 'jarvis-' + localDayKey(new Date()) + '.json';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function checkBackup(b) {
  const record = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const uniqueIds = (rows) => new Set(rows.map((r) => r.id)).size === rows.length;
  if (
    !record(b) ||
    b.format !== 'jarvis-dashboard' ||
    b.version !== 1 ||
    typeof b.city !== 'string' ||
    !b.city.trim() ||
    b.city.length > 60
  )
    return false;
  if (
    !Array.isArray(b.events) ||
    b.events.length > 300 ||
    !b.events.every(
      (e) =>
        record(e) &&
        typeof e.id === 'string' &&
        e.id &&
        typeof e.title === 'string' &&
        e.title.trim() &&
        typeof e.date === 'string' &&
        typeof e.start === 'string' &&
        typeof e.end === 'string' &&
        (e.personId === undefined || people.validId(e.personId)) &&
        validEventTime(e),
    ) ||
    !uniqueIds(b.events)
  )
    return false;
  if (
    !record(b.lessons) ||
    !Object.entries(b.lessons).every(
      ([k, l]) =>
        epsCourses.some((c) => c.id === k) &&
        record(l) &&
        Object.values(l).every((x) => typeof x === 'string'),
    )
  )
    return false;
  if (
    !Array.isArray(b.gym) ||
    !b.gym.every((x) => typeof x?.date === 'string' && gymValidEntry(x)) ||
    !uniqueIds(b.gym)
  )
    return false;
  if (!Array.isArray(b.links) || b.links.length > 12 || !b.links.every(validShortcut)) return false;
  if (b.water !== undefined && !validWater(b.water)) return false;
  if (b.routines !== undefined && !validRoutines(b.routines)) return false;
  if (b.life !== undefined && !life.valid(b.life)) return false;
  if (b.people !== undefined && !people.valid(b.people)) return false;
  if (b.supplements !== undefined && !supplements.valid(b.supplements)) return false;
  if (b.dailyProgress !== undefined && !dailyProgress.valid(b.dailyProgress)) return false;
  const k = b.kishta;
  if (!record(k) || !Array.isArray(k.history) || !Array.isArray(k.anecdotes)) return false;
  const normalized = normalizeKishta(k);
  return (
    ['photo', 'lastPaste', 'nickname', 'notes', 'birthday', 'weight', 'angle'].every(
      (key) => k[key] === normalized[key],
    ) &&
    normalized.history.length === k.history.length &&
    normalized.history.every((d, i) => d === k.history[i]) &&
    normalized.anecdotes.length === k.anecdotes.length
  );
}
function restoreBackup(b) {
  const data = [
    [scheduleKey, b.events],
    [epsStorageKey, b.lessons],
    [gymKey, b.gym],
    [routineKey, b.routines ?? completed],
    [waterKey, b.water ?? water],
    [deezerKey, b.links],
    [kishtaKey, normalizeKishta(b.kishta)],
  ].map(([key, v]) => [key, JSON.stringify(v)]);
  if (b.life !== undefined) data.push([life.storageKey, JSON.stringify(b.life)]);
  if (b.people !== undefined) data.push([people.storageKey, JSON.stringify(b.people)]);
  if (b.supplements !== undefined) data.push([supplements.storageKey, JSON.stringify(b.supplements)]);
  if (b.dailyProgress !== undefined) data.push([dailyProgress.storageKey, JSON.stringify(b.dailyProgress)]);
  data.push(['jarvisCity', b.city]);
  if (writeBatch(data, 'Restauration impossible. Vérifie l’espace libre sur ton appareil.')) location.reload();
}
function writeBatch(data, message) {
  const applied = [];
  try {
    // Écrire les réductions d’abord. Revenir aux anciennes valeurs en cas de quota dépassé.
    const writes = data.map(([key, value]) => ({ key, value, old: localStorage.getItem(key) }));
    const delta = (x) => x.value.length - (x.old || '').length;
    for (const entry of writes.sort((a, b) => delta(a) - delta(b))) {
      localStorage.setItem(entry.key, entry.value);
      applied.push(entry);
    }
  } catch {
    for (const { key, old } of applied.reverse()) {
      if (old === null) localStorage.removeItem(key);
      else localStorage.setItem(key, old);
    }
    toast(message);
    return false;
  }
  return true;
}
document.addEventListener('click', (e) => {
  const action = e.target.closest('[data-action]')?.dataset.action;
  if (action === 'backup') exportBackup();
  if (action === 'restore') $('backupFile').click();
});
document.addEventListener('change', async (e) => {
  if (e.target.id === 'motion') {
    document.body.classList.toggle('static', e.target.checked);
    kishtaPaused = e.target.checked || matchMedia('(prefers-reduced-motion: reduce)').matches;
    writeValue('jarvisReducedMotion', e.target.checked ? '1' : '0');
  }
  if (e.target.id !== 'backupFile') return;
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  if (file.size > 12 * 1024 * 1024) return toast('Ce fichier dépasse 12 Mo.');
  let b;
  try {
    b = JSON.parse(await file.text());
    if (!checkBackup(b)) throw Error();
  } catch {
    return toast('Sauvegarde JARVIS invalide. Aucune donnée modifiée.');
  }
  if (!e.target.isConnected) return;
  modal(
    'Restaurer la sauvegarde',
    `<p>${b.events.length} rendez-vous · ${Object.keys(b.lessons).length} fiches EPS · ${b.gym.length} exercices · ${b.routines?.length ?? 0} séances · ${b.water ? Object.keys(b.water.days).length + ' jours d’hydratation · ' : ''}${b.links.length} favoris · profil de Kishta${b.life ? ' · carnet et lectures' : ''}${b.people ? ' · ' + b.people.length + ' proche(s)' : ' · proches actuels conservés'}${b.supplements ? ' · ' + b.supplements.length + ' complément(s)' : ' · compléments actuels conservés'}${b.dailyProgress ? ' · ' + b.dailyProgress.entries.length + ' repas et objectifs du jour' : ' · repas et objectifs nutrition et proches actuels conservés'}</p>
  <p class="soft">Cette opération remplace tes données locales et ferme les brouillons. Exporte d’abord une copie si tu souhaites les conserver.</p>
  <div class="row"><button class="btn" data-action="close">Annuler</button><button class="btn danger" id="confirmRestore">Remplacer mes données</button></div>`,
  );
  $('confirmRestore').onclick = () => {
    closeModal();
    restoreBackup(b);
  };
});
