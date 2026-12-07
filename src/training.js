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

export const importPrompt = `Convert my existing workout program into Markdown for Repform. Use # Program Name, then ## Day 1: Workout Name for every training day. Put each strength exercise on its own line as - Exercise Name — 3 x 8–12 (replace the numbers with the prescribed sets and reps). Preserve workout order. Return only the plan. Omit rest days and exercises prescribed only by time.`;

function exercise(name, sets, reps) {
  const target = String(reps).trim().replace(/\s*[–—-]\s*/g, '–');
  const count = Number(sets);
  const limits = target.split('–').map(Number);
  if (typeof name !== 'string' || !name.trim() || name.length > 100 || !Number.isInteger(count) || count < 1 || count > 50 || !/^\d{1,3}(?:–\d{1,3})?$/.test(target) || limits[0] < 1 || limits.at(-1) < limits[0]) return null;
  return {id: uid(), name: name.trim(), sets: count, reps: target};
}

const clean = (value) => value.replace(/[*_`]/g, '').trim();
const skipLine = (line) => /^\s*(?:$|```|---+$|\|?\s*[:-]+\s*\|)/i.test(line);
const colonNumbers = /^(.*?)[\s:–—-]+(\d{1,2})\s*(?:[x×*]|sets?\s*(?:of|[x×,])?)\s*(\d{1,3}(?:\s*[-–—]\s*\d{1,3})?)(?:\s*reps?)?(?:\s*\([^)]*\))?\s*$/i;

export function parsePlan(input) {
  const source = input.trim();
  if (!source) throw new Error('Paste a workout plan or choose a file first.');
  if (source.length > 150000) throw new Error('This plan is too large. Import up to 150,000 characters at a time.');
  const warnings = [];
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
      const parsed = exercise(item?.name || item?.exercise, item?.sets, item?.reps);
      if (!parsed) warnings.push(`${day?.name || `Day ${index + 1}`} · ${item?.name || 'Invalid exercise'}`);
      return parsed ? [parsed] : [];
    })}));
  } else {
    let day;
    let setColumn = 1;
    let repColumn = 2;
    const addDay = (label) => {
      day = {id: uid(), name: label, exercises: []};
      days.push(day);
      setColumn = 1;
      repColumn = 2;
    };
    for (const raw of source.split(/\r?\n/)) {
      const line = raw.trim().replace(/^[-•+]\s+|^\d+[.)]\s+/, '');
      if (skipLine(line)) continue;
      const full = clean(line);
      const cells = full.replace(/^\||\|$/g, '').split('|').map((value) => value.trim());
      if (cells.length >= 3 && /^exercise(?: name)?$/i.test(cells[0])) {
        const setsIndex = cells.findIndex((value) => /^sets?$/i.test(value));
        const repsIndex = cells.findIndex((value) => /^(?:target )?reps?$/i.test(value));
        if (!day) addDay('Workout 1');
        if (setsIndex > 0 && repsIndex > 0) {setColumn = setsIndex; repColumn = repsIndex;}
        continue;
      }
      const match = full.match(colonNumbers);
      const parsed = cells.length >= 3 ? exercise(cells[0], cells[setColumn], cells[repColumn]) : match && exercise(match[1], match[2], match[3]);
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
  return {plan: {id: uid(), name: String(name).trim().slice(0, 100) || 'Imported program', days, createdAt: new Date().toISOString()}, warnings};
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
    return {id: uid(), weight: before ? String(displayWeight(setKg(before, last.session.unit), unit)) : '', reps: before ? String(before.reps) : '', done: false};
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
