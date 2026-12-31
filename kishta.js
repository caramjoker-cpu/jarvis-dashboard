// Le compteur suit les jours de Paris, y compris au changement d'heure.
const kishtaKey = 'jarvisKishtaV08';
const kishtaDefault = {
  lastPaste: '',
  history: [],
  photo: '',
  birthday: '',
  weight: '',
  nickname: '',
  notes: '',
  anecdotes: [],
  angle: 0,
};
const kishtaCalendar = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const kishtaDisplayDate = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
function kishtaToday() {
  const [day, month, year] = kishtaCalendar.format(new Date()).split('/');
  return `${year}-${month}-${day}`;
}
function kishtaValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T12:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
function kishtaDateAdd(date, days) {
  if (!kishtaValidDate(date)) return '';
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function kishtaDateLabel(date) {
  if (!kishtaValidDate(date)) return '—';
  return kishtaDisplayDate.format(new Date(date + 'T12:00:00Z'));
}
function normalizeKishta(raw) {
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const today = kishtaToday();
  const history = Array.isArray(value.history) ? value.history : [];
  const dates = [...new Set([...history, value.lastPaste])]
    .filter((date) => kishtaValidDate(date) && date <= today)
    .sort();
  return {
    ...kishtaDefault,
    ...value,
    history: dates,
    lastPaste: dates[dates.length - 1] || '',
    nickname: typeof value.nickname === 'string' ? value.nickname : '',
    birthday: kishtaValidDate(value.birthday) ? value.birthday : '',
    weight: ['string', 'number'].includes(typeof value.weight) ? value.weight : '',
    notes: typeof value.notes === 'string' ? value.notes : '',
    // L'ancienne application enregistre un JPEG local. Aucune URL distante.
    photo:
      typeof value.photo === 'string' &&
      /^data:image\/(?:jpeg|png|webp);base64,[a-z\d+/]+=*$/i.test(value.photo)
        ? value.photo
        : '',
    angle: Number.isInteger(value.angle) ? ((value.angle % 4) + 4) % 4 : 0,
    anecdotes: Array.isArray(value.anecdotes)
      ? value.anecdotes.filter((x) => x && typeof x.title === 'string' && typeof x.text === 'string')
      : [],
  };
}
let kishta = normalizeKishta(readJSON(kishtaKey, null));
function kishtaSave(changes) {
  const next = { ...kishta, ...changes };
  if (!persist(kishtaKey, next)) return false;
  kishta = next;
  return true;
}
function kishtaDays() {
  if (!kishta.lastPaste) return null;
  return 2 + Math.round((Date.parse(kishta.lastPaste) - Date.parse(kishtaToday())) / 86400000);
}
function kishtaStatus() {
  const days = kishtaDays();
  if (days === null) return 'Aucune pâtée enregistrée';
  if (days < 0) return 'En retard de ' + Math.abs(days) + ' j';
  if (!days) return 'Pâtée à donner aujourd’hui';
  return days === 1 ? 'Prochaine pâtée demain' : `Prochaine pâtée dans ${days} jours`;
}

// Brouillons en mémoire par champ, indépendants du profil enregistré.
const kishtaDraft = new Map();
const kishtaField = (id) => esc(kishtaDraft.get(id) ?? kishta[id.slice(7)] ?? '');
document.addEventListener('input', (event) => {
  const { id, value, type } = event.target;
  if (id?.startsWith('kishta-') && type !== 'file') kishtaDraft.set(id, value);
});
function kishtaClearForm(form) {
  for (const field of form.elements) kishtaDraft.delete(field.id);
}
function kishtaAvatar() {
  return kishta.photo
    ? `<img class="kishtaAvatar" src="${esc(kishta.photo)}" alt="Photo de Kishta">`
    : `<div class="kishtaAvatar" aria-hidden="true">${icon('cat', 39)}</div>`;
}
function kishtaPortrait() {
  return `${kishtaAvatar()}
    <div><strong>Kishta</strong>
      <div class="soft">Reine de la maison</div>
      <div class="row">
        <label class="btn kishtaUpload">
          ${icon('camera', 18)} ${kishta.photo ? 'Changer la photo' : 'Ajouter une photo'}
          <input type="file" id="kishta-photo" accept="image/*">
        </label>
        ${kishta.photo ? `<button class="btn danger" data-action="kishta-remove-photo" aria-label="Retirer la photo">${icon('trash-2', 18)}</button>` : ''}
      </div>
    </div>`;
}
function kishtaProfile() {
  return `<div class="kishtaPortrait" id="kishta-portrait">${kishtaPortrait()}</div>
    <form class="kishtaForm" id="kishta-profile">
      <label>Surnom<input id="kishta-nickname" maxlength="80" value="${kishtaField('kishta-nickname')}" placeholder="Son petit surnom"></label>
      <div class="kishtaPair">
        <label>Anniversaire<input type="date" id="kishta-birthday" value="${kishtaField('kishta-birthday')}" max="${kishtaToday()}"></label>
        <label>Poids (kg)<input inputmode="decimal" id="kishta-weight" maxlength="8" value="${kishtaField('kishta-weight')}" placeholder="Ex. 4,5"></label>
      </div>
      <label>Notes et caractère<textarea id="kishta-notes" maxlength="1200" rows="2">${kishtaField('kishta-notes')}</textarea></label>
      <button class="btn primary" data-action="kishta-save-profile">${icon('check', 18)} Enregistrer la fiche</button>
    </form>`;
}
function kishtaMeals() {
  const today = kishtaToday();
  const last = kishta.lastPaste;
  const fed = last === today;
  const due = last && kishtaDays() <= 0;
  const history = [...kishta.history]
    .reverse()
    .map(
      (date) => `
    <li><time datetime="${date}">${kishtaDateLabel(date)}</time>
      <button class="btn danger" data-action="kishta-remove-meal" data-date="${date}"
        aria-label="Supprimer la pâtée du ${kishtaDateLabel(date)}">${icon('trash-2', 17)}</button>
    </li>`,
    )
    .join('');
  return `<strong class="kishtaStatus ${due ? 'kishtaDue' : ''}">${esc(kishtaStatus())}</strong>
    <div class="sub">Tous les deux jours · Heure de Paris</div>
    ${
      last
        ? `<dl class="kishtaPair kishtaDates">
      <div><dt>Dernière pâtée</dt><dd>${kishtaDateLabel(last)}</dd></div>
      <div><dt>Prochaine pâtée</dt><dd>${kishtaDateLabel(kishtaDateAdd(last, 2))}</dd></div>
    </dl>`
        : ''
    }
    <button class="btn primary" data-action="kishta-fed" ${fed ? 'disabled' : ''}>
      ${icon('check', 18)} ${fed ? 'Pâtée enregistrée aujourd’hui' : 'Pâtée donnée aujourd’hui'}
    </button>
    <form class="kishtaAdjust" id="kishta-adjust">
      <label>Date de la dernière pâtée
        <input required type="date" id="kishta-last" value="${esc(kishtaDraft.get('kishta-last') ?? last)}" max="${today}">
      </label>
      <button class="btn" data-action="kishta-correct">${last ? 'Corriger' : 'Enregistrer'}</button>
    </form>
    <h3>Historique des pâtées${history ? ' · ' + kishta.history.length : ''}</h3>
    ${
      history
        ? `<ul class="kishtaList" tabindex="0" aria-label="Pâtées enregistrées">${history}</ul>`
        : '<p class="soft">Indique la date du dernier repas pour démarrer le suivi.</p>'
    }`;
}
function kishtaRefreshDay() {
  const date = $('kishta-last');
  if (!date || date.max === kishtaToday()) return;
  $('kishta-meals').innerHTML = kishtaMeals();
  $('kishta-birthday').max = kishtaToday();
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) kishtaRefreshDay();
});
function kishtaUpdateMeals(history, message) {
  const dates = [...new Set(history)].sort();
  if (!kishtaSave({ history: dates, lastPaste: dates[dates.length - 1] || '' })) return;
  kishtaDraft.delete('kishta-last');
  const panel = $('kishta-meals');
  if (panel) panel.innerHTML = kishtaMeals();
  else render(); // Bouton de l'accueil
  toast(message);
}
function kishtaFeed() {
  const today = kishtaToday();
  if (kishta.history.includes(today)) return toast('La pâtée est déjà enregistrée pour aujourd’hui.');
  if (kishtaDays() > 0) {
    const next = kishtaDateLabel(kishtaDateAdd(kishta.lastPaste, 2));
    if (!confirm(`La prochaine pâtée est prévue le ${next}. Enregistrer une distribution anticipée ?`))
      return;
  }
  kishtaUpdateMeals([...kishta.history, today], 'Pâtée enregistrée pour aujourd’hui.');
}
function kishtaCorrect() {
  const date = $('kishta-last').value;
  if (!kishtaValidDate(date) || date > kishtaToday()) return toast('Choisis une date valide, non future.');
  if (date === kishta.lastPaste) return toast('La date est déjà à jour.');
  const previous = kishta.history.slice(0, -1);
  if (previous.length && date <= previous[previous.length - 1]) {
    return toast(
      'La date doit suivre la pâtée précédente. Tu peux aussi supprimer une erreur dans l’historique.',
    );
  }
  kishtaUpdateMeals([...previous, date], 'Dernière pâtée mise à jour.');
}

function kishtaStories() {
  if (!kishta.anecdotes.length) return '<p class="soft">Raconte le premier exploit de Kishta.</p>';
  return [...kishta.anecdotes]
    .reverse()
    .map(
      (entry, i) => `<article>
    <div><div class="sub">${kishtaDateLabel(entry.date)}</div>
      <strong>${esc(entry.title)}</strong><p>${esc(entry.text)}</p></div>
    <button class="btn danger" data-action="kishta-delete-story" data-index="${kishta.anecdotes.length - i - 1}"
      aria-label="Supprimer l’anecdote « ${esc(entry.title)} »">${icon('trash-2', 17)}</button>
  </article>`,
    )
    .join('');
}
function kishtaJournal() {
  return `<form class="kishtaForm" id="kishta-story">
      <label>Légende<input required id="kishta-story-title" maxlength="65" value="${kishtaField('kishta-story-title')}" placeholder="La conquête du canapé"></label>
      <label>Anecdote<textarea required id="kishta-story-text" rows="2" maxlength="500" placeholder="Ce qu’a fait Kishta…">${kishtaField('kishta-story-text')}</textarea></label>
      <button class="btn primary" data-action="kishta-add-story">${icon('plus', 18)} Ajouter l’anecdote</button>
    </form>
    <div class="kishtaStories" id="kishta-stories" tabindex="0" role="region" aria-label="Anecdotes enregistrées">${kishtaStories()}</div>`;
}
document.addEventListener('submit', (event) => {
  const form = event.target;
  if (!['kishta-profile', 'kishta-adjust', 'kishta-story'].includes(form.id)) return;
  event.preventDefault();
  if (form.id === 'kishta-adjust') return kishtaCorrect();
  if (form.id === 'kishta-profile') {
    const weight = $('kishta-weight').value.trim().replace(',', '.');
    if (weight && (!/^\d+(?:\.\d+)?$/.test(weight) || Number(weight) > 40)) {
      $('kishta-weight').focus();
      return toast('Indique un poids entre 0 et 40 kg, par exemple 4,5.');
    }
    if (
      !kishtaSave({
        nickname: $('kishta-nickname').value.trim(),
        birthday: $('kishta-birthday').value,
        weight,
        notes: $('kishta-notes').value.trim(),
      })
    )
      return;
    kishtaClearForm(form);
    toast('Fiche de Kishta enregistrée.');
    return;
  }
  const title = $('kishta-story-title').value.trim();
  const text = $('kishta-story-text').value.trim();
  if (!title || !text) return toast('Ajoute une légende et une anecdote.');
  const entry = { date: kishtaToday(), title, text };
  if (!kishtaSave({ anecdotes: [...kishta.anecdotes, entry] })) return;
  kishtaClearForm(form);
  $('kishta-story-title').value = $('kishta-story-text').value = '';
  $('kishta-stories').innerHTML = kishtaStories();
  $('kishta-stories').scrollTop = 0;
  toast('Anecdote ajoutée au journal.');
});

let kishtaPhotoRequest = 0;
function kishtaChangePhoto(photo) {
  if (!kishtaSave({ photo })) return;
  if ($('kishta-portrait')) $('kishta-portrait').innerHTML = kishtaPortrait();
  else if (document.querySelector('[data-action="kishta-fed"]')) render();
  toast(photo ? 'Photo enregistrée sur cet appareil.' : 'Photo retirée.');
}
document.addEventListener('change', async (event) => {
  const input = event.target;
  if (input.id !== 'kishta-photo') return;
  const file = input.files?.[0];
  if (!file) return;
  input.value = '';
  if (!file.type.startsWith('image/')) return toast('Choisis une image.');
  const request = ++kishtaPhotoRequest;
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = src;
    });
    if (request !== kishtaPhotoRequest) return;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 320;
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    canvas
      .getContext('2d')
      .drawImage(
        img,
        (img.naturalWidth - side) / 2,
        (img.naturalHeight - side) / 2,
        side,
        side,
        0,
        0,
        320,
        320,
      );
    kishtaChangePhoto(canvas.toDataURL('image/jpeg', 0.8));
  } catch {
    if (request === kishtaPhotoRequest) toast('Photo illisible. Essaie un fichier JPEG ou PNG.');
  } finally {
    URL.revokeObjectURL(src);
  }
});

// Profil d’origine et vues de face et de dos pour les quatre orientations.
const kishtaAngles = ['Profil droit', 'Face', 'Profil gauche', 'Dos'];
let kishtaPaused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function kishtaHologram() {
  const side = kishta.angle % 2 === 0;
  const direction = kishtaAngles[kishta.angle];
  const head = `<path d="M92 73 L94 28 L115 43 Q130 39 145 43 L166 28 L168 73 Q166 99 130 102 Q96 99 92 73Z"/>`;
  const face = `<path d="M97 45 L108 51 M163 45 L152 51 M124 79 L130 84 L136 79 Z"/>
    <path d="M115 80 l-33 -5 M115 86 l-32 6 M145 80 l33 -5 M145 86 l32 6" stroke-width="1.5"/>
    <g fill="#baff9c" stroke="none"><circle cx="112" cy="68" r="4"/><circle cx="148" cy="68" r="4"/></g>`;
  const body = `<path d="M106 92 Q74 151 88 168 Q130 185 172 168 Q186 151 154 92"/>
    <path d="M107 129 L105 176 L122 176 L123 136 M153 129 L155 176 L138 176 L137 136"/>`;
  const tail = `<path class="catTail" d="M162 164 Q222 145 208 90 Q204 82 202 90" fill="none" stroke-width="10"/>`;
  const profile = `<path class="catTail" d="M173 124 Q233 122 213 56 Q201 35 196 58" fill="none" stroke-width="11"/>
    <ellipse cx="135" cy="122" rx="60" ry="36"/>
    <path class="catLegA" d="M96 145 L88 180 L104 180 L116 146Z"/>
    <path class="catLegB" d="M155 145 L150 180 L167 180 L173 140Z"/>
    <path d="M79 103 L57 91 L53 48 L75 63 L92 49 L115 91 L111 111Z"/>
    <path d="M63 88 Q78 82 92 90" fill="none" stroke-width="2"/>
    <g fill="#baff9c" stroke="none"><circle cx="68" cy="91" r="3.6"/><circle cx="96" cy="91" r="3.6"/></g>
    <path d="M81 102 l5 4 l5 -4" fill="none" stroke-width="2"/>
    <path d="M83 108 l-24 4 M90 108 l23 4" fill="none" stroke-width="1.5"/>`;
  return `<div class="biosCat" data-angle="${kishta.angle}" role="img" aria-label="Hologramme de Kishta, ${direction}">
    <svg viewBox="0 0 260 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs><linearGradient id="catFill" x1="0" x2="1" y1="0" y2="1">
        <stop stop-color="#51edff" stop-opacity=".36"/><stop offset="1" stop-color="#2da6d6" stop-opacity=".07"/>
      </linearGradient></defs>
      <ellipse cx="131" cy="181" rx="79" ry="9" fill="none" stroke="#55dfff" stroke-dasharray="6 5" opacity=".7"/>
      <g class="catWalk" fill="url(#catFill)" stroke="#78efff" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
        ${side ? profile : kishta.angle === 1 ? tail + body + head + face : head + body + tail}
      </g>
    </svg>
  </div><span class="biosHUD" aria-live="polite">${direction}</span>`;
}
function kishtaPauseLabel() {
  return kishtaPaused ? icon('play', 18) + ' Animer' : icon('pause', 18) + ' Pause';
}
function kishtaBios() {
  return `<div class="biosStage" id="kishta-stage" data-paused="${kishtaPaused}">${kishtaHologram()}</div>
    <div class="biosControls">
      <button class="btn" data-action="kishta-turn-left" aria-label="Pivoter Kishta vers la gauche">${icon('rotate-ccw')}</button>
      <button class="btn" data-action="kishta-pause">${kishtaPauseLabel()}</button>
      <button class="btn" data-action="kishta-turn-right" aria-label="Pivoter Kishta vers la droite">${icon('rotate-cw')}</button>
    </div>
    <div class="biosMood">
      ${icon('crown', 18)} Humeur royale · Sieste maximale · Territoire sous contrôle
    </div>
    <div class="sub">Ces humeurs fictives sont là pour le plaisir.</div>`;
}
function kishtaPage() {
  return (
    card('Pâtée', `<div id="kishta-meals">${kishtaMeals()}</div>`, true, 'kishtaPanel') +
    card('Profil de Kishta', kishtaProfile(), true, 'kishtaPanel') +
    card('Kishta BIOS · Hologramme', kishtaBios(), true, 'kishtaPanel') +
    card('Journal des anecdotes', kishtaJournal(), true, 'kishtaPanel')
  );
}
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action^="kishta-"]');
  if (!button) return;
  const action = button.dataset.action;
  switch (action) {
    case 'kishta-fed':
      kishtaFeed();
      break;
    case 'kishta-remove-meal': {
      const date = button.dataset.date;
      if (!confirm(`Supprimer la pâtée du ${kishtaDateLabel(date)} ?`)) return;
      kishtaUpdateMeals(
        kishta.history.filter((d) => d !== date),
        'Pâtée supprimée.',
      );
      break;
    }
    case 'kishta-delete-story': {
      const i = Number(button.dataset.index);
      if (!kishta.anecdotes[i] || !confirm('Supprimer cette anecdote du journal ?')) return;
      if (!kishtaSave({ anecdotes: kishta.anecdotes.filter((_, n) => n !== i) })) return;
      $('kishta-stories').innerHTML = kishtaStories();
      toast('Anecdote supprimée.');
      break;
    }
    case 'kishta-remove-photo':
      if (!confirm('Retirer la photo du profil de Kishta ?')) return;
      kishtaPhotoRequest++;
      kishtaChangePhoto('');
      break;
    case 'kishta-turn-left':
    case 'kishta-turn-right': {
      const angle = (kishta.angle + (action === 'kishta-turn-left' ? 3 : 1)) % 4;
      if (kishtaSave({ angle })) $('kishta-stage').innerHTML = kishtaHologram();
      break;
    }
    case 'kishta-pause':
      kishtaPaused = !kishtaPaused;
      $('kishta-stage').dataset.paused = kishtaPaused;
      button.innerHTML = kishtaPauseLabel();
      break;
  }
});
