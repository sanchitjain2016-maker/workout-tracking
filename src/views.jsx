import React, {useEffect, useState} from 'react';
import {Activity, ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronDown, ClipboardList, Copy, Dumbbell, History, Pencil, Plus, SkipForward, Target, Trash2, TrendingUp, Upload, X} from 'lucide-react';
import {byRecent, dayKey, displayWeight, enteredSet, example, format, importPrompt, latestExercise, liftHistory, logVolume, matchingPlan, nameKey, parsePlan, readableDate, repTargetText, setKg, setTargetText, uid, validSet} from './training';
import {fileTypes, readPlanFile} from './plan-files';
import {RestTimer} from './RestTimer';

export function Action({children, icon: Icon, variant = 'primary', className = '', ...props}) {
  return <button className={`button ${variant} ${className}`} {...props}>{Icon && <Icon size={17} aria-hidden="true"/>}{children}</button>;
}

export function Empty({icon: Icon = Dumbbell, title, text, children}) {
  return <div className="empty"><span className="tile"><Icon size={21}/></span><h3>{title}</h3>{text && <p>{text}</p>}{children}</div>;
}

function Metric({icon: Icon, label, value, unit, caption}) {
  return <article className="panel metric"><div className="metric-head"><span className="tile"><Icon size={19}/></span><span>{label}</span></div><strong>{value}{unit && <small> {unit}</small>}</strong><div className="muted metric-cap">{caption}</div></article>;
}

function weekDates() {
  const start = new Date();
  start.setDate(start.getDate() - (start.getDay() + 6) % 7);
  return Array.from({length: 7}, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return {key: dayKey(date), label: date.toLocaleDateString('en', {weekday: 'short'}), number: date.getDate()};
  });
}

function SessionList({sessions, unit, onOpen}) {
  return <div className="item-list">{sessions.map((session) => <button key={session.id} className="list-item" onClick={() => onOpen(session)}><span className="tile"><Dumbbell size={18}/></span><span className="grow"><strong>{session.name}</strong><small>{readableDate(session.date)} · {session.exercises.reduce((sum, item) => sum + item.entries.length, 0)} sets</small></span><span className="list-end">{format(displayWeight(logVolume(session), unit))} {unit}<ArrowUpRight size={15}/></span></button>)}</div>;
}

export function Dashboard({sessions, plans, draft, unit, character, onNew, onImport, onPage, onOpen}) {
  const week = weekDates();
  const weekly = sessions.filter((session) => session.date >= week[0].key && session.date <= week[6].key);
  const recent = [...sessions].sort(byRecent).slice(0, 3);
  const weekWeight = weekly.reduce((sum, session) => sum + logVolume(session), 0);
  const weekSets = weekly.flatMap((session) => session.exercises).reduce((sum, item) => sum + item.entries.length, 0);
  return <>
    <div className="page-head dashboard-head"><div><p className="eyebrow"><span className="status-dot"/>{new Date().toLocaleDateString('en', {weekday: 'long', month: 'long', day: 'numeric'})}</p><h1>Your training</h1><p>Log your lifts. See how far you’ve come.</p></div><Action icon={Plus} onClick={onNew}>{draft ? 'Resume workout' : 'Log workout'}</Action></div>
    <section className="hero" aria-label="Next workout"><div className="hero-art" aria-hidden="true"><img key={character.name} src={character.image} referrerPolicy="no-referrer" alt="" onError={(event) => {event.currentTarget.hidden = true;}}/></div><a className="art-credit" href={character.source} target="_blank" rel="noreferrer">{character.character} <ArrowUpRight size={13}/></a><div className="hero-copy"><span className="hero-tag"><Dumbbell size={15}/> TRAINING LOG</span><h2>{draft ? 'Pick up where you left off.' : 'Ready to lift?'}</h2><p>{draft ? draft.name : 'Start a workout or train from your own program.'}</p><div className="actions"><Action onClick={onNew}>{draft ? 'Resume workout' : 'Start workout'}<ArrowRight size={17}/></Action><Action variant="ghost" icon={Upload} onClick={onImport}>Import plan</Action></div></div></section>
    <div className="section-title"><h2>This week</h2><button className="text-link" onClick={() => onPage('Progress')}>View progress <ArrowUpRight size={15}/></button></div>
    <div className="metric-grid"><Metric icon={CalendarDays} label="Workouts" value={weekly.length} caption="Sessions completed"/><Metric icon={Dumbbell} label="Training volume" value={format(displayWeight(weekWeight, unit))} unit={unit} caption="Weight × reps"/><Metric icon={Target} label="Working sets" value={weekSets} caption="Sets logged"/></div>
    <div className="dashboard-grid">
      <section className="panel dashboard-card"><div className="section-title"><h2>Training week</h2><span className="muted">{readableDate(week[0].key)} – {readableDate(week[6].key)}</span></div><div className="week">{week.map((day) => <div className={`week-day ${day.key === dayKey() ? 'today' : ''} ${weekly.some((session) => session.date === day.key) ? 'trained' : ''}`} key={day.key}><span>{day.label}</span><b>{day.number}</b></div>)}</div><div className="week-foot"><span className="status-dot"/>{weekly.length ? `${weekly.length} ${weekly.length === 1 ? 'session' : 'sessions'} this week` : 'Your logged workouts will appear here'}</div></section>
      <section className="panel dashboard-card"><div className="section-title"><h2>Recent workouts</h2><button className="text-link" onClick={() => onPage('History')}>History <ArrowUpRight size={15}/></button></div>{recent.length ? <SessionList sessions={recent} unit={unit} onOpen={onOpen}/> : <Empty icon={History} title="No workouts yet" text="Finish your first workout to see it here."/>}</section>
    </div>
    {!!plans.length && <div className="section-title plan-shortcut"><span>{plans.length} saved {plans.length === 1 ? 'program' : 'programs'}</span><button className="text-link" onClick={() => onPage('Program')}>Open programs <ArrowRight size={15}/></button></div>}
  </>;
}

function PlanNotes({lines, label}) {
  if (!lines?.length) return null;
  return <details className="notice plan-notes"><summary>{label}</summary>{lines.map((line, index) => line && <p key={index}>{line}</p>)}</details>;
}

function ExercisePreview({item}) {
  return <div className="exercise-preview"><div><span>{item.name}</span>{item.notes && <p>{item.notes}</p>}</div><span>{setTargetText(item)} × {repTargetText(item)}</span></div>;
}

const addedAt = new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'});

export function Program({plans, onImport, onStart, onRename, onDelete, focusId}) {
  useEffect(() => {
    if (!focusId) return;
    const heading = document.getElementById(`program-${focusId}`);
    heading?.focus();
  }, [focusId]);

  return <><div className="page-head"><div><h1>Programs</h1><p>Import your plan and turn each training day into a workout.</p></div><Action icon={Upload} onClick={onImport}>Import plan</Action></div>
    {!plans.length && <section className="panel"><Empty icon={ClipboardList} title="No programs yet" text="Paste a plan from ChatGPT or upload a saved plan."><Action icon={Upload} onClick={onImport}>Import a plan</Action></Empty></section>}
    {plans.map((plan) => <section className="panel program-card" key={plan.id} aria-labelledby={`program-${plan.id}`}>
      <div className="section-title program-head">
        <div><h2 id={`program-${plan.id}`} tabIndex={-1}>{plan.name}</h2><p className="muted">{plan.days.length} training {plan.days.length === 1 ? 'day' : 'days'} · Added <time dateTime={plan.createdAt}>{addedAt.format(new Date(plan.createdAt))}</time></p></div>
        <div className="program-actions"><Action variant="secondary" icon={Pencil} aria-label={`Rename ${plan.name}`} onClick={() => onRename(plan)}>Rename</Action><Action variant="secondary remove-program" icon={Trash2} aria-label={`Delete ${plan.name}`} onClick={() => onDelete(plan)}>Delete</Action></div>
      </div>
      <PlanNotes lines={plan.notes} label="Program notes"/>
      {plan.days.map((day) => <details className="program-day" key={day.id}><summary><span className="tile"><Dumbbell size={18}/></span><span className="grow"><strong>{day.name}</strong><small>{day.exercises.length} exercises</small></span><ChevronDown size={17}/></summary><div className="day-inner">{day.exercises.map((item) => <ExercisePreview key={item.id} item={item}/>)}<PlanNotes lines={day.notes} label="Session notes and warm-up"/><Action onClick={() => onStart(day)}>Start this workout <ArrowRight size={17}/></Action></div></details>)}
    </section>)}
  </>;
}

export function ImportPlan({plans, onSave, onUseExisting, onClose, busy}) {
  const [source, setSource] = useState('');
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [reading, setReading] = useState(false);
  const duplicate = preview ? matchingPlan(plans, preview.plan) : null;
  async function loadFile(file) {
    if (!file) return;
    setError('');
    setReading(true);
    try {
      setSource(await readPlanFile(file));
      setFileName(file.name);
    } catch (issue) { setError(issue.message); }
    finally { setReading(false); }
  }
  function createPreview(event) {
    event.preventDefault();
    setError('');
    try {setPreview(parsePlan(source));} catch (issue) {setError(issue.message);}
  }
  if (preview) return <form onSubmit={(event) => {event.preventDefault(); onSave(preview.plan);}}>
    <label className="field-label">Program name<input value={preview.plan.name} maxLength={100} required onChange={(event) => setPreview({...preview, plan: {...preview.plan, name: event.target.value}})}/></label>
    <p className="modal-intro import-count">{preview.plan.days.length} training {preview.plan.days.length === 1 ? 'day' : 'days'} · {preview.plan.days.reduce((sum, day) => sum + day.exercises.length, 0)} exercises</p>
    <PlanNotes lines={preview.plan.notes} label="Program notes"/>
    <div className="import-preview">{preview.plan.days.map((day) => <details key={day.id} className="program-day" open={preview.plan.days.length === 1}><summary><span className="grow"><strong>{day.name}</strong><small>{day.exercises.length} exercises</small></span><ChevronDown size={16}/></summary><div className="day-inner">{day.exercises.map((item) => <ExercisePreview key={item.id} item={item}/>)}<PlanNotes lines={day.notes} label="Session notes and warm-up"/></div></details>)}</div>
    {!!preview.warnings.length && <details className="notice"><summary>{preview.warnings.length} lines excluded from the import</summary><ul>{preview.warnings.map((line, index) => <li key={index}>{line}</li>)}</ul></details>}
    {duplicate && <p className="notice" role="status">This import matches “{duplicate.name}” in your saved programs.</p>}
    <div className="modal-actions">
      <Action type="button" variant="secondary" disabled={busy} onClick={() => setPreview(null)}>Back to text</Action>
      {duplicate && <Action type="button" icon={ArrowRight} disabled={busy} onClick={() => onUseExisting(duplicate)}>Open saved program</Action>}
      <Action variant={duplicate ? 'secondary' : 'primary'} disabled={busy || !preview.plan.name.trim()} icon={Check}>{duplicate ? 'Save a copy' : 'Save program'}</Action>
    </div>
  </form>;
  return <form onSubmit={createPreview}>
    <p className="modal-intro">Upload or paste your ChatGPT workout. Review the exercises and set targets before saving.</p>
    <label className="file-picker"><ArrowDownToLine size={19}/><span><strong>{fileName || 'Choose a workout plan file'}</strong><small>TXT, Markdown, JSON, Word or text-based PDF</small></span><input aria-label="Upload workout plan file" type="file" accept={fileTypes} onChange={(event) => loadFile(event.target.files[0])}/></label>
    <label className="field-label">Workout plan<textarea rows={7} value={source} onChange={(event) => setSource(event.target.value)} placeholder={'# Program name\n## Day 1: Upper Body\n- Bench Press — 3 x 8–12'}/></label>
    <div className="import-tools"><button className="text-link" type="button" onClick={() => {setSource(example); setFileName(''); setError('');}}>Use example</button><button className="text-link" type="button" onClick={async () => {try {await navigator.clipboard.writeText(importPrompt); setCopied(true);} catch {setError(importPrompt);}}}><Copy size={14}/>{copied ? 'Prompt copied' : 'Copy ChatGPT prompt'}</button></div>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="modal-actions"><Action type="button" variant="secondary" onClick={onClose}>Cancel</Action><Action disabled={reading || !source.trim()}>Preview program <ArrowRight size={17}/></Action></div>
  </form>;
}

export function Workout({draft, sessions, onUpdate, onFinish, onRemove, onBack, onAdd, onDiscard, restSeconds, onRestDuration, busy}) {
  const active = draft.exercises.filter((item) => !item.skipped);
  const previousById = new Map(active.map((item) => [item.id, latestExercise(sessions, item.name)]));
  const done = active.reduce((count, item) => {
    const last = previousById.get(item.id);
    return count + item.entries.filter((set, index) => validSet(set) && enteredSet(set, last?.previous.entries[index], last?.session.unit, draft.unit)).length;
  }, 0);
  const all = active.reduce((sum, item) => sum + item.entries.length, 0);
  const [error, setError] = useState({});
  function changeExercise(index, value, rest = draft.rest) {
    onUpdate({...draft, rest, exercises: draft.exercises.map((item, offset) => offset === index ? {...item, ...value} : item)});
  }
  return <><div className="section-title"><button className="text-link" onClick={onBack}><ArrowLeft size={16}/> Dashboard</button><button className="text-link" onClick={onDiscard} disabled={busy}>Discard draft</button></div><div className="page-head"><div><h1>{draft.name}</h1><p>{done} of {all} sets ready to save · {draft.unit.toUpperCase()}</p></div></div>
    <label className="field-label date-field">Workout date<input type="date" value={draft.date} max={dayKey()} onChange={(event) => {if (event.target.value && event.target.value <= dayKey()) onUpdate({...draft, date: event.target.value});}}/></label>
    <PlanNotes lines={draft.notes} label="Session notes and warm-up"/>
    <div className="workout-progress" role="progressbar" aria-label="Sets ready to save" aria-valuenow={done} aria-valuemin={0} aria-valuemax={all || 1}><span style={{width: `${all ? done / all * 100 : 0}%`}}/></div>
    {draft.exercises.map((item, index) => {
      const last = previousById.get(item.id);
      const target = Number(item.reps.split('–').at(-1));
      const ready = last && last.previous.entries.length >= item.sets && last.previous.entries.slice(0, item.sets).every((set) => set.reps >= target);
      function setEntry(setIndex, next, rest) {
        changeExercise(index, {entries: item.entries.map((set, offset) => offset === setIndex ? {...set, ...next} : set)}, rest);
      }
      function mark(set, setIndex) {
        if (!set.done && !validSet(set)) {
          setError({...error, [item.id]: 'Enter a weight from 0 to 10,000 and 1 to 999 whole reps. Use 0 for bodyweight.'});
          return;
        }
        setError({...error, [item.id]: ''});
        const rest = set.done
          ? (draft.rest?.setId === set.id ? null : draft.rest)
          : {exerciseId: item.id, setId: set.id, endsAt: Date.now() + restSeconds * 1000};
        setEntry(setIndex, {done: !set.done, edited: false}, rest);
      }
      return <section className={`panel workout-card ${item.skipped ? 'skipped' : ''}`} key={item.id}>
      <div className="section-title workout-card-head"><div className="exercise-title"><span className="tile"><Dumbbell size={18}/></span><div><h2>{item.name}</h2><span className="muted">{item.skipped ? 'Skipped this session' : `${setTargetText(item)} sets · ${repTargetText(item)} target reps`}</span></div></div>
      <div className="exercise-actions"><Action variant="secondary" icon={item.skipped ? null : SkipForward} disabled={busy || (!item.skipped && item.entries.some((set) => set.done))} onClick={() => changeExercise(index, {skipped: !item.skipped})}>{item.skipped ? 'Undo skip' : 'Skip'}</Action><Action variant="secondary" icon={Trash2} aria-label={`Remove ${item.name}`} disabled={busy} onClick={() => onRemove(item)}>Remove</Action></div></div>
      {!item.skipped && item.notes && <p className="exercise-note">{item.notes}</p>}
      {!item.skipped && <><div className="set-grid set-head"><span>Set</span><span>Previous</span><span>{draft.unit.toUpperCase()}</span><span>Reps{item.repSide ? `/${item.repSide}` : ''}</span><span>Log</span></div>{item.entries.map((set, setIndex) => {
        const previous = last?.previous.entries[setIndex];
        return <div className={`set-grid set-row ${set.done ? 'logged' : ''}`} key={set.id}><span>{setIndex + 1}</span><span className="muted">{previous ? `${format(displayWeight(setKg(previous, last.session.unit), draft.unit))} × ${previous.reps}` : '—'}</span><input aria-label={`${item.name} set ${setIndex + 1} weight`} type="number" inputMode="decimal" min="0" max="10000" step="any" value={set.weight} disabled={set.done || busy} onChange={(event) => setEntry(setIndex, {weight: event.target.value, edited: true})}/><input aria-label={`${item.name} set ${setIndex + 1} reps`} type="number" inputMode="numeric" min="1" max="999" value={set.reps} disabled={set.done || busy} onChange={(event) => setEntry(setIndex, {reps: event.target.value, edited: true})}/><button className="set-check" aria-label={`${set.done ? 'Undo' : 'Log'} ${item.name} set ${setIndex + 1}`} aria-pressed={set.done} disabled={busy} onClick={() => mark(set, setIndex)}><Check size={18}/></button></div>;
      })}{error[item.id] && <p className="error" role="alert">{error[item.id]}</p>}
      <div className="section-title set-footer"><button className="text-link" disabled={busy || item.entries.length >= 50} onClick={() => changeExercise(index, {entries: [...item.entries, {id: uid(), weight: '', reps: '', done: false}]})}><Plus size={15}/> Add set</button>{ready && <span className="progression"><TrendingUp size={15}/> You hit your rep target last time. Consider a weight increase.</span>}</div></>}
      </section>;
    })}
    {!draft.exercises.length && <section className="panel"><Empty title="Add your first exercise" text="Build your workout as you go."/></section>}
    <div className="panel workout-actions">
      <RestTimer rest={draft.rest} seconds={restSeconds} onDuration={onRestDuration} onClear={() => onUpdate({...draft, rest: null})} disabled={busy}/>
      <div className="workout-buttons"><Action variant="secondary" icon={Plus} onClick={onAdd} disabled={busy}>Add exercise</Action><Action onClick={onFinish} icon={Check} disabled={busy}>{busy ? 'Saving workout…' : 'Finish workout'}</Action></div>
    </div>
  </>;
}

export function HistoryView({sessions, unit, onOpen, onNew}) {
  return <><div className="page-head"><div><h1>Workout history</h1><p>Review the sets you logged and the exercises you skipped.</p></div><Action icon={Plus} onClick={onNew}>Log workout</Action></div><section className="panel history-card">{sessions.length ? <SessionList sessions={sessions} unit={unit} onOpen={onOpen}/> : <Empty icon={History} title="No saved workouts" text="Your completed sessions will show up here."/>}</section></>;
}

export function SessionDetail({session}) {
  return <><p className="modal-intro">{readableDate(session.date)} · {session.date.slice(0, 4)} · {session.unit.toUpperCase()}</p>{session.exercises.map((item) => <div className="detail-exercise" key={item.id}><h3>{item.name}</h3>{item.skipped ? <span className="muted">Skipped</span> : item.entries.map((set, index) => <div className="exercise-preview" key={set.id}><span>Set {index + 1}</span><span>{format(set.weight)} {session.unit} × {set.reps} reps</span></div>)}</div>)}</>;
}

export function ProgressView({sessions, unit}) {
  const names = [...new Map(sessions.flatMap((session) => session.exercises).filter((item) => item.entries.length).map((item) => [nameKey(item.name), item.name])).values()].sort();
  const [selected, setSelected] = useState('');
  const name = names.includes(selected) ? selected : names[0];
  const data = name ? liftHistory(sessions, name) : [];
  const points = data.slice(-24);
  const max = Math.max(...data.map((point) => point.weight), 0);
  const best = [...data].sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0];
  const x = (index) => points.length < 2 ? 300 : 24 + 552 * index / (points.length - 1);
  const y = (value) => 149 - value / (max || 1) * 119;
  const delta = data.at(-1)?.weight - data.at(-2)?.weight;
  return <><div className="page-head"><div><h1>Progress</h1><p>Compare your heaviest sets over time, lift by lift.</p></div></div>{!name ? <section className="panel"><Empty icon={Activity} title="Your first workout starts the chart" text="Log a set and finish the workout to track an exercise."/></section> : <>
    <label className="field-label date-field">Exercise<select value={name} onChange={(event) => setSelected(event.target.value)}>{names.map((option) => <option key={option}>{option}</option>)}</select></label>
    <div className="metric-grid"><Metric icon={Target} label="Heaviest set" value={format(displayWeight(max, unit))} unit={unit} caption={`${best.reps} reps · ${readableDate(best.date)}`}/><Metric icon={TrendingUp} label="Last session change" value={Number.isFinite(delta) ? `${delta > 0 ? '+' : ''}${format(displayWeight(delta, unit))}` : '—'} unit={Number.isFinite(delta) ? unit : ''} caption="Compared with the previous session"/><Metric icon={CalendarDays} label="Sessions tracked" value={data.length} caption={name}/></div>
    <section className="panel chart-card"><div className="section-title"><h2>Top set weight</h2><span className="muted">{unit.toUpperCase()}</span></div><svg viewBox="0 0 600 170" role="img" aria-label={`Top set weight over ${points.length} ${points.length === 1 ? 'session' : 'sessions'}`} preserveAspectRatio="none">{[30, 70, 110, 150].map((line) => <line x1="20" x2="580" y1={line} y2={line} key={line} className="grid-line"/>)}<polyline points={points.map((point, index) => `${x(index)},${y(point.weight)}`).join(' ')} className="chart-line"/>{points.map((point, index) => <circle className="chart-dot" key={point.id} cx={x(index)} cy={y(point.weight)} r="5"><title>{readableDate(point.date)} · {format(displayWeight(point.weight, unit))} {unit} × {point.reps}</title></circle>)}</svg><div className="chart-labels"><span>{readableDate(points[0].date)}</span>{points.length > 1 && <span>{readableDate(points.at(-1).date)}</span>}</div></section>
    <section className="panel chart-card"><div className="section-title"><h2>Lift history</h2></div>{[...data].reverse().map((point) => <div className="exercise-preview" key={point.id}><span>{readableDate(point.date)}, {point.date.slice(0, 4)}</span><strong>{format(displayWeight(point.weight, unit))} {unit} × {point.reps} reps</strong></div>)}</section>
  </>}</>;
}

export function CloseButton({onClick}) {return <button className="icon-button" aria-label="Close dialog" onClick={onClick}><X size={21}/></button>;}
