// Cloudflare Worker. One private KV namespace HEALTH, three distinct random secrets.
const enc = new TextEncoder();
const fields = {
  step_count: ['steps', { count: 1, steps: 1 }],
  active_energy: ['active', { kcal: 1, cal: 1, kj: 1 / 4.184 }],
  apple_exercise_time: ['exercise', { min: 1, hr: 60, s: 1 / 60 }],
  walking_running_distance: ['distance', { km: 1, m: 0.001, mi: 1.609344 }],
  resting_heart_rate: ['rest', { 'count/min': 1, bpm: 1 }],
  walking_heart_rate_average: ['walkHR', { 'count/min': 1, bpm: 1 }],
  weight_body_mass: ['weight', { kg: 1, g: 0.001, lb: 0.45359237, lbs: 0.45359237 }],
  sleep_analysis: ['sleep', { hr: 60, h: 60, min: 1 }],
};
for (const [alias, key] of Object.entries({
  body_mass: 'weight_body_mass',
  weight: 'weight_body_mass',
  exercise_time: 'apple_exercise_time',
  walking_and_running_distance: 'walking_running_distance',
  walking_heart_rate: 'walking_heart_rate_average',
  active_energy_burned: 'active_energy',
}))
  fields[alias] = fields[key];
function number(metric, entry) {
  const [key, units] = fields[metric],
    scale = units[String(entry.units).toLowerCase()];
  const n = key === 'sleep' ? entry.totalSleep : (entry.qty ?? entry.Avg);
  if (typeof scale === 'number' && Number.isFinite(n) && n >= 0 && n * scale < 1e7)
    return Math.round(n * scale * 100) / 100;
}
const dayOf = (t) => new Date(t).toISOString().slice(0, 10);
function date(text) {
  const d = String(text).slice(0, 10);
  const time = Date.parse(d);
  if (
    !Number.isFinite(time) ||
    dayOf(time) !== d ||
    Math.abs(time - Date.now()) > 31 * 86400000 ||
    time > Date.now() + 86400000
  )
    return null;
  return d;
}
// Un envoi contient tous les totaux disponibles d'une même journée.
// Les marqueurs de fin d’entraînement sont indépendants des mesures.
function shortcut(payload) {
  const d = date(payload.date);
  if (!d || d !== payload.date) throw Error();
  const at = Date.now();
  if (payload.activite !== undefined) {
    const kinds = {
      course: ['r', 'Running'],
      velo: ['b', 'Cycling'],
      musculation: ['s', 'TraditionalStrengthTraining'],
    };
    if (typeof payload.activite !== 'string' || !Object.hasOwn(kinds, payload.activite)) throw Error();
    const [prefix, kind] = kinds[payload.activite];
    const session = { date: d, start: at, kind, minutes: null, marker: true };
    return new Map([[prefix + d, { date: d, at, sessions: [session] }]]);
  }
  const row = { date: d, at };
  const mappings = {
    pas: 'steps',
    kcal: 'active',
    exercice: 'exercise',
    km: 'distance',
    repos: 'rest',
    marche: 'walkHR',
    kg: 'weight',
    sommeil: 'sleep',
  };
  for (const [name, field] of Object.entries(mappings)) {
    const value = payload[name];
    if (value == null || value === '') continue;
    const n =
      typeof value === 'number'
        ? value
        : typeof value === 'string' && /^\d+(?:[.,]\d+)?$/.test(value)
          ? Number(value.replace(',', '.'))
          : NaN;
    if (!Number.isFinite(n) || n < 0 || n > 1e7 || (['exercise', 'sleep'].includes(field) && n > 1440))
      throw Error();
    row[field] = Math.round(n * 100) / 100;
  }
  if (Object.keys(row).length === 2) throw Error();
  return new Map([['m' + d, row]]);
}
function normalize({ metrics = [], workouts = [] }) {
  const parts = new Map(),
    now = Date.now();
  for (const m of metrics) {
    if (!Object.hasOwn(fields, m.name)) continue;
    for (const entry of m.data) {
      const d = date(entry.date),
        n = number(m.name, { ...entry, units: entry.units || m.units });
      if (!d || n == null) continue;
      const key = 'm' + d,
        row = parts.get(key) || { date: d, at: now };
      const field = fields[m.name][0];
      if (field in row && row[field] !== n) throw Error('Use daily totals');
      row[field] = n;
      parts.set(key, row);
    }
  }
  for (const w of workouts) {
    const d = date(w.start),
      start = Date.parse(
        String(w.start)
          .replace(' ', 'T')
          .replace(/ ([+-]\d\d)(\d\d)$/, '$1:$2'),
      );
    if (
      !d ||
      !Number.isFinite(start) ||
      !Number.isFinite(w.duration) ||
      w.duration <= 0 ||
      w.duration > 604800
    )
      continue;
    const kind =
      String(w.name)
        .replace(/[^a-zA-Z]/g, '')
        .slice(0, 50) || 'Other';
    const key = 'w' + d,
      row = parts.get(key) || { date: d, at: now, sessions: [] };
    if (!row.sessions.some((x) => x.kind === kind && x.start === start))
      row.sessions.push({
        date: d,
        kind,
        start,
        minutes: Math.round(w.duration / 6) / 10,
        distance: number('walking_running_distance', w.distance || {}),
        active: number('active_energy', w.activeEnergyBurned || w.activeEnergy || {}),
        hr: number('resting_heart_rate', w.avgHeartRate || {}),
      });
    parts.set(key, row);
  }
  return parts;
}
async function cryptKey(secret) {
  return crypto.subtle.importKey(
    'raw',
    Uint8Array.from(secret.match(/../g), (v) => parseInt(v, 16)),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt'],
  );
}
async function seal(key, name, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: enc.encode(name) },
      key,
      enc.encode(JSON.stringify(value)),
    ),
  );
  return btoa(Array.from([...iv, ...bytes], (c) => String.fromCharCode(c)).join(''));
}
async function open(key, name, data) {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  return JSON.parse(
    new TextDecoder().decode(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: enc.encode(name) },
        key,
        bytes.slice(12),
      ),
    ),
  );
}
export default {
  async fetch(req, env) {
    const headers = {
      'Cache-Control': 'private, no-store',
      Vary: 'Origin',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization',
    };
    const respond = (status, obj) => Response.json(obj, { status, headers });
    // Codes fixes uniquement, sans données reçues ni détails internes.
    const fail = (status, erreur) => respond(status, { status, erreur });
    const origin = req.headers.get('Origin');
    if (origin && origin !== env.JARVIS_ORIGIN) return fail(403, 'ORIGINE');
    if (origin) headers['Access-Control-Allow-Origin'] = origin;
    const url = new URL(req.url);
    if (url.pathname !== '/health' || url.search) return fail(404, 'ADRESSE');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const write = req.method === 'POST';
    if (!write && req.method !== 'GET') return fail(405, 'METHODE');
    const secrets = [env.READ_TOKEN, env.WRITE_TOKEN, env.STORAGE_KEY];
    if (
      !env.HEALTH ||
      !env.JARVIS_ORIGIN ||
      new Set(secrets).size !== 3 ||
      !secrets.every((s) => /^[a-f0-9]{64}$/.test(s))
    )
      return fail(503, 'CONFIGURATION');
    const token = 'Bearer ' + (write ? env.WRITE_TOKEN : env.READ_TOKEN);
    const auth = req.headers.get('authorization') || '';
    if (!auth) return fail(401, 'AUTORISATION_ABSENTE');
    if (!/^Bearer [a-f0-9]{64}$/.test(auth)) return fail(401, 'FORMAT_BEARER');
    const bytes = enc.encode(auth);
    if (bytes.length !== token.length || !crypto.subtle.timingSafeEqual(bytes, enc.encode(token)))
      return fail(401, write ? 'CLE_ECRITURE' : 'CLE_LECTURE');
    try {
      const key = await cryptKey(env.STORAGE_KEY);
      if (write) {
        if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
          return fail(415, 'TYPE_JSON');
        if (+req.headers.get('content-length') > 4000000) return fail(413, 'TAILLE');
        let parts, body;
        try {
          body = await req.json();
        } catch {
          return fail(400, 'JSON_INVALIDE');
        }
        try {
          if (body.data === undefined && (!body.date || date(body.date) !== body.date))
            return fail(422, 'DATE');
          const data = body.data;
          parts = data === undefined ? shortcut(body) : normalize(data);
          if (
            !parts.size &&
            (data.metrics?.length || data.workouts?.length || (!data.metrics && !data.workouts))
          )
            return fail(422, 'DONNEES');
        } catch {
          return fail(422, 'DONNEES');
        }
        for (const [name, value] of parts) {
          await env.HEALTH.put(name, await seal(key, name, value), { expirationTtl: 30 * 86400 });
        }
        return respond(200, { accepted: parts.size });
      }
      const names = [];
      for (let i = -1; i < 30; i++)
        for (const type of ['m', 'w', 'r', 'b', 's']) names.push(type + dayOf(Date.now() - i * 86400000));
      // Workers KV accepte au maximum 100 clés par appel.
      const pages = await Promise.all(
        [names.slice(0, 80), names.slice(80)].map((batch) => env.HEALTH.get(batch, { type: 'text' })),
      );
      const values = new Map([...pages[0], ...pages[1]]);
      const rows = new Map(),
        workouts = [];
      let measured = 0,
        trained = 0;
      for (const [name, data] of values) {
        if (!data) continue;
        const { sessions, at, date, ...metrics } = await open(key, name, data);
        if (sessions) {
          workouts.push(...sessions);
          trained = Math.max(trained, at);
        } else measured = Math.max(measured, at);
        rows.set(date, { date, ...rows.get(date), ...metrics });
      }
      const days = [...rows.values()].sort((a, b) => b.date.localeCompare(a.date));
      return respond(200, {
        jarvis: 1,
        days,
        workouts: workouts
          .filter(
            (w) =>
              !w.marker ||
              !workouts.some((other) => !other.marker && other.kind === w.kind && other.date === w.date),
          )
          .sort((a, b) => b.start - a.start),
        measured,
        trained,
      });
    } catch {
      return fail(503, 'STOCKAGE');
    }
  },
};
