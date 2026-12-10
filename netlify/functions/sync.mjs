const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, body: JSON.stringify(body) });

async function supabase(path, options = {}) {
  const key = process.env.SUPABASE_ANON_KEY;
  const response = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${path}`, { ...options, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(options.headers || {}) } });
  const text = await response.text();
  if (!response.ok) throw new Error(`Banco de dados: ${response.status} ${text.slice(0, 180)}`);
  return text ? JSON.parse(text) : null;
}
async function userFrom(event) {
  const token = String(event.headers?.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const key = process.env.SUPABASE_ANON_KEY;
  const response = await fetch(`${process.env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
  return response.ok ? response.json() : null;
}
const upsert = (token, table, conflict, rows, mode = 'merge-duplicates') => supabase(`${table}?on_conflict=${conflict}`, { method: 'POST', body: JSON.stringify(rows), headers: { Authorization: `Bearer ${token}`, Prefer: `resolution=${mode},return=minimal` } });

export async function handler(event) {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Método não permitido.' });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) return reply(503, { error: 'Banco de dados não configurado no servidor.' });
  const user = await userFrom(event);
  if (!user?.id) return reply(401, { error: 'Sua sessão expirou. Entre novamente.' });
  try {
    if (Buffer.byteLength(event.body || '', 'utf8') > 256_000) return reply(413, { error: 'Sincronização muito grande. Envie menos alterações por vez.' });
    const { records = [], deleted = [], state, stateAt = 0 } = JSON.parse(event.body || '{}');
    const safeState = state ? { ...state, accessCode: undefined } : null;
    const validKinds = new Set(['log', 'session', 'message', 'mood']);
    const cleanRecords = records.filter((item) => validKinds.has(item.kind) && String(item.id || '').length <= 120 && JSON.stringify(item.data || {}).length <= 20_000).slice(0, 200);
    const cleanDeleted = deleted.map(String).filter((key) => validKinds.has(key.split('|')[0]) && key.length <= 140).slice(0, 200);
    const token = String(event.headers?.authorization || '').replace(/^Bearer\s+/i, '');
    if (cleanDeleted.length) await upsert(token, 'fc_records', 'user_id,kind,id', cleanDeleted.map((key) => ({ user_id: user.id, kind: key.split('|')[0], id: key.slice(key.indexOf('|') + 1), data: {}, deleted: true })));
    if (cleanRecords.length) await upsert(token, 'fc_records', 'user_id,kind,id', cleanRecords.map(({ kind, id, data, createdAt }) => ({ user_id: user.id, kind, id: String(id), data: data || {}, created_at: createdAt || new Date().toISOString(), deleted: false })));
    const profile = safeState?.profile;
    if (profile?.name) {
      const safeProfile = { ...profile };
      delete safeProfile.accessCode;
      await upsert(token, 'fc_profiles', 'user_id', [{ user_id: user.id, display_name: String(safeProfile.name).slice(0, 50), email: user.email || null, profile: safeProfile }]);
      if (safeState.consent?.privacyAcceptedAt) await upsert(token, 'fc_consents', 'user_id', [{ user_id: user.id, terms_version: safeState.consent.termsVersion || '2026-12-08', privacy_accepted_at: safeState.consent.privacyAcceptedAt, health_data_accepted_at: safeState.consent.healthDataAcceptedAt || null }]);
    }
    const rows = await supabase(`fc_states?user_id=eq.${encodeURIComponent(user.id)}&select=data,updated_ms`, { headers: { Authorization: `Bearer ${token}` } });
    let row = rows?.[0];
    if (safeState && (!row || Number(stateAt) > Number(row.updated_ms))) {
      row = { data: safeState, updated_ms: Number(stateAt) || Date.now() };
      await upsert(token, 'fc_states', 'user_id', [{ user_id: user.id, ...row }]);
    }
    const all = await supabase(`fc_records?user_id=eq.${encodeURIComponent(user.id)}&select=kind,id,data,deleted&order=created_at.desc&limit=5000`, { headers: { Authorization: `Bearer ${token}` } });
    return reply(200, { records: all || [], state: row?.data || null, stateAt: row?.updated_ms || 0 });
  } catch (error) { return reply(502, { error: error.message }); }
}
