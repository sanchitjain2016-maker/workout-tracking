import {createClient} from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const cloudReady = Boolean(url && key);
const clients = new Map();
const accountKey = 'repform.accounts';
const selectedKey = 'repform.selected';
const pendingKey = 'repform.pending';

export function read(keyName, fallback) {
  try { return JSON.parse(localStorage.getItem(keyName)) ?? fallback; }
  catch { return fallback; }
}

export function write(keyName, value) {
  localStorage.setItem(keyName, JSON.stringify(value));
}

export const savedAccounts = () => read(accountKey, []);
export const selectedAccount = () => read(selectedKey, null);
export const pendingAccount = () => read(pendingKey, null);
export const rememberPending = (slot) => write(pendingKey, slot);

export function rememberAccount(slot, user) {
  write(accountKey, [...savedAccounts().filter((item) => item.slot !== slot), {slot, email: user.email, userId: user.id, theme: user.user_metadata?.repform_theme}]);
  write(selectedKey, slot);
  rememberPending(null);
}

export function selectAccount(slot) { write(selectedKey, slot); }
export function forgetAccount(slot) { write(accountKey, savedAccounts().filter((item) => item.slot !== slot)); }

export function clientFor(slot) {
  if (!cloudReady || !slot) return null;
  if (!clients.has(slot)) clients.set(slot, createClient(url, key, {auth: {storageKey: `repform.auth.${slot}`, detectSessionInUrl: slot === pendingAccount()}}));
  return clients.get(slot);
}

export function localKey(userId) { return `repform.training.${userId || 'guest'}`; }
export function localRecords(userId) { return read(localKey(userId), {}); }

export function saveLocal(userId, record) {
  write(localKey(userId), {...localRecords(userId), [record.id]: record});
}

export function finishLocal(userId, record) {
  const all = localRecords(userId);
  if (all['active-draft']?.payload.id === record.id) delete all['active-draft'];
  write(localKey(userId), {...all, [record.id]: record});
}

export async function getRecords(client, userId) {
  if (!client) return localRecords(userId);
  const records = [];
  let offset = 0;
  while (true) {
    const {data, error} = await client.from('training_records').select('id, kind, payload, updated_at').eq('owner', userId).order('id').range(offset, offset + 199);
    if (error) throw error;
    records.push(...data);
    if (data.length < 200) break;
    offset += 200;
  }
  const byId = Object.fromEntries(records.map((record) => [record.id, record]));
  const localDraft = localRecords(userId)['active-draft'];
  if (localDraft && !byId[localDraft.payload.id] && (!byId['active-draft'] || localDraft.updated_at > byId['active-draft'].updated_at)) byId['active-draft'] = localDraft;
  write(localKey(userId), byId);
  return byId;
}

export async function putRemote(client, userId, record) {
  if (!client) return;
  const {error} = await client.from('training_records').upsert({...record, owner: userId}, {onConflict: 'owner,id'});
  if (error) throw error;
}

export async function renamePlanRecord(client, userId, record) {
  if (client) {
    const {data, error} = await client.from('training_records').update({payload: record.payload, updated_at: record.updated_at})
      .eq('owner', userId).eq('id', record.id).eq('kind', 'plan').select('id').maybeSingle();
    if (error) throw error;
    if (!data) return false;
    try {saveLocal(userId, record);} catch { /* The server already saved the change. */ }
  } else {
    if (localRecords(userId)[record.id]?.kind !== 'plan') return false;
    saveLocal(userId, record);
  }
  return true;
}

export async function deletePlanRecord(client, userId, planId) {
  if (client) {
    const {error} = await client.from('training_records').delete().eq('owner', userId).eq('id', planId).eq('kind', 'plan');
    if (error) throw error;
  }
  const records = localRecords(userId);
  if (records[planId]?.kind !== 'plan') return;
  delete records[planId];
  try {write(localKey(userId), records);}
  catch (error) {if (!client) throw error;}
}

export async function finishRemote(client, record) {
  if (!client) return;
  const {error} = await client.rpc('finish_training_session', {session_id: record.id, session_payload: record.payload});
  if (error) throw error;
}

export async function discardDraft(client, userId, draftId) {
  if (client) {
    const {error} = await client.from('training_records').delete().eq('owner', userId).eq('id', 'active-draft').eq('payload->>id', draftId);
    if (error) throw error;
  }
  const all = localRecords(userId);
  if (all['active-draft']?.payload.id === draftId) delete all['active-draft'];
  write(localKey(userId), all);
}

export function recordFor(kind, payload) {
  return {id: kind === 'draft' ? 'active-draft' : payload.id, kind, payload, updated_at: new Date().toISOString()};
}
