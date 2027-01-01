'use strict';
// Lecture incrémentale dans un worker local. Aucun document XML complet,
// trajet GPS, identifiant d’appareil ou dossier clinique n’est conservé.
importScripts('assets/fflate.js');
const daily = new Map(),
  workouts = new Map();
let partial = '',
  workout = null,
  size = 0,
  root = false,
  closed = false,
  latest = '';
const types = {
  StepCount: 'steps',
  ActiveEnergyBurned: 'active',
  AppleExerciseTime: 'exercise',
  RestingHeartRate: 'rest',
  WalkingHeartRateAverage: 'walkHR',
  BodyMass: 'weight',
  DistanceWalkingRunning: 'distance',
  SleepAnalysis: 'sleep',
};
function attrs(tag) {
  const result = Object.create(null);
  for (const m of tag.matchAll(/([\w:]+)\s*=\s*"([^"]*)"/g)) result[m[1]] = m[2];
  return result;
}
function dateKey(a) {
  const day = a?.slice(0, 10);
  if (
    !/^\d{4}-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    return '';
  return day;
}
function timestamp(s) {
  return Date.parse(s?.replace(' ', 'T').replace(/ ([+-]\d\d)(\d\d)$/, '$1:$2'));
}
function bucket(day) {
  if (!daily.has(day)) {
    if (daily.size > 30000) throw Error('Trop de dates différentes.');
    daily.set(day, { date: day });
  }
  if (day > latest) latest = day;
  return daily.get(day);
}
function measure(value, unit, key) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || !value) return;
  const scale = {
    distance: { km: 1, mi: 1.609344, m: 0.001 },
    active: { kcal: 1, Cal: 1, kJ: 1 / 4.184, J: 1 / 4184 },
    weight: { kg: 1, lb: 0.45359237, g: 0.001 },
    exercise: { min: 1, s: 1 / 60, hr: 60, h: 60 },
    rest: { 'count/min': 1, bpm: 1 },
    walkHR: { 'count/min': 1, bpm: 1 },
    steps: { count: 1 },
  }[key]?.[unit];
  if (typeof scale === 'number') return n * scale;
}
function record(tag) {
  const identifier = tag.match(/\btype="HK(?:Quantity|Category)TypeIdentifier(\w+)"/)?.[1];
  if (!Object.hasOwn(types, identifier)) return;
  const key = types[identifier];
  const a = attrs(tag),
    day = dateKey(key === 'sleep' ? a.endDate : a.startDate);
  if (!day) return;
  if (key === 'sleep') {
    if (!/SleepAnalysisAsleep/.test(a.value)) return;
    const start = timestamp(a.startDate),
      end = timestamp(a.endDate);
    if (end > start && end - start <= 86400000) (bucket(day).sleepSpans ??= []).push([start, end]);
    return;
  }
  const n = measure(a.value, a.unit, key);
  if (n == null) return;
  const data = bucket(day);
  if (['weight', 'rest', 'walkHR'].includes(key)) {
    if (!data[key] || a.startDate > data[key].time) data[key] = { time: a.startDate, value: n };
  } else {
    // Ne pas additionner les pas de l’iPhone et de l’Apple Watch.
    const sums = (data[key] ??= new Map()),
      source = a.sourceName || '';
    sums.set(source, (sums.get(source) || 0) + n);
  }
}
function parseTag(tag) {
  if (tag.startsWith('<HealthData')) {
    root = true;
    return;
  }
  if (tag === '</HealthData>') {
    closed = true;
    return;
  }
  if (!root) return;
  if (tag.startsWith('<Record ')) {
    record(tag);
    return;
  }
  if (tag.startsWith('<ActivitySummary ')) {
    const a = attrs(tag),
      day = dateKey(a.dateComponents);
    if (day) {
      const active = measure(a.activeEnergyBurned, a.activeEnergyBurnedUnit, 'active');
      const exercise = measure(a.appleExerciseTime, 'min', 'exercise');
      if (active != null || exercise != null) bucket(day).summary = { active, exercise };
    }
    return;
  }
  if (tag.startsWith('<Workout ')) {
    const a = attrs(tag),
      date = dateKey(a.startDate),
      start = timestamp(a.startDate),
      end = timestamp(a.endDate);
    const kind = a.workoutActivityType?.replace(/^HKWorkoutActivityType/, '');
    const duration = measure(a.duration, a.durationUnit, 'exercise') ?? (end - start) / 60000;
    if (
      !date ||
      !kind ||
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      end <= start ||
      !(duration > 0 && duration <= 10080)
    )
      return;
    workout = {
      date,
      start,
      kind,
      minutes: Math.round(duration * 10) / 10,
      distance: measure(a.totalDistance, a.totalDistanceUnit, 'distance'),
      active: measure(a.totalEnergyBurned, a.totalEnergyBurnedUnit, 'active'),
    };
    if (!tag.endsWith('/>')) return;
  }
  if (workout && tag.startsWith('<WorkoutStatistics ')) {
    const a = attrs(tag);
    if (/Distance/.test(a.type) && workout.distance == null)
      workout.distance = measure(a.sum, a.unit, 'distance');
    if (/ActiveEnergyBurned/.test(a.type))
      workout.active = measure(a.sum, a.unit, 'active') ?? workout.active;
    if (/HeartRate$/.test(a.type)) workout.hr = measure(a.average, a.unit, 'rest');
  }
  if (workout && (tag === '</Workout>' || tag.startsWith('<Workout '))) {
    const key = workout.kind + '-' + workout.start;
    workouts.set(key, workout);
    bucket(workout.date);
    workout = null;
  }
}
const decoder = new TextDecoder();
function consume(chunk, final) {
  size += chunk.length;
  if (size > 4 * 1024 ** 3) throw Error('Export décompressé trop volumineux.');
  const s = partial + decoder.decode(chunk, { stream: !final });
  const end = s.lastIndexOf('>') + 1;
  partial = s.slice(end);
  if (partial.length > 1024 * 1024) throw Error('Format XML non reconnu.');
  for (const tag of s
    .slice(0, end)
    .matchAll(/<\/?(?:HealthData|Record|ActivitySummary|Workout|WorkoutStatistics)\b[^>]*>/g))
    parseTag(tag[0]);
}
function result() {
  if (!root || !closed || !latest) throw Error('Aucune donnée Santé compatible ou fichier incomplet.');
  const from = new Date(Date.parse(latest) - 364 * 86400000).toISOString().slice(0, 10);
  const days = [];
  for (const d of daily.values()) {
    if (d.date < from) continue;
    const row = { date: d.date };
    for (const key of Object.values(types)) {
      const raw = d[key];
      const value = d.summary?.[key] ?? (raw instanceof Map ? Math.max(...raw.values()) : raw?.value);
      if (Number.isFinite(value)) row[key] = Math.round(value * 100) / 100;
    }
    if (d.sleepSpans) {
      let until = 0,
        total = 0;
      for (const [a, b] of d.sleepSpans.sort((a, b) => a[0] - b[0])) {
        total += Math.max(0, b - Math.max(until, a));
        until = Math.max(until, b);
      }
      row.sleep = Math.round(total / 60000);
    }
    days.push(row);
  }
  return {
    days: days.sort((a, b) => b.date.localeCompare(a.date)),
    workouts: [...workouts.values()].filter((w) => w.date >= from).sort((a, b) => b.start - a.start),
    latest,
  };
}
self.onmessage = async ({ data: file }) => {
  try {
    const header = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    let zip,
      found = false,
      done = false;
    if (header[0] === 80 && header[1] === 75) {
      zip = new fflate.Unzip((entry) => {
        if (found || !/(^|\/)export[^/]*\.xml$/i.test(entry.name) || /cda/i.test(entry.name)) return;
        found = true;
        entry.ondata = (err, bytes, last) => {
          if (err) throw err;
          consume(bytes, last);
          done = last;
        };
        entry.start();
      });
      zip.register(fflate.UnzipInflate);
    }
    const block = 128 * 1024;
    let previous = -1;
    for (let offset = 0; offset < file.size && !done; offset += block) {
      const bytes = new Uint8Array(await file.slice(offset, offset + block).arrayBuffer());
      const last = offset + bytes.length >= file.size;
      if (zip) zip.push(bytes, last);
      else consume(bytes, last);
      const progress = Math.floor((100 * (offset + bytes.length)) / file.size);
      if (progress !== previous) {
        postMessage({ progress });
        previous = progress;
      }
    }
    if (zip && !done) throw Error('Le ZIP ne contient pas d’export Santé complet.');
    postMessage({ result: result() });
  } catch (e) {
    postMessage({
      error: /^(Aucune|Le ZIP|Export|Format|Trop)/.test(e.message)
        ? e.message
        : 'Fichier illisible. Sélectionne le ZIP ou le XML exporté par Santé.',
    });
  }
};
