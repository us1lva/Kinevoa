'use strict';
// Sincroniza os dados locais com o banco. Sem internet, tudo continua salvo no aparelho.
const KINDS = { log: 'logs', session: 'sessions', message: 'messages', mood: 'moods' };
const recordId = (kind, item) => String(item.id || `${item.createdAt || item.date}-${item.role || kind}`);
const shared = () => ({ profile: state.profile, plan: state.plan, proposal: state.proposal, activeSession: state.activeSession });
let signature = JSON.stringify(shared());
let syncTimer = null;
let syncing = false;
let again = false;
let recordHashes = new Map(Object.entries(KINDS).flatMap(([kind, list]) => (state[list] || []).map((item) => [`${kind}|${recordId(kind, item)}`, JSON.stringify(item)])));
state.pendingRecords = Array.isArray(state.pendingRecords) ? state.pendingRecords : [];

const saveLocal = persist;
persist = function () {
  const next = JSON.stringify(shared());
  if (next !== signature) { signature = next; state.stateAt = Date.now(); }
  const current = new Map(Object.entries(KINDS).flatMap(([kind, list]) => (state[list] || []).map((item) => [`${kind}|${recordId(kind, item)}`, JSON.stringify(item)])));
  const changed = [...current].filter(([key, value]) => recordHashes.get(key) !== value).map(([key]) => key);
  const removed = [...recordHashes].filter(([key]) => !current.has(key)).map(([key]) => key);
  if (changed.length || removed.length) state.pendingRecords = [...new Set([...(state.pendingRecords || []), ...changed])];
  if (removed.length) state.deleted = [...new Set([...(state.deleted || []), ...removed])];
  recordHashes = current;
  saveLocal();
  clearTimeout(syncTimer); syncTimer = setTimeout(sync, 1200);
};
function forget(kind) {
  state.deleted = [...new Set([...(state.deleted || []), ...(state[KINDS[kind]] || []).map((item) => `${kind}|${recordId(kind, item)}`)])];
}
async function sync() {
  if (!state.auth?.accessToken || !navigator.onLine) return;
  if (syncing) { again = true; return; }
  syncing = true;
  const label = $('#connection-label');
  try {
    const allRecords = Object.entries(KINDS).flatMap(([kind, list]) => (state[list] || []).map((item) => ({ kind, id: recordId(kind, item), createdAt: item.createdAt || item.date, data: item })));
    const pending = state.syncInitialized ? new Set(state.pendingRecords || []) : new Set(allRecords.map((item) => `${item.kind}|${item.id}`));
    const records = allRecords.filter((item) => pending.has(`${item.kind}|${item.id}`)).slice(0, 200);
    const deleted = (state.deleted || []).slice(0, 200);
    const response = await fetch('/.netlify/functions/sync', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${state.auth.accessToken}` },
      body: JSON.stringify({ records, deleted, state: state.profile ? { ...shared(), consent: state.consent } : null, stateAt: state.stateAt || 0 }),
    });
    const data = await readReply(response);
    const gone = new Set([...(state.deleted || []), ...data.records.filter((r) => r.deleted).map((r) => `${r.kind}|${r.id}`)]);
    state.deleted = [...gone];
    state.pendingRecords = (state.pendingRecords || []).filter((key) => !records.some((record) => `${record.kind}|${record.id}` === key));
    state.deleted = state.deleted.filter((key) => !deleted.includes(key));
    for (const [kind, list] of Object.entries(KINDS)) {
      const map = new Map([...data.records.filter((r) => r.kind === kind && !r.deleted).map((r) => [r.id, r.data]), ...(state[list] || []).map((item) => [recordId(kind, item), item])]);
      const time = (item) => new Date(item.createdAt || item.date).getTime();
      state[list] = [...map].filter(([id]) => !gone.has(`${kind}|${id}`)).map(([, item]) => item).sort((a, b) => (kind === 'message' ? time(a) - time(b) : time(b) - time(a)));
    }
    if (data.state && data.stateAt > (state.stateAt || 0)) { Object.assign(state, data.state); state.stateAt = data.stateAt; signature = JSON.stringify(shared()); }
    state.syncInitialized = true;
    state.syncedAt = Date.now();
    saveLocal();
    renderHome(); renderHistory(); renderChat();
    if (!document.activeElement?.matches('input, textarea, select')) { renderProfileForm(); renderPlan(); renderWorkout(); }
    label.textContent = 'Salvo no banco de dados';
  } catch (error) {
    if (/sessão expirou/i.test(error.message) && await refreshSession()) { syncing = false; return sync(); }
    if (/sessão expirou/i.test(error.message)) { state.auth = null; saveLocal(); updateAuthGate(); }
    label.textContent = 'Salvo só neste aparelho';
    toast(error.message);
  } finally {
    syncing = false;
    if (again) { again = false; sync(); }
  }
}
window.addEventListener('online', sync);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
sync();
