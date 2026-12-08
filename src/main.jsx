import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Activity, ArrowUpRight, CalendarDays, ChevronDown, ClipboardList, Dumbbell, History, LayoutGrid, LogOut, Plus, Trash2, UserRoundPlus} from 'lucide-react';
import {Action, CloseButton, Dashboard, HistoryView, ImportPlan, Program, ProgressView, SessionDetail, Workout} from './views';
import {defaultRestSeconds, restDurations} from './RestTimer';
import {byRecent, dayKey, enteredSet, latestExercise, makeExercise, prepareWorkout, uid} from './training';
import {applyThemeIcon, themeId, themeStorageKey, themes} from './themes';
import {clientFor, cloudReady, deletePlanRecord, discardDraft, finishLocal, finishRemote, forgetAccount, getRecords, localRecords, pendingAccount, putRemote, read, recordFor, rememberAccount, rememberPending, renamePlanRecord, saveLocal, savedAccounts, selectedAccount, selectAccount, write} from './storage';
import './styles.css';

const nav = [[LayoutGrid, 'Dashboard'], [ClipboardList, 'Program'], [Activity, 'Progress'], [History, 'History']];
const workspaceTheme = (userId, fallback) => themeId(read(themeStorageKey(userId), fallback));

function CharacterIcon({theme}) {
  return <img className="character-icon" src={themes[theme].icon} alt=""/>;
}

function Dialog({title, close, children}) {
  const modal = useRef(null);
  useEffect(() => { modal.current.showModal(); }, []);
  return <dialog ref={modal} onCancel={(event) => {event.preventDefault(); close();}} className="modal"><header><h2>{title}</h2><CloseButton onClick={close}/></header>{children}</dialog>;
}

function AuthForm({onLogin}) {
  const [mode, setMode] = useState('login');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  const [signupTheme, setSignupTheme] = useState(() => workspaceTheme());
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = form.get('email').trim().toLowerCase();
    const password = form.get('password');
    const slot = savedAccounts().find((item) => item.email.toLowerCase() === email)?.slot || uid();
    rememberPending(slot);
    const client = clientFor(slot);
    const redirectTo = `${location.origin}${location.pathname}?account=${encodeURIComponent(slot)}`;
    setBusy(true);
    setStatus(null);
    try {
      if (mode === 'reset') {
        const {error} = await client.auth.resetPasswordForEmail(email, {redirectTo: `${redirectTo}&reset=1`});
        if (error) throw error;
        setStatus({text: 'Check your inbox for a password reset link.'});
        return;
      }
      const {data, error} = mode === 'create' ? await client.auth.signUp({email, password, options: {emailRedirectTo: redirectTo, data: {repform_theme: signupTheme}}}) : await client.auth.signInWithPassword({email, password});
      if (error) throw error;
      if (data.session) onLogin(slot, data.session.user);
      else setStatus({text: 'Check your inbox to confirm your email and finish signing up.'});
    } catch (error) {
      const text = error.code === 'email_address_not_authorized' ? 'This email address cannot receive a verification link yet. Use the email on the Repform owner’s Supabase team.' : error.message;
      setStatus({error: true, text});
    }
    finally { setBusy(false); }
  }
  if (!cloudReady) return <p className="notice">Email accounts are unavailable on this deployment. Guest workouts are saved in this browser.</p>;
  return <form onSubmit={submit}><label className="field-label">Email<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
    {mode !== 'reset' && <label className="field-label">Password<input type="password" name="password" autoComplete={mode === 'create' ? 'new-password' : 'current-password'} minLength={8} maxLength={128} required/></label>}
    {mode === 'create' && <fieldset className="account-presets" disabled={busy}><legend>Account theme</legend>{Object.entries(themes).map(([id, preset]) => <label key={id}><input type="radio" name="theme" value={id} checked={signupTheme === id} onChange={() => setSignupTheme(id)}/><CharacterIcon theme={id}/><span><strong>{preset.gender}</strong><small>{preset.character}</small></span></label>)}</fieldset>}
    {status && <p role="status" className={status.error ? 'error' : 'notice'}>{status.text}</p>}
    <div className="modal-actions"><button type="button" className="text-link" disabled={busy} onClick={() => {setMode(mode === 'login' ? 'create' : 'login'); setStatus(null);}}>{mode === 'login' ? 'Create an account' : 'Back to sign in'}</button><Action disabled={busy}>{busy ? 'Please wait…' : {login: 'Sign in', create: 'Create account', reset: 'Send reset link'}[mode]}</Action></div>
    {mode === 'login' && <button type="button" className="text-link reset-link" disabled={busy} onClick={() => {setMode('reset'); setStatus(null);}}>Forgot password?</button>}
  </form>;
}

function ResetPassword({client, onDone}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const {error: problem} = await client.auth.updateUser({password: new FormData(event.currentTarget).get('password')});
      if (problem) throw problem;
      onDone();
    } catch (problem) { setError(problem.message); }
    finally {setBusy(false);}
  }
  return <form onSubmit={submit}><label className="field-label">New password<input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required/></label>{error && <p className="error">{error}</p>}<div className="modal-actions"><Action disabled={busy}>Update password</Action></div></form>;
}

function App() {
  const [slot, setSlot] = useState(selectedAccount);
  const [user, setUser] = useState(null);
  const [modal, setModal] = useState(null);
  const [authError, setAuthError] = useState('');
  const [ready, setReady] = useState(!cloudReady);
  const [accounts, setAccounts] = useState(savedAccounts);
  const client = clientFor(slot);

  function login(nextSlot, nextUser) {
    rememberAccount(nextSlot, nextUser);
    setSlot(nextSlot);
    setUser(nextUser);
    setAccounts(savedAccounts());
    setModal(null);
  }

  useEffect(() => {
    if (!cloudReady) return;
    const params = new URLSearchParams(location.search);
    const remembered = pendingAccount();
    const hash = new URLSearchParams(location.hash.slice(1));
    const isAuthLink = hash.has('access_token') || hash.has('error_code');
    const linkSlot = params.get('account') || (isAuthLink ? remembered || uid() : null);
    const recovery = params.has('reset') || hash.get('type') === 'recovery';
    const initialSlot = /^[0-9a-f-]{36}$/i.test(linkSlot || '') ? linkSlot : selectedAccount();
    if (linkSlot && initialSlot === linkSlot && linkSlot !== remembered) rememberPending(linkSlot);
    const initial = clientFor(initialSlot);
    if (!initial) {setReady(true); return;}
    let active = true;
    initial.auth.getSession().then(({data, error}) => {
      if (!active) return;
      if (data.session) {
        login(initialSlot, data.session.user);
        if (recovery) setModal('reset');
      } else if (linkSlot || error) {
        setAuthError('The email link could not be verified. Request a new link or sign in again.');
        setModal('auth');
      }
      if (linkSlot) history.replaceState(null, '', location.pathname);
      setReady(true);
    }).catch(() => {if (active) {setAuthError('Could not restore your account. Try signing in again.'); setReady(true);}});
    return () => {active = false;};
  }, []);

  async function switchAccount(nextSlot) {
    setAuthError('');
    if (!nextSlot) {
      selectAccount(null);
      setSlot(null);
      setUser(null);
      setModal(null);
      return;
    }
    try {
      const {data, error} = await clientFor(nextSlot).auth.getSession();
      if (error || !data.session) throw error || new Error('Sign in again to reopen that account.');
      login(nextSlot, data.session.user);
    } catch (error) {setAuthError(error.message); setModal('auth');}
  }

  async function signOut() {
    const {error} = await client.auth.signOut({scope: 'local'});
    if (error) {setAuthError(error.message); return;}
    forgetAccount(slot);
    setAccounts(savedAccounts());
    switchAccount(null);
  }

  if (!ready) return <main className="loading"><img src="/mark.svg" alt=""/> Loading Repform…</main>;
  return <><TrainingApp key={user?.id || 'guest'} user={user} client={user ? client : null} onAccount={() => {setAuthError(''); setModal('accounts');}}/>
    {modal === 'accounts' && <Dialog title="Accounts" close={() => setModal(null)}><p className="modal-intro">Switch between accounts saved on this device.</p>
      <div className="item-list"><button className="list-item" onClick={() => switchAccount(null)}><span className="tile"><CharacterIcon theme={workspaceTheme()}/></span><span className="grow"><strong>Guest workspace</strong><small>Saved on this device</small></span>{!user && <span className="accent">Active</span>}</button>
        {accounts.map((account) => <button className="list-item" key={account.slot} onClick={() => switchAccount(account.slot)}><span className="tile"><CharacterIcon theme={workspaceTheme(account.userId, account.theme)}/></span><span className="grow"><strong>{account.email}</strong></span>{user && slot === account.slot && <span className="accent">Active</span>}</button>)}</div>
      {authError && <p className="error" role="alert">{authError}</p>}
      <div className="modal-actions">{user && <Action variant="secondary" icon={LogOut} onClick={signOut}>Sign out</Action>}<Action icon={UserRoundPlus} onClick={() => setModal('auth')}>{user || accounts.length ? 'Add account' : 'Sign in with email'}</Action></div>
    </Dialog>}
    {modal === 'auth' && <Dialog title="Email account" close={() => setModal(null)}>{authError && <p className="notice">{authError}</p>}<AuthForm onLogin={login}/></Dialog>}
    {modal === 'reset' && <Dialog title="Reset password" close={() => setModal(null)}><ResetPassword client={client} onDone={() => setModal(null)}/></Dialog>}
  </>;
}

function TrainingApp({user, client, onAccount}) {
  const userId = user?.id;
  const unitKey = `repform.unit.${userId || 'guest'}`;
  const restKey = `repform.restSeconds.${userId || 'guest'}`;
  const themeKey = themeStorageKey(userId);
  const [unit, setUnit] = useState(() => read(unitKey, 'kg'));
  const [restSeconds, setRestSeconds] = useState(() => {
    const saved = read(restKey, defaultRestSeconds);
    return restDurations.includes(saved) ? saved : defaultRestSeconds;
  });
  const [theme, setTheme] = useState(() => workspaceTheme(userId, user?.user_metadata?.repform_theme));
  useEffect(() => { applyThemeIcon(themes[theme]); }, [theme]);
  const [page, setPage] = useState('Dashboard');
  const [focusedPlan, setFocusedPlan] = useState(null);
  const [modal, setModal] = useState(null);
  const [records, setRecords] = useState(() => localRecords(userId));
  const [loading, setLoading] = useState(Boolean(client));
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  const [reload, setReload] = useState(0);
  const queue = useRef(Promise.resolve());
  const draft = records['active-draft']?.payload;
  const sessions = Object.values(records).filter((record) => record.kind === 'session').map((record) => record.payload).sort(byRecent);
  const plans = Object.values(records).filter((record) => record.kind === 'plan').map((record) => record.payload).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  useEffect(() => {
    if (!client) return;
    let active = true;
    setLoading(true);
    getRecords(client, userId).then((result) => {if (active) {setRecords(result); setStatus(null);}})
      .catch(() => {if (active) setStatus({text: 'Could not sync your training history.', retry: true});})
      .finally(() => {if (active) setLoading(false);});
    return () => {active = false;};
  }, [client, userId, reload]);

  function go(next) {setPage(next); window.scrollTo(0, 0);}
  function close() {if (!busy) setModal(null);}

  function updateDraft(value) {
    const record = recordFor('draft', value);
    try {
      saveLocal(userId, record);
      setRecords((all) => ({...all, [record.id]: record}));
    } catch {setStatus({text: 'This browser could not save your draft. Check available storage.'}); return;}
    queue.current = queue.current.catch(() => {}).then(() => putRemote(client, userId, record));
    queue.current.catch(() => setStatus({text: 'Your draft is saved on this device. Cloud sync will retry on the next change.'}));
    return true;
  }

  function start(day) {
    if (draft) {setModal({type: 'resume-workout', day}); return;}
    const name = day.name.trim();
    if (!name) return;
    if (!updateDraft({id: uid(), name, date: dayKey(), unit, notes: day.notes, exercises: day.exercises.map((spec) => makeExercise(spec, sessions, unit))})) return;
    setModal(null);
    go('Workout');
  }

  function newWorkout() {
    if (draft) go('Workout');
    else setModal({type: 'start'});
  }

  async function savePlan(plan) {
    const record = recordFor('plan', {...plan, name: plan.name.trim()});
    setBusy(true);
    try {
      await putRemote(client, userId, record);
      saveLocal(userId, record);
      setRecords((all) => ({...all, [record.id]: record}));
      setModal(null);
      go('Program');
      setStatus({text: 'Program saved.', positive: true});
    } catch (error) {setStatus({text: error.message || 'Could not save the program.', inDialog: true});}
    finally {setBusy(false);}
  }

  function showPlanAction(type, plan) {
    setStatus(null);
    setModal({type, plan});
  }

  function openSavedPlan(plan) {
    setModal(null);
    setStatus(null);
    setFocusedPlan(plan.id);
    go('Program');
  }

  function forgetPlan(planId) {
    setRecords((all) => {
      const next = {...all};
      delete next[planId];
      return next;
    });
  }

  async function renamePlan(event, plan) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get('name').trim();
    if (!name) {setStatus({text: 'Enter a name for this program.', inDialog: true}); return;}
    if (name === plan.name) {close(); return;}
    const record = recordFor('plan', {...plan, name});
    setBusy(true);
    try {
      const found = await renamePlanRecord(client, userId, record);
      if (found) setRecords((all) => ({...all, [record.id]: record}));
      else forgetPlan(plan.id);
      setModal(null);
      setStatus(found ? {text: 'Program renamed.', positive: true} : {text: 'This program was already removed.'});
    } catch {setStatus({text: 'Could not rename the program. Try again.', inDialog: true});}
    finally {setBusy(false);}
  }

  async function deletePlan(plan) {
    setBusy(true);
    try {
      await deletePlanRecord(client, userId, plan.id);
      forgetPlan(plan.id);
      setFocusedPlan(null);
      setModal(null);
      setStatus({text: 'Program deleted.', positive: true});
    } catch {setStatus({text: 'Could not delete the program. Try again.', inDialog: true});}
    finally {setBusy(false);}
  }

  async function finish() {
    const {exercises, invalid} = prepareWorkout(draft, sessions);
    if (invalid || !exercises.some((item) => item.entries.length)) {
      setStatus({text: invalid ? `${invalid.name}, set ${invalid.set}: enter a valid weight and whole reps, or clear both fields.` : 'Enter weight and reps for at least one set. Use 0 for bodyweight. Tap a checkmark to reuse a prefilled set.'});
      window.scrollTo(0, 0);
      return;
    }
    const {rest, ...workout} = draft;
    const record = recordFor('session', {...workout, exercises, finishedAt: new Date().toISOString()});
    setBusy(true);
    try {
      await queue.current.catch(() => {});
      await finishRemote(client, record);
      finishLocal(userId, record);
      setRecords((all) => {const next = {...all, [record.id]: record}; delete next['active-draft']; return next;});
      go('History');
      setStatus({text: 'Workout saved.', positive: true});
    } catch {setStatus({text: 'Could not save your workout. Your draft is still available. Try Finish workout again.'}); window.scrollTo(0, 0);}
    finally {setBusy(false);}
  }

  function removeExercise(id) {
    const rest = draft.rest?.exerciseId === id ? null : draft.rest;
    if (updateDraft({...draft, rest, exercises: draft.exercises.filter((item) => item.id !== id)})) {
      close();
      setStatus(null);
    }
  }

  function requestRemove(item) {
    const last = latestExercise(sessions, item.name);
    if (item.entries.some((set, index) => enteredSet(set, last?.previous.entries[index], last?.session.unit, draft.unit))) {
      setModal({type: 'remove-exercise', item});
    } else removeExercise(item.id);
  }

  async function discard() {
    setBusy(true);
    try {
      await queue.current.catch(() => {});
      await discardDraft(client, userId, draft.id);
      setRecords((all) => {const next = {...all}; delete next['active-draft']; return next;});
      setModal(null);
      go('Dashboard');
      setStatus(null);
    } catch (error) {setStatus({text: error.message || 'Could not discard the workout.', inDialog: true});}
    finally {setBusy(false);}
  }

  const onImport = () => {setStatus(null); setFocusedPlan(null); setModal({type: 'import'});};
  const onOpen = (session) => setModal({type: 'session', session});
  const accountLabel = user?.email?.split('@')[0] || 'Guest';
  return <div className="shell" data-theme={theme}>
    <aside className="sidebar"><button className="brand" onClick={() => go('Dashboard')}><CharacterIcon theme={theme}/><span>repform<span>.</span><small>WORKOUT TRACKER</small></span></button><nav aria-label="Main navigation">{nav.map(([Icon, label]) => <button key={label} aria-current={page === label ? 'page' : undefined} onClick={() => go(label)}><Icon size={19}/><span>{label}</span></button>)}</nav><button className="side-account" onClick={onAccount}><span className="avatar"><CharacterIcon theme={theme}/></span><span className="grow"><strong>{accountLabel}</strong><small>{user ? 'Your workspace' : 'Local workspace'}</small></span><ChevronDown size={16}/></button></aside>
    <div className="main-shell"><header className="topbar"><span className="breadcrumb"><CalendarDays size={16}/> <span>{page === 'Workout' ? 'Active workout' : page}</span></span><button className="mobile-brand brand" onClick={() => go('Dashboard')}><CharacterIcon theme={theme}/>repform<span>.</span></button><div className="top-actions"><button className="theme-toggle" onClick={() => setModal({type: 'theme'})} aria-label="Change character theme"><span className="status-dot"/>{themes[theme].name}<ChevronDown size={13}/></button><label className="unit-toggle"><span className="sr-only">Weight unit</span><select value={unit} onChange={(event) => {setUnit(event.target.value); write(unitKey, event.target.value);}}><option value="kg">KG</option><option value="lb">LB</option></select></label><button className="avatar top-account" onClick={onAccount} aria-label="Manage accounts"><CharacterIcon theme={theme}/></button></div></header>
    <main className="content" id="main">
      {status && !status.inDialog && <div role="status" className={`notice status ${status.positive ? 'positive' : ''}`}><span>{status.text}</span>{status.retry ? <button className="text-link" onClick={() => setReload((count) => count + 1)}>Retry</button> : <button className="text-link" onClick={() => setStatus(null)}>Dismiss</button>}</div>}
      {loading ? <p className="notice">Loading your training history…</p> : <>
        {page === 'Dashboard' && <Dashboard {...{sessions, plans, draft, unit, onImport, onOpen}} character={themes[theme]} onNew={newWorkout} onPage={go}/>}
        {page === 'Program' && <Program plans={plans} onImport={onImport} onStart={start} focusId={focusedPlan} onRename={(plan) => showPlanAction('rename-plan', plan)} onDelete={(plan) => showPlanAction('delete-plan', plan)}/>}
        {page === 'Workout' && draft && <Workout key={draft.id} {...{draft, sessions, busy, restSeconds}} onRestDuration={(seconds) => {write(restKey, seconds); setRestSeconds(seconds);}} onUpdate={updateDraft} onFinish={finish} onRemove={requestRemove} onBack={() => go('Dashboard')} onAdd={() => setModal({type: 'exercise'})} onDiscard={() => setModal({type: 'discard'})}/>}
        {page === 'History' && <HistoryView {...{sessions, unit, onOpen}} onNew={newWorkout}/>}
        {page === 'Progress' && <ProgressView {...{sessions, unit}}/>}
      </>}
    </main></div>
    {modal?.type === 'remove-exercise' && <Dialog title="Remove exercise?" close={close}><p className="modal-intro">This removes {modal.item.name} and its entered sets from this workout.</p><div className="modal-actions"><Action variant="secondary" onClick={close}>Keep exercise</Action><Action onClick={() => removeExercise(modal.item.id)}>Remove exercise</Action></div></Dialog>}
    {modal?.type === 'discard' && <Dialog title="Discard this workout?" close={close}><p className="modal-intro">The active draft and any sets logged in it will be deleted.</p>{status?.inDialog && <p className="error" role="alert">{status.text}</p>}<div className="modal-actions"><Action variant="secondary" onClick={close} disabled={busy}>Keep workout</Action><Action onClick={discard} disabled={busy}>Discard workout</Action></div></Dialog>}
    {modal?.type === 'theme' && <Dialog title="Character theme" close={close}><p className="modal-intro">Choose a gender preset for this workspace. You can switch it anytime.</p><div className="theme-options">{Object.entries(themes).map(([id, option]) => <div className="theme-option" key={id}><button aria-pressed={theme === id} onClick={() => {setTheme(id); write(themeKey, id); close();}}><div className="theme-portrait"><img src={option.image} alt="" referrerPolicy="no-referrer"/></div><strong>{option.character}</strong><span>{option.gender}{theme === id ? ' · Active' : ''}</span></button><a href={option.source} target="_blank" rel="noreferrer">Pinterest <ArrowUpRight size={13}/></a></div>)}</div></Dialog>}
    {modal?.type === 'start' && <Dialog title="Start a workout" close={close}><form onSubmit={(event) => {event.preventDefault(); start({name: new FormData(event.currentTarget).get('name'), exercises: []});}}><label className="field-label">Workout name<input name="name" defaultValue="Strength workout" maxLength={80} required/></label><div className="modal-actions"><Action type="button" variant="secondary" icon={ClipboardList} onClick={() => {close(); go('Program');}}>Use a program</Action><Action icon={Dumbbell}>Start workout</Action></div></form></Dialog>}
    {modal?.type === 'exercise' && <Dialog title="Add exercise" close={close}><form onSubmit={(event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const name = fields.get('name').trim();
      if (!name) return;
      updateDraft({...draft, exercises: [...draft.exercises, makeExercise({id: uid(), name, sets: Number(fields.get('sets')), reps: String(fields.get('reps'))}, sessions, draft.unit)]});
      close();
    }}><label className="field-label">Exercise name<input name="name" list="known-lifts" maxLength={100} required placeholder="e.g. Bench press"/></label><datalist id="known-lifts">{[...new Set(sessions.flatMap((session) => session.exercises.map((item) => item.name)))].map((name) => <option key={name} value={name}/>)}</datalist><div className="field-row"><label className="field-label">Sets<input name="sets" type="number" min="1" max="50" defaultValue="3" required/></label><label className="field-label">Target reps<input name="reps" type="number" min="1" max="999" defaultValue="8" required/></label></div><div className="modal-actions"><Action icon={Plus}>Add exercise</Action></div></form></Dialog>}
    {modal?.type === 'import' && <Dialog title="Import workout plan" close={close}>{status?.inDialog && <p className="error" role="alert">{status.text}</p>}<ImportPlan plans={plans} onSave={savePlan} onUseExisting={openSavedPlan} onClose={close} busy={busy}/></Dialog>}
    {modal?.type === 'rename-plan' && <Dialog title="Rename program" close={close}>
      <form onSubmit={(event) => renamePlan(event, modal.plan)}>
        <label className="field-label">Program name<input autoFocus name="name" maxLength={100} required defaultValue={modal.plan.name} disabled={busy}/></label>
        {status?.inDialog && <p className="error" role="alert">{status.text}</p>}
        <div className="modal-actions"><Action type="button" variant="secondary" onClick={close} disabled={busy}>Cancel</Action><Action disabled={busy}>{busy ? 'Saving…' : 'Save name'}</Action></div>
      </form>
    </Dialog>}
    {modal?.type === 'delete-plan' && <Dialog title="Delete program?" close={close}>
      <p className="modal-intro">Remove “{modal.plan.name}” from your saved programs.</p>
      {status?.inDialog && <p className="error" role="alert">{status.text}</p>}
      <div className="modal-actions"><Action autoFocus variant="secondary" onClick={close} disabled={busy}>Cancel</Action><Action variant="danger" icon={Trash2} onClick={() => deletePlan(modal.plan)} disabled={busy}>{busy ? 'Deleting…' : 'Delete program'}</Action></div>
    </Dialog>}
    {modal?.type === 'resume-workout' && <Dialog title="Workout in progress" close={close}>
      <p className="modal-intro">Finish or discard “{draft.name}” before starting “{modal.day.name}”.</p>
      <div className="modal-actions"><Action variant="secondary" onClick={close}>Cancel</Action><Action onClick={() => {close(); go('Workout');}}>Resume current workout</Action></div>
    </Dialog>}
    {modal?.type === 'session' && <Dialog title={modal.session.name} close={close}><SessionDetail session={modal.session}/></Dialog>}
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
