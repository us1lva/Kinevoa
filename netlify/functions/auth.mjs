const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  body: JSON.stringify(body),
});

const credentials = (body) => ({ email: String(body.email || '').trim().toLowerCase(), password: String(body.password || '') });

async function supabase(path, options = {}) {
  const key = process.env.SUPABASE_ANON_KEY;
  const response = await fetch(`${process.env.SUPABASE_URL}/auth/v1/${path}`, { ...options, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.msg || data.error_description || data.message || 'Não foi possível autenticar.');
  return data;
}

const attempts = new Map();
function tooMany(event) {
  const key = String(event.headers?.['x-nf-client-connection-ip'] || event.headers?.['x-forwarded-for'] || 'unknown').split(',')[0];
  const now = Date.now(); const entry = attempts.get(key) || { count: 0, reset: now + 15 * 60_000 };
  if (now > entry.reset) { entry.count = 0; entry.reset = now + 15 * 60_000; }
  entry.count += 1; attempts.set(key, entry);
  return entry.count > 12;
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Método não permitido.' });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) return json(503, { error: 'Autenticação ainda não foi configurada no servidor.' });
  if (tooMany(event)) return json(429, { error: 'Muitas tentativas. Aguarde alguns minutos.' });
  try {
    const body = JSON.parse(event.body || '{}');
    const { email, password } = credentials(body);
    const action = ['signup', 'signin', 'refresh', 'reset', 'delete'].includes(body.action) ? body.action : '';
    if (!action) return json(400, { error: 'Ação inválida.' });
    if (['signup', 'signin', 'reset'].includes(action) && !/^\S+@\S+\.\S+$/.test(email)) return json(400, { error: 'Informe um e-mail válido.' });
    if (['signup', 'signin'].includes(action) && password.length < 8) return json(400, { error: 'A senha precisa ter ao menos 8 caracteres.' });
    if (action === 'reset') {
      await supabase('recover', { method: 'POST', body: JSON.stringify({ email }) });
      return json(200, { message: 'Se houver uma conta para este e-mail, enviaremos as instruções de redefinição.' });
    }
    if (action === 'refresh') {
      const refreshToken = String(body.refreshToken || '');
      if (!refreshToken) return json(400, { error: 'Sessão inválida.' });
      const data = await supabase('token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: refreshToken }) });
      return json(200, { accessToken: data.access_token, refreshToken: data.refresh_token || refreshToken, user: { id: data.user?.id, email: data.user?.email, name: data.user?.user_metadata?.display_name || '' } });
    }
    if (action === 'delete') {
      const token = String(event.headers?.authorization || '').replace(/^Bearer\s+/i, '');
      if (!token) return json(401, { error: 'Sessão inválida.' });
      await supabase('user', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      return json(200, { message: 'Conta excluída.' });
    }
    const data = action === 'signup'
      ? await supabase('signup', { method: 'POST', body: JSON.stringify({ email, password, data: { display_name: String(body.name || '').trim().slice(0, 50) } }) })
      : await supabase('token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) });
    if (!data.access_token) return json(202, { needsEmailConfirmation: true, message: 'Confira seu e-mail para confirmar a conta antes de entrar.' });
    return json(200, { accessToken: data.access_token, refreshToken: data.refresh_token || '', user: { id: data.user?.id, email: data.user?.email, name: data.user?.user_metadata?.display_name || '' } });
  } catch { return json(401, { error: 'Não foi possível entrar. Confira os dados ou tente novamente mais tarde.' }); }
}
