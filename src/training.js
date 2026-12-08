export const uid = () => crypto.randomUUID();
export const dayKey = (date = new Date()) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const readableDate = (date) => new Intl.DateTimeFormat('en', {month: 'short', day: 'numeric'}).format(new Date(`${date}T12:00:00`));
export const nameKey = (name) => name.toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const format = (number) => new Intl.NumberFormat('en', {maximumFractionDigits: 2}).format(number);
export const byRecent = (a, b) => b.date.localeCompare(a.date) || b.finishedAt.localeCompare(a.finishedAt);
export const setKg = (set, unit) => set.weight * (unit === 'lb' ? 0.45359237 : 1);
export const displayWeight = (kg, unit) => Math.round((unit === 'lb' ? kg / 0.45359237 : kg) * 100) / 100;

export const example = `# Strength Foundations
## Day 1: Upper Body
| Exercise | Sets | Reps |
| --- | --- | --- |
| Barbell Bench Press | 3 | 6–8 |
| Lat Pulldown | 3 | 8–12 |
| Dumbbell Shoulder Press | 3 | 8–12 |
## Day 2: Lower Body
- Back Squat — 3 x 6–8
- Romanian Deadlift — 3 x 8–10
- Leg Press — 3 x 10–12`;

export const importPrompt = `Convert my existing workout program into Markdown for Repform. Use # Program Name, then ## Day 1: Workout Name for every training day. Use an Exercise | Sets | Reps | Notes table for each day. Preserve set and rep ranges, per-side targets, exercise order and coaching cues. Use > at the start of each separate note. Return only the plan.`;

const normaliseRange = (value) => String(value ?? '').trim().replace(/\s*[–—−-]\s*/g, '–');
const setPattern = /^(\d{1,2})(?:–(\d{1,2}))?$/;
const repPattern = /^(\d{1,3})(?:–(\d{1,3}))?\s*(?:(?:\/|per\s+|each\s+)(side|leg|arm))?$/i;

function exercise(name, sets, reps, notes = '') {
  const setTarget = normaliseRange(sets).match(setPattern);
  const repTarget = normaliseRange(reps).match(repPattern);
  if (typeof name !== 'string' || !name.trim() || name.length > 100 || !setTarget || !repTarget) return null;
  const minSets = Number(setTarget[1]);
  const maxSets = Number(setTarget[2] || minSets);
  const minReps = Number(repTarget[1]);
  const maxReps = Number(repTarget[2] || minReps);
  if (minSets < 1 || maxSets < minSets || maxSets > 50 || minReps < 1 || maxReps < minReps) return null;
  return {
    id: uid(), name: name.trim(), sets: minSets, ...(maxSets > minSets && {maxSets}),
    reps: repTarget[2] ? `${minReps}–${maxReps}` : String(minReps),
    ...(repTarget[3] && {repSide: repTarget[3].toLowerCase()}),
    ...(typeof notes === 'string' && notes.trim() && {notes: notes.trim()}),
  };
}

const clean = (value) => value.replace(/[*_`]/g, '').trim();
const skipLine = (line) => /^\s*(?:$|```|---+$|\|?\s*[:-]+\s*\|)/i.test(line);
const colonNumbers = /^(.*?)[\s:–—-]+(\d{1,2}(?:\s*[-–—]\s*\d{1,2})?)\s*(?:[x×*]|sets?\s*(?:of|[x×,])?)\s*(\d{1,3}(?:\s*[-–—]\s*\d{1,3})?(?:\s*(?:\/|per\s+)\s*(?:side|leg|arm))?)(?:\s*reps?)?(?:\s*\(([^)]*)\))?\s*$/i;

export const setTargetText = (item) => item.maxSets ? `${item.sets}–${item.maxSets}` : String(item.sets);
export const repTargetText = (item) => `${item.reps}${item.repSide ? ` / ${item.repSide}` : ''}`;

export function matchingPlan(plans, incoming) {
  const normalize = (value) => (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const notes = (lines = []) => lines.map(normalize).filter(Boolean);
  const signature = (plan) => JSON.stringify([
    notes(plan.notes),
    plan.days.map((day) => [normalize(day.name), notes(day.notes), day.exercises.map((item) => [
      normalize(item.name), item.sets, item.maxSets ?? item.sets, normalize(item.reps), normalize(item.repSide), normalize(item.notes),
    ])]),
  ]);
  const target = signature(incoming);
  return plans.find((plan) => signature(plan) === target);
}

export function validSet(set) {
  return String(set.weight ?? '').trim() !== '' && Number.isFinite(Number(set.weight)) && Number(set.weight) >= 0 && Number(set.weight) <= 10000
    && /^\d{1,3}$/.test(set.reps) && Number(set.reps) > 0;
}

export function enteredSet(set, previous, previousUnit, unit) {
  if (set.done) return true;
  if (String(set.weight ?? '') === '' && String(set.reps ?? '') === '') return false;
  if (typeof set.edited === 'boolean') return set.edited;
  return !previous || Number(set.weight) !== displayWeight(setKg(previous, previousUnit), unit) || Number(set.reps) !== Number(previous.reps);
}

export function prepareWorkout(draft, sessions) {
  const exercises = [];
  for (const item of draft.exercises) {
    if (item.skipped) { exercises.push({...item, entries: []}); continue; }
    const last = latestExercise(sessions, item.name);
    const entries = [];
    for (const [index, set] of item.entries.entries()) {
      if (!enteredSet(set, last?.previous.entries[index], last?.session.unit, draft.unit)) continue;
      if (!validSet(set)) return {invalid: {name: item.name, set: index + 1}};
      entries.push({id: set.id, weight: Number(set.weight), reps: Number(set.reps)});
    }
    if (entries.length) exercises.push({...item, entries});
  }
  return {exercises};
}

export function parsePlan(input) {
  const source = input.trim();
  if (!source) throw new Error('Paste a workout plan or choose a file first.');
  if (source.length > 150000) throw new Error('This plan is too large. Import up to 150,000 characters at a time.');
  const warnings = [];
  const notes = [];
  let name = 'Imported program';
  let days = [];
  const json = source.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  if (json.startsWith('{') || json.startsWith('[')) {
    let data;
    try { data = JSON.parse(json); } catch { throw new Error('The JSON could not be read. Check the file or paste the Markdown version.'); }
    name = data?.name || data?.title || name;
    const workouts = Array.isArray(data) ? data : data?.days ?? data?.workouts;
    if (!Array.isArray(workouts)) throw new Error('JSON must contain a days array with workouts and exercises.');
    days = workouts.map((day, index) => ({id: uid(), name: String(day?.name || day?.title || `Day ${index + 1}`).trim(), exercises: (Array.isArray(day?.exercises) ? day.exercises : []).flatMap((item) => {
      const parsed = exercise(item?.name || item?.exercise, item?.sets, item?.reps, item?.notes);
      if (!parsed) warnings.push(`${day?.name || `Day ${index + 1}`} · ${item?.name || 'Invalid exercise'}`);
      return parsed ? [parsed] : [];
    })}));
  } else {
    let day;
    let setColumn = 1;
    let repColumn = 2;
    let notesColumn = -1;
    const addDay = (label) => {
      day = {id: uid(), name: label, exercises: []};
      days.push(day);
      setColumn = 1;
      repColumn = 2;
      notesColumn = -1;
    };
    for (const raw of source.split(/\r?\n/)) {
      const line = raw.trim().replace(/^[-•+]\s+|^\d+[.)]\s+/, '');
      if (skipLine(line)) continue;
      if (line.startsWith('>')) {
        const target = day ? day.notes ??= [] : notes;
        target.push(line.replace(/^>\s?/, ''));
        continue;
      }
      const full = clean(line);
      const cells = full.replace(/^\||\|$/g, '').split('|').map((value) => value.trim());
      if (cells.length >= 3 && /^exercise(?: name)?$/i.test(cells[0])) {
        const setsIndex = cells.findIndex((value) => /^sets?$/i.test(value));
        const repsIndex = cells.findIndex((value) => /^(?:target )?reps?$/i.test(value));
        if (!day) addDay('Workout 1');
        if (setsIndex > 0 && repsIndex > 0) {setColumn = setsIndex; repColumn = repsIndex;}
        notesColumn = cells.findIndex((value) => /^(?:execution focus|notes?|cues?|instructions?)$/i.test(value));
        continue;
      }
      const match = full.match(colonNumbers);
      const parsed = cells.length >= 3 ? exercise(cells[0], cells[setColumn], cells[repColumn], cells[notesColumn]) : match && exercise(match[1], match[2], match[3], match[4]);
      if (parsed) {
        if (!day) addDay('Workout 1');
        day.exercises.push(parsed);
        continue;
      }
      const headline = full.match(/^(#{1,6})\s+(.+)$/);
      if (headline?.[1] === '#' && !day && !/^day\s+\d/i.test(headline[2])) {
        name = headline[2];
      } else if (headline || /^(?:day\s+\d+|(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|(?:upper|lower|push|pull|legs|full.body)\s*(?:body|day)?\s*[a-d]?$)/i.test(full)) {
        addDay((headline?.[2] || full).replace(/:$/, ''));
      } else {
        warnings.push(raw.trim().slice(0, 130));
      }
    }
  }
  const empty = days.filter((day) => !day.exercises.length);
  warnings.push(...empty.map((day) => `${day.name} (no strength exercises found)`));
  days = days.filter((day) => day.exercises.length);
  if (!days.length) throw new Error('No exercises found. Try a line like “Bench Press — 3 x 8–12” or use the ChatGPT prompt.');
  if (days.length > 70 || days.some((day) => day.exercises.length > 60)) throw new Error('Split this program into smaller plans of up to 70 days and 60 exercises per day.');
  return {plan: {id: uid(), name: String(name).trim().slice(0, 100) || 'Imported program', days, ...(notes.length && {notes}), createdAt: new Date().toISOString()}, warnings};
}

export function latestExercise(sessions, name) {
  const key = nameKey(name);
  for (const session of sessions) {
    const previous = session.exercises.find((item) => !item.skipped && nameKey(item.name) === key && item.entries.length);
    if (previous) return {session, previous};
  }
  return null;
}

export function makeExercise(spec, sessions, unit) {
  const last = latestExercise(sessions, spec.name);
  return {...spec, skipped: false, entries: Array.from({length: spec.sets}, (_, index) => {
    const before = last?.previous.entries[index];
    return {id: uid(), weight: before ? String(displayWeight(setKg(before, last.session.unit), unit)) : '', reps: before ? String(before.reps) : '', done: false, edited: false};
  })};
}

export function logVolume(session) {
  return session.exercises.reduce((all, item) => all + item.entries.reduce((total, set) => total + setKg(set, session.unit) * set.reps, 0), 0);
}

export function liftHistory(sessions, name) {
  return [...sessions].sort((a, b) => byRecent(b, a)).flatMap((session) => {
    const sets = session.exercises.filter((item) => nameKey(item.name) === nameKey(name)).flatMap((item) => item.entries);
    if (!sets.length) return [];
    const best = [...sets].sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0];
    return [{id: session.id, date: session.date, weight: setKg(best, session.unit), reps: best.reps}];
  });
}
