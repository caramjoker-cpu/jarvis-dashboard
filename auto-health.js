'use strict';
// Lecture uniquement. Aucun identifiant dans les URL, le cache ou les sauvegardes.
const syncKey = 'jarvisAutoHealthV1';
let connection = readJSON(syncKey, null),
  syncPending = null,
  lastCheck = 0,
  syncLabel = 'En attente de connexion';
let beforeSync = health;
function validLink(c) {
  try {
    const u = new URL(c.url);
    return (
      u.protocol === 'https:' &&
      u.hostname.endsWith('.workers.dev') &&
      c.url === u.origin + '/health' &&
      /^[a-f0-9]{64}$/.test(c.token)
    );
  } catch {
    return false;
  }
}
if (!validLink(connection)) connection = null;
if (connection) {
  health = null;
  healthDay = undefined;
}
function syncPanel() {
  return `<div id="autoHealth"><div class="row"><button class="btn primary" data-hsync="setup">${icon('refresh-cw', 17)} ${connection ? 'Réglages de synchronisation' : 'Connecter Raccourcis'}</button>
 ${connection ? '<button class="btn" data-hsync="refresh">Actualiser</button>' : ''}</div>
 <p role="status" class="sub" id="syncLabel">${esc(connection ? syncLabel : 'Synchronisation facultative depuis ton iPhone via un relais privé.')}</p></div>`;
}
function repaintHealth() {
  if (state.tab !== 'Sport') return;
  const temp = document.createElement('template');
  temp.innerHTML = healthPage(gymSorted());
  document.querySelector('.healthPanel').replaceWith(temp.content.firstElementChild);
  $('sessions').innerHTML = healthSessions(gymSorted());
  refreshBody();
  refreshTrainingPlan();
}
function syncSetup() {
  modal(
    'Raccourcis Apple · Synchronisation gratuite',
    connection
      ? `<p>${esc(connection.url)}</p><p>Lecture à l’ouverture, au retour et toutes les 15 minutes quand Jarvis est visible. La déconnexion retire la clé de cet appareil et rétablit l’import manuel éventuel. Arrête aussi les envois sur l’iPhone si tu veux interrompre la collecte.</p><button class="btn danger" data-hsync="stop">Déconnecter</button>`
      : `<form class="stack" id="autoSetup"><p>Configure d’abord ton relais Cloudflare personnel et le raccourci gratuit sur l’iPhone. <a href="./sante.html" target="_blank" rel="noopener noreferrer">Guide de configuration</a> Les données transitent par ce relais et les résumés y restent chiffrés 30 jours après leur dernier envoi.</p>
 <label>Adresse HTTPS du relais<input id="syncUrl" type="url" required autocomplete="off" placeholder="https://mon-relais.exemple.workers.dev/health"></label>
 <label>Clé de lecture (READ_TOKEN)<input id="syncToken" type="password" required autocomplete="off" spellcheck="false"></label>
 <label class="motion"><input type="checkbox" id="saveSync"> Reconnecter cet appareil automatiquement</label>
 <p class="sub">Sur un appareil de confiance uniquement. Cette option conserve la clé en clair dans le stockage du site, accessible aux pages du même domaine. Les mesures restent en mémoire. Ton import manuel est conservé séparément.</p>
 <button class="btn primary">Tester et connecter</button><span id="syncFeedback" role="status"></span></form>`,
  );
  if ($('autoSetup'))
    $('autoSetup').onsubmit = (e) => {
      e.preventDefault();
      const candidate = { url: $('syncUrl').value.trim(), token: $('syncToken').value.trim() };
      if (!validLink(candidate)) {
        $('syncFeedback').textContent = 'Vérifie l’adresse workers.dev/health et la clé de 64 caractères.';
        return;
      }
      const form = e.target;
      form.querySelector('button').disabled = true;
      $('syncFeedback').textContent = 'Vérification…';
      pullHealth(candidate, form, $('saveSync').checked).finally(() => {
        form.querySelector('button').disabled = false;
      });
    };
}
async function pullHealth(c = connection, form = null, remember = false) {
  if (!c || syncPending) return;
  const controller = new AbortController();
  syncPending = controller;
  const timeout = setTimeout(() => controller.abort(), 15000);
  if ($('syncLabel')) $('syncLabel').textContent = 'Actualisation…';
  try {
    const r = await fetch(c.url, {
      headers: { Authorization: 'Bearer ' + c.token },
      signal: controller.signal,
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    });
    if (!r.ok) throw Error();
    const data = await r.json();
    if (
      data.jarvis !== 1 ||
      !Array.isArray(data.days) ||
      !Array.isArray(data.workouts) ||
      data.days.length > 31 ||
      !data.days.every(
        (d) =>
          gymValidDate(d.date) &&
          Object.entries(d).every(
            ([k, n]) => k === 'date' || (Object.hasOwn(metrics, k) && Number.isFinite(n)),
          ),
      ) ||
      !data.workouts.every(
        (w) =>
          gymValidDate(w.date) &&
          typeof w.kind === 'string' &&
          (Number.isFinite(w.minutes) || (w.marker === true && w.minutes === null)),
      )
    )
      throw Error();
    if (controller.signal.aborted || syncPending !== controller) return;
    if (form) {
      if (!form.isConnected || !$('modal').open) return;
      if (remember && !persist(syncKey, c)) return;
      beforeSync = health;
      connection = c;
      closeModal();
    }
    const stamp = (n) =>
      n
        ? new Date(n).toLocaleString('fr-FR', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'aucun envoi';
    syncLabel = 'Mesures · ' + stamp(data.measured) + ' / Entraînements · ' + stamp(data.trained);
    const latest = data.days[0]?.date;
    if (!healthDay || healthDay === health?.latest || !data.days.some((d) => d.date === healthDay))
      healthDay = latest;
    health = latest ? { days: data.days, workouts: data.workouts, latest } : null;
    if (!latest) syncLabel = 'Relais connecté. En attente du premier envoi de l’iPhone.';
    repaintHealth();
  } catch {
    if (syncPending !== controller) return;
    syncLabel = 'Synchronisation impossible. Vérifie le réseau, le relais et la clé de lecture.';
    if (form && $('syncFeedback')) $('syncFeedback').textContent = syncLabel;
    else if (health) syncLabel += ' Derniers relevés conservés.';
  } finally {
    clearTimeout(timeout);
    if (syncPending === controller) {
      syncPending = null;
      lastCheck = Date.now();
      if ($('syncLabel'))
        $('syncLabel').textContent = connection ? syncLabel : 'Connexion facultative à Raccourcis Apple.';
    }
  }
}
document.addEventListener('click', (e) => {
  const action = e.target.closest('[data-hsync]')?.dataset.hsync;
  if (action === 'setup') syncSetup();
  if (action === 'refresh') pullHealth();
  if (action === 'stop') {
    try {
      localStorage.removeItem(syncKey);
    } catch {
      return toast('Impossible de retirer la clé.');
    }
    syncPending?.abort();
    syncPending = connection = null;
    health = beforeSync;
    healthDay = health?.latest;
    isolated = selectedArea = muscleDate = '';
    closeModal();
    repaintHealth();
  }
});
function checkAuto() {
  if (!document.hidden && navigator.onLine && Date.now() - lastCheck >= 60000) pullHealth();
}
document.addEventListener('visibilitychange', checkAuto);
window.addEventListener('online', checkAuto);
setInterval(checkAuto, 900000);
window.addEventListener('load', checkAuto);
