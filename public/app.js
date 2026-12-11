'use strict';

const STORAGE_KEY = 'fitcoach.personal.v1';
// Motor de geração do plano: 'local' = gerador do aparelho (rápido, offline, varia a cada vez);
// 'ai' = tenta a IA do servidor primeiro e usa o gerador local se falhar.
const PLAN_ENGINE = 'local';
const BRAND = 'Kinevoa';
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const today = new Date();
const defaultState = {
  profile: null,
  plan: null,
  proposal: null,
  logs: [],
  messages: [],
  mood: 'Boa',
  activeSession: 0,
  auth: null,
  sessions: [],
  moodDate: '',
  moods: [],
  deleted: [],
  stateAt: 0,
  syncedAt: 0,
  consent: null,
};
let state = loadState();
let restInterval = null;
let restRemaining = 0;
let deferredInstallPrompt = null;
let recognition = null;
let restEnd = 0;
let restTotal = 0;
let viewEx = -1;
let lastLogId = null;
let restIndex = -1;
let restSession = -1;
let planBusy = false;
let chatBusy = false;
let authMode = 'signup';
if (state.moodDate !== new Date().toDateString()) state.mood = 'Boa';

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    return { ...JSON.parse(JSON.stringify(defaultState)), ...(saved || {}) };
  } catch {
    return JSON.parse(JSON.stringify(defaultState));
  }
}
function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { toast('Não foi possível salvar neste aparelho. Verifique o armazenamento do navegador.'); }
}
function updateAuthGate() {
  const gate = $('#auth-gate');
  if (!gate) return;
  gate.hidden = true;
  document.body.classList.remove('auth-required');
  $('#account-prompt').hidden = Boolean(state.auth?.accessToken || !state.profile);
}
function openAuthGate(mode = 'signup') {
  setAuthMode(mode);
  const gate = $('#auth-gate');
  gate.hidden = false;
  document.body.classList.add('auth-required');
  setTimeout(() => $(mode === 'signup' ? '#auth-name' : '#auth-email').focus(), 120);
}
function closeAuthGate() {
  $('#auth-gate').hidden = true;
  document.body.classList.remove('auth-required');
}
function setAuthMode(mode) {
  authMode = mode;
  $('.auth-name').hidden = mode === 'signin';
  $('#auth-consent').closest('label').hidden = mode === 'signin';
  $('#auth-consent').required = mode === 'signup';
  $('#auth-title').innerHTML = mode === 'signup' ? 'Seu treino,<br><em>em todos os lugares.</em>' : 'Bom te ver<br><em>por aqui.</em>';
  $('#auth-submit').innerHTML = mode === 'signup' ? 'Criar minha conta <span>↗</span>' : 'Entrar na minha conta <span>↗</span>';
  $('#auth-switch').textContent = mode === 'signup' ? 'Já tenho uma conta' : 'Ainda não tenho conta';
  $('#auth-password').autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
  $('#auth-feedback').textContent = '';
}
async function authenticate(event) {
  event.preventDefault();
  const button = $('#auth-submit');
  const feedback = $('#auth-feedback');
  button.disabled = true; feedback.textContent = 'Verificando sua conta...';
  try {
    const response = await fetch('/.netlify/functions/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: authMode, name: $('#auth-name').value.trim(), email: $('#auth-email').value.trim(), password: $('#auth-password').value }) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Não foi possível entrar agora.');
    if (data.needsEmailConfirmation) { feedback.textContent = data.message; return; }
    state.auth = { accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user };
    if (authMode === 'signup') state.consent = { termsVersion: '2026-12-08', privacyAcceptedAt: new Date().toISOString(), healthDataAcceptedAt: new Date().toISOString() };
    if (!state.profile?.name && data.user?.name) state.profile = { ...state.profile, name: data.user.name };
    persist(); closeAuthGate(); updateAuthGate(); renderProfileForm(); sync(); toast('Conta conectada. Seus dados serão sincronizados agora.');
  } catch (error) { feedback.textContent = error.message; }
  finally { button.disabled = false; }
}
async function refreshSession() {
  if (!state.auth?.refreshToken) return false;
  try {
    const response = await fetch('/.netlify/functions/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'refresh', refreshToken: state.auth.refreshToken }) });
    const data = await response.json(); if (!response.ok) throw new Error();
    state.auth = { accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user }; persist(); return true;
  } catch { state.auth = null; persist(); updateAuthGate(); return false; }
}
function safeText(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function toast(message) {
  const node = $('#toast');
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove('show'), 2800);
}
function setView(view) {
  const allowed = ['home', 'plan', 'workout', 'coach', 'history', 'profile'];
  if (!allowed.includes(view)) return;
  $$('.view').forEach((el) => el.classList.toggle('active', el.id === `view-${view}`));
  $$('[data-view]').forEach((el) => el.classList.toggle('active', el.dataset.view === view && (el.classList.contains('nav-item') || el.closest('.mobile-nav'))));
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (view === 'home') renderHome();
  if (view === 'profile') renderProfileForm();
  if (view === 'plan') renderPlan();
  if (view === 'workout') renderWorkout();
  if (view === 'coach') renderCoachContext();
  if (view === 'history') renderHistory();
}
function profileComplete() {
  return Boolean(state.profile?.name?.trim() && state.profile?.objective && state.profile?.experience);
}
function formatDate(dateValue) {
  const date = new Date(dateValue);
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
}
function initialName() {
  return state.profile?.name?.trim()?.split(/\s+/)[0] || '';
}
function updateTopbar() {
  const name = initialName();
  $('#profile-chip-name').textContent = name || 'Meu perfil';
  $('#avatar-letter').textContent = name ? name[0].toUpperCase() : 'F';
  const date = new Date();
  $('#date-day').textContent = String(date.getDate()).padStart(2, '0');
  $('#date-month').textContent = date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '').toUpperCase();
  $('#today-label').textContent = date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).toUpperCase();
  $('#workout-date').textContent = date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'short' }).toUpperCase();
}

const EXERCISES = {
  peito: [
    ['Supino máquina', 3, '8–12', 90], ['Supino inclinado com halteres', 3, '8–12', 90], ['Crucifixo na máquina', 2, '10–15', 60],
  ],
  costas: [
    ['Puxada frontal', 3, '8–12', 90], ['Remada baixa', 3, '8–12', 90], ['Remada unilateral com halter', 2, '10–12', 60],
  ],
  pernas: [
    ['Leg press', 3, '10–12', 90], ['Cadeira extensora', 2, '10–15', 60], ['Mesa flexora', 3, '10–15', 60], ['Panturrilha na máquina', 2, '12–15', 60],
  ],
  ombros: [
    ['Desenvolvimento na máquina', 3, '8–12', 90], ['Elevação lateral', 3, '10–15', 60], ['Face pull', 2, '12–15', 60],
  ],
  bracos: [
    ['Rosca direta', 3, '8–12', 60], ['Tríceps na polia', 3, '10–12', 60], ['Rosca martelo', 2, '10–12', 60],
  ],
  core: [['Prancha', 3, '20–40s', 45], ['Dead bug', 2, '10 cada lado', 45]],
};
const ALTERNATIVES = {
  'Academia de condomínio': {
    peito: ['Supino com halteres', 'Supino inclinado com halteres', 'Crucifixo com halteres'],
    costas: ['Puxada na polia', 'Remada baixa na polia', 'Remada unilateral com halter'],
    pernas: ['Agachamento goblet', 'Cadeira extensora', 'Stiff com halteres', 'Panturrilha em pé com halteres'],
    ombros: ['Desenvolvimento com halteres', 'Elevação lateral', 'Crucifixo inverso com halteres'],
  },
  'Casa com halteres': {
    peito: ['Supino no chão com halteres', 'Flexão de braços', 'Crucifixo no chão com halteres'],
    costas: ['Remada curvada com halteres', 'Remada unilateral com halter', 'Pullover com halter no chão'],
    pernas: ['Agachamento goblet', 'Afundo com halteres', 'Stiff com halteres', 'Panturrilha em pé com halteres'],
    ombros: ['Desenvolvimento com halteres', 'Elevação lateral', 'Crucifixo inverso com halteres'],
    bracos: ['Rosca direta com halteres', 'Extensão de tríceps com halter', 'Rosca martelo'],
  },
  'Peso corporal': {
    peito: ['Flexão de braços (apoie os joelhos se precisar)', 'Flexão inclinada', 'Flexão com pausa'],
    costas: ['Superman', 'Elevação em Y deitado', 'Anjo reverso no chão'],
    pernas: ['Agachamento livre', 'Afundo alternado', 'Ponte de glúteos', 'Panturrilha em pé'],
    ombros: ['Flexão pike', 'Elevação em T deitado', 'Toque no ombro em prancha'],
    bracos: ['Flexão com mãos próximas', 'Flexão diamante inclinada', 'Prancha com subida nos antebraços'],
  },
};
function session(title, groups, day, profile = {}) {
  const lists = groups.filter((group) => EXERCISES[group]).map((group) => EXERCISES[group].map(([name, sets, reps, rest], i) => ({ name: ALTERNATIVES[profile.equipment]?.[group]?.[i] || name, sets, reps, rest, group })));
  const limit = ({ 30: 4, 45: 5, 60: 7, 75: 8, 90: 10 })[profile.sessionMinutes] || 7;
  const picked = [];
  for (let i = 0; picked.length < limit && lists.some((list) => list[i]); i += 1) lists.forEach((list) => { if (list[i] && picked.length < limit) picked.push(list[i]); });
  picked.sort((x, y) => groups.indexOf(x.group) - groups.indexOf(y.group));
  const exercises = picked.map(({ name, sets, reps, rest, group }) => {
    if (profile.experience === 'Iniciante') sets = Math.min(sets, profile.sessionMinutes <= 30 ? 2 : 3);
    if (profile.experience === 'Avançado') sets += 1;
    const timed = group === 'core' || profile.equipment === 'Peso corporal';
    if (!timed && profile.objective === 'Força' && rest >= 90) { reps = profile.experience === 'Iniciante' ? '6–8' : '4–6'; rest = 150; }
    if (!timed && ['Emagrecimento', 'Condicionamento físico'].includes(profile.objective)) { reps = '12–15'; rest = 45; }
    return { name, sets, reps, restSeconds: rest, notes: 'Mantenha a execução controlada e escolha uma carga que permita boa técnica.' };
  });
  return { day, title, focus: title, exercises };
}
function makeLegacyPlan(profile) {
  const days = Number(profile.daysPerWeek || 3);
  const method = profile.trainingMethod || 'Automático';
  let schedule;
  const full = [session('Corpo inteiro A', ['peito', 'costas', 'pernas'], 'Dia 1', profile), session('Corpo inteiro B', ['pernas', 'costas', 'ombros'], 'Dia 2', profile), session('Corpo inteiro C', ['costas', 'peito', 'core'], 'Dia 3', profile)];
  const upperLower = [session('Superiores A', ['peito', 'costas'], 'Dia 1', profile), session('Inferiores A', ['pernas', 'core'], 'Dia 2', profile), session('Superiores B', ['ombros', 'bracos', 'costas'], 'Dia 3', profile), session('Inferiores B', ['pernas', 'core'], 'Dia 4', profile)];
  const ppl = [session('Empurrar A', ['peito', 'ombros', 'bracos'], 'Dia 1', profile), session('Puxar A', ['costas', 'bracos'], 'Dia 2', profile), session('Pernas A', ['pernas', 'core'], 'Dia 3', profile), session('Empurrar B', ['peito', 'ombros', 'bracos'], 'Dia 4', profile), session('Puxar B', ['costas', 'bracos'], 'Dia 5', profile), session('Pernas B', ['pernas', 'core'], 'Dia 6', profile)];
  if (method === 'Corpo inteiro') schedule = full.slice(0, Math.min(days, 3));
  else if (method === 'Upper / Lower') schedule = upperLower.slice(0, Math.min(days, 4));
  else if (method === 'Push / Pull / Legs') schedule = ppl.slice(0, days);
  else if (days <= 3) schedule = full.slice(0, days);
  else if (days === 4) schedule = upperLower;
  else schedule = ppl.slice(0, days);
  return {
    title: `Plano ${method === 'Automático' ? 'inicial' : method} · ${days} dias`,
    summary: `Estrutura ${method === 'Automático' ? 'escolhida pela frequência' : method} para ${profile.objective.toLowerCase()}, ajustada à disponibilidade informada. Revise com um profissional antes de iniciar, especialmente se for iniciante.${profile.preferences?.trim() ? ' Suas preferências escritas só são interpretadas pela IA conectada.' : ''}`,
    schedule,
    generatedAt: new Date().toISOString(),
    source: 'local-template',
  };
}
function makePlan(profile, options = {}) {
  if (window.KGen) return window.KGen.generate(profile, options);
  return makeLegacyPlan(profile);
}
function normalizePlan(plan) {
  if (!plan || !Array.isArray(plan.schedule) || !plan.schedule.length) throw new Error('A sugestão de treino veio incompleta. Tente novamente.');
  return {
    title: String(plan.title || 'Meu plano de treino'),
    summary: String(plan.summary || 'Plano sugerido com base no seu perfil.'),
    generatedAt: plan.generatedAt || new Date().toISOString(),
    source: plan.source || 'ai',
    schedule: plan.schedule.map((day, index) => ({
      day: String(day.day || `Dia ${index + 1}`),
      title: String(day.title || day.focus || `Sessão ${index + 1}`),
      focus: String(day.focus || day.title || ''),
      exercises: (Array.isArray(day.exercises) ? day.exercises : []).map((exercise) => ({
        name: String(exercise.name || 'Exercício'),
        sets: Math.max(1, Math.min(8, Number(exercise.sets || 3))),
        reps: String(exercise.reps || '8–12'),
        restSeconds: Math.max(30, Math.min(240, Number(exercise.restSeconds || 60))),
        notes: String(exercise.notes || 'Mantenha a execução controlada.'),
      })),
    })),
  };
}

function weekStart() {
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}
function todayLogs(title) {
  return state.logs.filter((log) => log.sessionTitle === title && new Date(log.createdAt).toDateString() === new Date().toDateString());
}
function dayKey(value) { const d = new Date(value); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; }
function weeklyVolume(logs, start = weekStart()) { return logs.filter((log) => new Date(log.createdAt) >= start).reduce((sum, log) => sum + Number(log.weight || 0) * Number(log.reps || 0), 0); }
function renderOverviewInsights(weekSets, plannedSets, streak) {
  let root = $('#overview-insights');
  if (!root) { root = document.createElement('section'); root.id = 'overview-insights'; root.className = 'overview-insights'; $('#view-home .content-grid').before(root); }
  const sevenDays = Array.from({ length: 7 }, (_, offset) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - offset)); return d; });
  const daily = sevenDays.map((day) => state.logs.filter((log) => dayKey(log.createdAt) === dayKey(day)).length);
  const max = Math.max(1, ...daily);
  const weekDone = new Set(state.logs.filter((log) => new Date(log.createdAt) >= weekStart()).map((log) => dayKey(log.createdAt)));
  const daysTrained = weekDone.size;
  const planDays = Number(state.goal) || state.plan?.schedule?.length || Number(state.profile?.daysPerWeek) || 3;
  const byDays = ui.ring === 'days';
  const completion = byDays ? Math.min(100, Math.round(daysTrained / planDays * 100)) : (plannedSets ? Math.min(100, Math.round(weekSets / plannedSets * 100)) : 0);
  const volume = weeklyVolume(state.logs);
  const byExercise = new Map();
  state.logs.forEach((log) => byExercise.set(log.exercise, (byExercise.get(log.exercise) || 0) + Number(log.weight || 0) * Number(log.reps || 0)));
  const favorite = [...byExercise.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'Seu primeiro exercício';
  const C = 263.9;
  const monday = weekStart();
  const chips = Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(d.getDate() + i); const done = weekDone.has(dayKey(d)); const now = dayKey(d) === dayKey(new Date()); return `<span class="day-chip ${done ? 'done' : ''} ${now ? 'now' : ''}" style="--i:${i}" title="${d.toLocaleDateString('pt-BR', { weekday: 'long' })}">${d.toLocaleDateString('pt-BR', { weekday: 'narrow' }).toUpperCase()}${done ? '<i>✓</i>' : ''}</span>`; }).join('');
  // mapa de calor das últimas 12 semanas
  const perDay = new Map(); state.logs.forEach((log) => perDay.set(dayKey(log.createdAt), (perDay.get(dayKey(log.createdAt)) || 0) + 1));
  const start = new Date(monday); start.setDate(start.getDate() - 77);
  const cells = Array.from({ length: 84 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); const n = perDay.get(dayKey(d)) || 0; const fut = d > new Date(); return `<i class="heat l${fut ? 'f' : n ? (n > 7 ? 3 : n > 3 ? 2 : 1) : 0}" style="--i:${i}" data-tip="${d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')} · ${n} série${n === 1 ? '' : 's'}"></i>`; }).join('');
  const activeDays = [...perDay.keys()].length;
  // conquistas
  const lifts = new Map(); [...state.logs].reverse().forEach((log) => { if (log.weight) lifts.set(log.exercise, [...(lifts.get(log.exercise) || []), Number(log.weight)]); });
  const hasPR = [...lifts.values()].some((w) => Math.max(...w) > w[0]);
  const total = state.logs.length;
  const badges = [['first', 'Primeira série', '✳', total >= 1, `${Math.min(total, 1)}/1`], ['s10', '10 séries', '◆', total >= 10, `${Math.min(total, 10)}/10`], ['s50', '50 séries', '✦', total >= 50, `${Math.min(total, 50)}/50`], ['d3', '3 dias na semana', '◫', daysTrained >= 3, `${Math.min(daysTrained, 3)}/3`], ['w3', '3 semanas seguidas', '↗', streak >= 3, `${Math.min(streak, 3)}/3`], ['pr', 'Recorde de carga', '◈', hasPR, hasPR ? 'conquistado' : 'aumente uma carga']];
  const unlocked = badges.filter((b) => b[3]).map((b) => b[0]);
  ui.badgeLines = badges.filter((b) => b[3]).map((b) => b[1]);
  const fresh = Array.isArray(state.badges) ? unlocked.filter((id) => !state.badges.includes(id)) : [];
  if (!Array.isArray(state.badges) || fresh.length) { state.badges = unlocked; persist(); }
  const MOODS = { Baixa: ['😮‍💨', 'low'], Boa: ['🙂', 'mid'], Alta: ['⚡', 'high'] };
  const moodOf = (d) => (state.moods || []).find((m) => dayKey(m.createdAt) === dayKey(d))?.mood;
  const moodDays = Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(d.getDate() + i); const m = moodOf(d); const sets = perDay.get(dayKey(d)) || 0; return `<div class="mood-day ${m ? MOODS[m][1] : ''}" style="--i:${i}" data-tip="${m ? `Energia ${m.toLowerCase()}` : 'Sem check-in'} · ${sets} série${sets === 1 ? '' : 's'}"><span>${m ? MOODS[m][0] : '·'}</span><i style="--h:${Math.max(6, sets / max * 100)}%"></i><small>${d.toLocaleDateString('pt-BR', { weekday: 'narrow' }).toUpperCase()}</small></div>`; }).join('');
  const weekMoods = moodDays.match(/class="mood-day (low|mid|high)/g) || [];
  const moodSummary = weekMoods.length ? `${weekMoods.length} check-in${weekMoods.length > 1 ? 's' : ''} nesta semana` : 'Faça seu primeiro check-in abaixo';
  const html = `<article class="consistency-card"><div class="cc-text"><p class="eyebrow">RITMO DA SEMANA</p><h3>${completion ? `${completion}% ${byDays ? 'dos dias' : 'do plano'}` : 'Comece no seu ritmo'}</h3><p>${daysTrained ? `${daysTrained} dia${daysTrained > 1 ? 's' : ''} de treino nesta semana.` : 'Registre uma série para iniciar sua semana.'}</p><div class="day-chips">${chips}</div><div class="goal-step"><small>META</small><button data-goal="-1" aria-label="Diminuir meta">−</button><b>${planDays} dias</b><button data-goal="1" aria-label="Aumentar meta">+</button></div></div><button class="progress-ring" data-ring title="Toque para alternar entre séries e dias" aria-label="Alternar progresso entre séries e dias"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c8f36b"/><stop offset="1" stop-color="#7fc24a"/></linearGradient></defs><circle class="ring-bg" cx="50" cy="50" r="42"/><circle class="ring-fg" cx="50" cy="50" r="42" stroke-dasharray="${C}" style="--off:${(C * (1 - completion / 100)).toFixed(1)}"/></svg><b><span data-count="${completion}">${completion}</span>%</b><small>${byDays ? 'dias' : 'séries'}</small></button></article>
<article class="week-activity"><div class="activity-title"><div><p class="eyebrow">ÚLTIMOS 7 DIAS</p><b>Seu movimento importa</b></div><span class="streak-pill">${streak ? `🔥 ${streak} sem.` : 'novo ciclo'}</span></div><div class="activity-bars">${daily.map((sets, index) => `<div class="bar ${index === 6 ? 'today' : ''}" tabindex="0" data-tip="${sets} série${sets === 1 ? '' : 's'}"><i style="--h:${sets ? Math.max(14, sets / max * 100) : 6}%;--i:${index}"></i><small>${sevenDays[index].toLocaleDateString('pt-BR', { weekday: 'narrow' })}</small></div>`).join('')}</div></article>
<article class="insight-card"><span>◈</span><p class="eyebrow">DESTAQUE</p><b>${safeText(favorite)}</b><small>${volume ? `<em data-count="${Math.round(volume)}">${Math.round(volume)}</em> kg·rep nesta semana` : 'Seu destaque aparecerá aqui'}</small></article>
<article class="heat-card"><div class="activity-title"><div><p class="eyebrow">CONSISTÊNCIA · 12 SEMANAS</p><b>${activeDays} dia${activeDays === 1 ? '' : 's'} em movimento</b></div><span class="heat-legend">menos <i class="heat l0"></i><i class="heat l1"></i><i class="heat l2"></i><i class="heat l3"></i> mais</span></div><div class="heat-grid">${cells}</div></article>
<article class="badges-card"><div class="activity-title"><div><p class="eyebrow">CONQUISTAS</p><b>${unlocked.length} de ${badges.length} desbloqueadas</b></div><button class="share-btn" data-share="badges">Compartilhar ↗</button></div><div class="badge-list">${badges.map(([id, label, icon, on, prog]) => `<div class="badge ${on ? 'on' : ''} ${fresh.includes(id) ? 'fresh' : ''}" data-tip="${prog}"><span>${icon}</span><b>${label}</b></div>`).join('')}</div></article>
<article class="mood-card"><div class="activity-title"><div><p class="eyebrow">CHECK-IN · ENERGIA</p><b>${moodSummary}</b></div></div><div class="mood-week">${moodDays}</div></article>`;
  if (root._html !== html) { root._html = html; root.innerHTML = html; runCounts(root); }
  if (fresh.length) { celebrate(); toast(`Conquista desbloqueada: ${badges.find((b) => b[0] === fresh[0])[1]}!`); }
}
function renderHome() {
  const name = initialName();
  $('#greeting-title').innerHTML = name ? `Olá, ${safeText(name)}.<br><em>Vamos evoluir.</em>` : 'Vamos construir<br><em>uma rotina forte.</em>';
  setCount($('#metric-sets'), state.logs.length);
  const weekSets = state.logs.filter((log) => new Date(log.createdAt) >= weekStart()).length;
  const plannedSets = (state.plan?.schedule || []).reduce((sum, day) => sum + day.exercises.reduce((n, ex) => n + ex.sets, 0), 0);
  $('#sets-track').style.width = `${plannedSets ? Math.min(100, weekSets / plannedSets * 100) : 0}%`;
  if (state.plan) setCount($('#metric-days'), state.plan.schedule.length); else $('#metric-days').textContent = '—';
  $('#days-track').style.width = `${state.plan ? Math.min(100, state.sessions.filter((item) => new Date(item.date) >= weekStart()).length / state.plan.schedule.length * 100) : 0}%`;
  $('#metric-focus').textContent = state.profile?.objective || 'Definir';
  $('#metric-focus-sub').textContent = state.profile ? 'objetivo escolhido' : 'seu objetivo';
  const streak = weekStreak();
  $('#view-home .heading-copy').textContent = streak > 1 ? `${streak} semanas seguidas treinando. Continue.` : 'Consistência não é fazer tudo. É continuar aparecendo.';
  const action = $('#hero-action');
  action.innerHTML = state.plan ? 'Abrir meu treino <span>↗</span>' : (profileComplete() ? 'Montar meu primeiro treino <span>↗</span>' : 'Configurar meu perfil <span>↗</span>');
  $('#hero-title').innerHTML = state.plan ? 'Seu próximo passo<br><em>já está planejado.</em>' : 'O próximo passo<br><em>começa aqui.</em>';
  $('#hero-copy').textContent = state.plan ? 'Seu plano está ativo. Registre cada série e acompanhe sua evolução.' : 'Configure seu perfil e transforme seus objetivos em um plano de treino que faça sentido para sua rotina.';
  const heroProgress = state.plan?.schedule?.length ? Math.min(100, Math.round((weekSets / Math.max(1, plannedSets)) * 100)) : (profileComplete() ? 35 : 10);
  $('#hero-progress-bar').style.width = `${heroProgress}%`;
  $('#hero-progress-label').textContent = state.plan ? (heroProgress ? `${heroProgress}% do seu ritmo semanal` : 'Seu ritmo começa agora') : (profileComplete() ? 'Seu plano está quase pronto' : 'Preparado para começar');
  $('#hero-progress-copy').textContent = state.plan ? 'Cada série registrada vira evolução.' : (profileComplete() ? 'Vamos transformar suas escolhas em movimento.' : 'Um passo de cada vez já conta.');
  $$('[data-hero-mood]').forEach((button) => button.classList.toggle('selected', button.dataset.heroMood === state.mood));
  const card = $('#next-session-card');
  if (state.plan?.schedule?.length) {
    const item = state.plan.schedule[state.activeSession % state.plan.schedule.length];
    card.innerHTML = `<div class="row-between"><span class="eyebrow">${safeText(item.day.toUpperCase())}</span><span class="proposal-tag">${item.exercises.length} EXERCÍCIOS</span></div><h3 style="margin:6px 0 5px;font-size:19px">${safeText(item.title)}</h3><p style="font-size:10px;color:var(--muted);margin:0 0 14px">${safeText(item.focus || 'Sessão de treino')}</p><button class="button button-primary" data-view="workout">Começar sessão <span>↗</span></button>`;
  } else {
    card.innerHTML = `<div class="empty-state"><span class="empty-symbol">＋</span><b>Seu plano ainda não existe.</b><p>Complete seu perfil para montar a primeira sugestão.</p><button class="button button-secondary" data-view="${profileComplete() ? 'plan' : 'profile'}">${profileComplete() ? 'Criar plano' : 'Começar agora'}</button></div>`;
  }
  $$('#mood-options button').forEach((button) => button.classList.toggle('selected', button.dataset.mood === state.mood));
  $('#mood-note').textContent = ({ Baixa: 'Vamos reduzir a expectativa e respeitar sua recuperação.', Boa: 'Vamos respeitar seu ritmo e manter a consistência.', Alta: 'Energia alta: mantenha a técnica antes de pensar em carga.' })[state.mood] || '';
  const index = $('.hero-index');
  const total = state.plan?.schedule.length;
  if (index) index.innerHTML = total ? `${String((state.activeSession % total) + 1).padStart(2, '0')} <span>/ ${String(total).padStart(2, '0')}</span>` : '00 <span>/ 00</span>';
  $('#account-prompt').hidden = Boolean(state.auth?.accessToken || !state.profile);
  renderOverviewInsights(weekSets, plannedSets, streak);
  updateTopbar();
}
function renderProfileForm() {
  const p = state.profile || {};
  const set = (id, value) => { const el = $(id); if (el && document.activeElement !== el) el.value = value ?? ''; };
  set('#p-name', p.name); set('#p-gender', p.gender); set('#p-volume', p.volumeMethod || 'Automático'); set('#p-age', p.age); set('#p-height', p.heightCm); set('#p-weight', p.weightKg);
  set('#p-objective', p.objective || 'Hipertrofia'); set('#p-experience', p.experience || 'Iniciante'); set('#p-days', p.daysPerWeek || 3); set('#p-minutes', p.sessionMinutes || 60); set('#p-equipment', p.equipment || 'Academia completa'); set('#p-limitations', p.limitations); set('#p-preferences', p.preferences);
  if (!$('#p-training-method')) {
    const field = document.createElement('label'); field.className = 'field full-field';
    field.innerHTML = '<span>Método de divisão <i>Escolha a estrutura que prefere; o app ajusta ao número de dias.</i></span><select id="p-training-method" name="trainingMethod"><option>Automático</option><option>Corpo inteiro</option><option>Upper / Lower</option><option>Push / Pull / Legs</option></select><small class="method-help">Corpo inteiro costuma encaixar bem em 2–3 dias; Upper/Lower em 3–4; PPL em 3–6. Priorize recuperação e técnica.</small>';
    $('#p-equipment').closest('.field-grid').append(field);
  }
  set('#p-training-method', p.trainingMethod || 'Automático');
  $('#profile-saved-note').textContent = state.auth?.accessToken ? 'Salvo com segurança na sua conta e disponível nos seus aparelhos.' : 'Salvo neste aparelho até você entrar na sua conta.';
}
function renderPlan() {
  const target = $('#plan-main');
  const active = state.plan;
  const proposal = state.proposal;
  if (proposal) {
    target.innerHTML = `<div class="proposal-card"><div class="proposal-top"><div><p class="eyebrow">SUGESTÃO PARA REVISÃO</p><h3>${safeText(proposal.title)}</h3><p>${safeText(proposal.summary)}</p></div><span class="proposal-tag">AGUARDANDO APROVAÇÃO</span></div>${proposal.schedule.map((item) => `<div class="proposal-session"><h4>${safeText(item.day)} · ${safeText(item.title)}</h4>${item.exercises.map((ex) => `<div class="exercise-preview"><span>${safeText(ex.name)}</span><small>${ex.sets} séries · ${safeText(ex.reps)} reps · ${ex.restSeconds}s</small></div>`).join('')}</div>`).join('')}<div class="proposal-actions"><button class="button button-secondary" id="reject-proposal">Descartar</button><button class="button button-secondary" id="new-proposal">Gerar outra variação ↻</button><button class="button button-primary" id="approve-proposal">Aprovar e ativar <span>↗</span></button></div></div>`;
  } else if (active) {
    target.innerHTML = `<div class="proposal-card"><div class="proposal-top"><div><p class="eyebrow">PLANO ATIVO</p><h3>${safeText(active.title)}</h3><p>${safeText(active.summary)}</p></div><span class="proposal-tag">ATIVO</span></div>${active.schedule.map((item, index) => `<div class="proposal-session"><h4>${safeText(item.day)} · ${safeText(item.title)}</h4>${item.exercises.map((ex) => `<div class="exercise-preview"><span>${safeText(ex.name)}</span><small>${ex.sets} × ${safeText(ex.reps)}</small></div>`).join('')}<button class="text-button" data-start-session="${index}">Abrir esta sessão ↗</button></div>`).join('')}<div class="proposal-actions"><button class="button button-secondary" id="new-proposal">Sugerir uma nova divisão</button><button class="button button-primary" data-view="workout">Começar treino <span>↗</span></button></div></div>`;
  } else {
    target.innerHTML = `<div class="panel empty-large"><span class="empty-symbol">▤</span><h3>${profileComplete() ? 'Seu perfil está pronto.' : 'Vamos montar seu primeiro plano?'}</h3><p>${profileComplete() ? 'Gere uma sugestão e revise cada sessão antes de ativar.' : 'Preencha o perfil para criar uma divisão de treino adequada à sua disponibilidade.'}</p><button class="button button-primary" ${profileComplete() ? 'id="new-proposal"' : 'data-view="profile"'}>${profileComplete() ? 'Criar sugestão' : 'Configurar perfil'} <span>↗</span></button></div>`;
  }
  $('#plan-status').classList.toggle('active', Boolean(active));
  $('#plan-status').innerHTML = `<span class="status-dot"></span> ${active ? `Plano ativo · ${active.schedule.length} dias` : 'Nenhum plano ativo'}`;
}
async function readReply(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `IA indisponível (${response.status}).`);
  return data;
}
async function generateProposal() {
  if (!profileComplete()) { toast('Complete seu perfil antes de montar o plano.'); setView('profile'); return; }
  const limitations = state.profile.limitations?.trim() || '';
  if (limitations && !/^(nenhuma|nenhum|n[aã]o|sem|n\/?a|-)$/i.test(limitations)) {
    toast('Você informou limitações. Não vou gerar um plano genérico sem avaliação adequada.');
    setView('coach');
    addSystemMessage('Você registrou uma limitação no perfil. Para uma sugestão individual, descreva o contexto ao treinador conectado e valide qualquer exercício com um profissional habilitado. Não vou sugerir movimentos que possam agravar desconfortos.');
    return;
  }
  if (planBusy) return;
  planBusy = true;
  let failure = '';
  const button = $('#generate-plan');
  if (button) { button.disabled = true; button.textContent = 'Preparando...'; }
  const avoid = window.KGen ? [...window.KGen.namesOf(state.plan), ...window.KGen.namesOf(state.proposal)] : [];
  try {
    if (PLAN_ENGINE !== 'ai') {
      state.proposal = makePlan(state.profile, { avoid });
    } else {
      const response = await fetch('/.netlify/functions/coach', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${state.auth?.accessToken || ''}` },
        body: JSON.stringify({ action: 'plan', profile: state.profile }),
      });
      const data = await readReply(response);
      state.proposal = normalizePlan(data.plan || data);
      state.proposal.source = 'ai';
    }
  } catch (error) {
    failure = error.message;
    state.proposal = makePlan(state.profile, { avoid });
  } finally {
    planBusy = false;
    if (button) { button.disabled = false; button.textContent = '＋ Criar sugestão'; }
  }
  persist(); renderPlan(); setView('plan');
  toast(state.proposal.source === 'ai' ? 'Sugestão preparada pela IA. Revise antes de aprovar.' : `Treino montado para o seu perfil. ${failure || 'Revise antes de aprovar.'}`);
}
function exerciseGuide(name) {
  const key = String(name).toLowerCase();
  let steps = ['Ajuste o equipamento e comece com uma carga leve.', 'Mantenha o tronco estável e faça o movimento de forma controlada.', 'Pare se houver dor aguda, tontura ou desconforto incomum.'];
  if (/agach|leg press|afundo|passada/.test(key)) steps = ['Pés firmes e joelhos acompanhando a direção dos pés.', 'Desça com controle mantendo o tronco estável.', 'Empurre o chão para subir sem travar os joelhos.'];
  else if (/supino|flex[aã]o|peitoral|chest press/.test(key)) steps = ['Apoie bem costas e pés; mantenha punhos alinhados.', 'Desça a carga com controle, cotovelos levemente abaixo da linha dos ombros.', 'Empurre sem perder a posição das escápulas; não force dor no ombro.'];
  else if (/remada|puxada|pulldown|barra fixa/.test(key)) steps = ['Mantenha peito aberto e pescoço neutro.', 'Inicie puxando as escápulas, depois conduza os cotovelos.', 'Retorne devagar sem balançar o tronco.'];
  else if (/terra|stiff|levantamento/.test(key)) steps = ['Aproxime a carga do corpo e contraia o abdômen.', 'Dobre quadril e joelhos mantendo coluna neutra.', 'Suba empurrando o chão, sem puxar com a lombar.'];
  else if (/hip thrust|pelvica|ponte|coice|abdu[cç]|ostra|clamshell/.test(key)) steps = ['Apoie bem os pés e mantenha o abdômen firme.', 'Suba contraindo o glúteo, sem arquear a lombar.', 'Pause 1 s no topo e desça devagar.'];
  else if (/desenvolvimento|ombro/.test(key)) steps = ['Comece com costelas baixas e abdômen firme.', 'Empurre acima da cabeça sem arquear a lombar.', 'Desça controlando e pare se o ombro incomodar.'];
  const video = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} execução correta tutorial`)}`;
  return { steps, video };
}
function renderWorkout() {
  const root = $('#workout-content');
  if (!state.plan?.schedule?.length) {
    root.innerHTML = `<div class="panel empty-large"><span class="empty-symbol">↗</span><h3>Seu próximo treino está esperando.</h3><p>Ative um plano antes de começar uma sessão.</p><button class="button button-primary" data-view="plan">Ver meu plano <span>↗</span></button></div>`;
    return;
  }
  const sessions = state.plan.schedule;
  state.activeSession = Math.min(state.activeSession || 0, sessions.length - 1);
  const active = sessions[state.activeSession];
  const key = `${state.plan.generatedAt}:${state.activeSession}`;
  const typed = root.dataset.key === key ? $$('input', root).map((input) => input.value) : null;
  const isNew = root.dataset.key !== key;
  if (isNew) viewEx = -1;
  root.dataset.key = key;
  const still = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const logsToday = todayLogs(active.title);
  const doneFor = (name) => logsToday.filter((log) => log.exercise === name).sort((a, b) => a.setNumber - b.setNumber);
  const totalSets = active.exercises.reduce((sum, ex) => sum + Number(ex.sets || 0), 0);
  const doneSets = active.exercises.reduce((sum, ex) => sum + Math.min(doneFor(ex.name).length, Number(ex.sets || 0)), 0);
  const currentIndex = active.exercises.findIndex((ex) => doneFor(ex.name).length < Number(ex.sets || 0));
  const timerOn = Boolean(restInterval) && restSession === state.activeSession;
  const pct = totalSets ? Math.round((doneSets / totalSets) * 100) : 0;
  const cards = active.exercises.map((exercise, index) => {
    const guide = exerciseGuide(exercise.name);
    const logs = doneFor(exercise.name);
    const sets = Number(exercise.sets || 0);
    const complete = logs.length >= sets;
    const chipCount = Math.max(sets, logs.length);
    const chips = Array.from({ length: chipCount }, (_, i) => {
      const log = logs[i];
      if (log) return `<li class="done${log.id === lastLogId ? ' fresh' : ''}">✓ ${log.weight == null ? 'sem carga' : `${safeText(log.weight)} kg`} × ${safeText(log.reps)}</li>`;
      return `<li class="${i === logs.length ? 'next' : 'todo'}">Série ${i + 1}</li>`;
    }).join('');
    const last = state.logs.find((log) => log.exercise === exercise.name && !logs.includes(log));
    const lastLine = last ? `<p class="ex-last">Última vez: ${last.weight == null ? 'sem carga' : `${safeText(last.weight)} kg`} × ${safeText(last.reps)}</p>` : '';
    const strip = timerOn && restIndex === index ? `<div class="rest-strip" role="timer"><span class="rs-label">DESCANSO</span><span class="rs-time" data-rest-time>${formatTime(restRemaining)}</span><div class="rs-bar"><i data-rest-bar style="transform:scaleX(${restTotal ? restRemaining / restTotal : 0})"></i></div><div class="rs-actions"><button type="button" id="add-rest">+15 s</button><button type="button" id="stop-timer">Pular descanso</button></div></div>` : '';
    const state_ = complete ? 'is-done' : index === currentIndex ? 'is-current' : '';
    const showVisual = index === currentIndex || index === viewEx;
    return `<article class="ex-card ${state_}${index === viewEx ? ' peek' : ''}" data-ex-card="${index}"><div class="ex-head"><span class="ex-num">${complete ? '✓' : index + 1}</span><div class="ex-title"><h4>${safeText(exercise.name)}</h4><p class="ex-sub">${exercise.sets} × ${safeText(exercise.reps)} · descanso ${Number(exercise.restSeconds || 60)} s</p></div><span class="ex-progress">${Math.min(logs.length, sets)}/${sets}</span></div>${showVisual ? `<div class="ex-visual">${window.KFig ? KFig.render(exercise.name, { ghost: true, still }) : ''}<span class="kf-tag">Movimento em câmera lenta</span><span class="kf-cue">${safeText(guide.steps[1] || guide.steps[0])}</span></div>` : ''}<ol class="set-chips" aria-label="Séries">${chips}</ol>${strip}<button type="button" class="ex-reopen" data-reopen="${index}">Registrar mais uma série</button><div class="set-entry"><label>CARGA (KG)<input type="number" inputmode="decimal" min="0" step="0.5" placeholder="Ex.: 20" value="${state.logs.find((log) => log.exercise === exercise.name)?.weight ?? ''}" data-weight="${index}"></label><label>REPETIÇÕES<input type="number" inputmode="numeric" min="1" step="1" value="${defaultReps(exercise.reps)}" data-reps="${index}"></label><button class="button button-primary" data-log-exercise="${index}">Registrar série ${Math.min(logs.length + 1, Math.max(sets, logs.length + 1))}</button></div>${lastLine}<details class="execution-guide"><summary>Como executar com segurança</summary><p class="ex-note">${safeText(exercise.notes || 'Mantenha o movimento controlado.')}</p><ol>${guide.steps.map((step) => `<li>${safeText(step)}</li>`).join('')}</ol><a href="${guide.video}" target="_blank" rel="noopener noreferrer">Ver vídeos demonstrativos ↗</a></details></article>`;
  }).join('');
  root.innerHTML = `<div class="workout-selector">${sessions.map((item, index) => `<button class="${index === state.activeSession ? 'active' : ''}" data-session="${index}"><small>${safeText(item.day.toUpperCase())}</small><b>${safeText(item.title)}</b></button>`).join('')}</div><div class="workout-banner"><div class="wb-top"><div><p class="eyebrow">SESSÃO ${String(state.activeSession + 1).padStart(2, '0')} / ${String(sessions.length).padStart(2, '0')}</p><h3>${safeText(active.title)}</h3><p>${active.exercises.length} exercícios · ${state.profile?.sessionMinutes || 60} min estimados${state.mood === 'Baixa' ? ' · energia baixa: considere 1 série a menos' : ''}</p></div><div class="wb-ring" role="img" aria-label="${pct}% concluído"><svg viewBox="0 0 64 64"><circle class="ring-bg" cx="32" cy="32" r="26"/><circle class="ring-fg" cx="32" cy="32" r="26" style="--off:${(163.36 * (1 - pct / 100)).toFixed(2)}"/></svg><b>${pct}%</b></div></div><p class="wb-sets"><b>${doneSets}</b> de ${totalSets} séries feitas</p></div><div class="ex-overview${isNew ? ' enter' : ''}">${active.exercises.map((exercise, index) => { const logs = doneFor(exercise.name); const sets = Number(exercise.sets || 0) || 1; const p = Math.min(100, Math.round((logs.length / sets) * 100)); const cls = p >= 100 ? 'is-done' : index === currentIndex ? 'is-current' : ''; return `<button type="button" class="ov-row ${cls}" data-goto="${index}" style="--d:${index * 45}ms"><span class="ov-thumb">${window.KFig ? KFig.render(exercise.name, { still: still || p >= 100 }) : ''}</span><span class="ov-info"><b>${safeText(exercise.name)}</b><small>${exercise.sets} × ${safeText(exercise.reps)} · ${Number(exercise.restSeconds || 60)} s</small></span><span class="ov-pct">${p}%</span><i class="ov-chev" aria-hidden="true">›</i><span class="ov-bar"><i style="width:${p}%"></i></span></button>`; }).join('')}</div><button type="button" class="button button-primary ov-start" id="go-current">${currentIndex < 0 ? 'Ver resumo e concluir' : doneSets ? 'Continuar treino' : 'Começar treino'}</button><div class="exercise-list">${cards}</div><div class="form-actions" style="margin-top:18px"><span>${state.logs.length} séries registradas no histórico</span><button class="button button-secondary" id="finish-session">Concluir sessão ✓</button></div>`;
  if (typed) $$('input', root).forEach((input, i) => { input.value = typed[i] ?? input.value; });
}
function lastSetText(name) {
  const last = state.logs.find((log) => log.exercise === name);
  return last ? ` Último: ${last.weight == null ? 'sem carga' : `${last.weight} kg`} × ${last.reps}.` : '';
}
function defaultReps(reps) { const match = String(reps).match(/\d+/); return match ? match[0] : '10'; }
function formatTime(seconds) { return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`; }
function tickTimer() {
  if (!restInterval) return;
  restRemaining = Math.max(0, Math.ceil((restEnd - Date.now()) / 1000));
  $$('[data-rest-time]').forEach((el) => { el.textContent = formatTime(restRemaining); });
  $$('[data-rest-bar]').forEach((el) => { el.style.transform = `scaleX(${restTotal ? restRemaining / restTotal : 0})`; });
  if (restRemaining <= 0) {
    clearInterval(restInterval); restInterval = null; restIndex = -1;
    toast('Descanso concluído. Quando estiver pronto, siga para a próxima série.'); navigator.vibrate?.([120, 80, 120]); beep();
    renderWorkout();
  }
}
function startTimer(seconds, index = -1) {
  clearInterval(restInterval); restRemaining = Math.max(0, Number(seconds) || 60); restTotal = restRemaining; restEnd = Date.now() + restRemaining * 1000;
  restIndex = index; restSession = state.activeSession;
  restInterval = setInterval(tickTimer, 500); renderWorkout();
}
function stopTimer() { clearInterval(restInterval); restInterval = null; restRemaining = 0; restIndex = -1; renderWorkout(); }
document.addEventListener('visibilitychange', tickTimer);
let audio = null;
function beep() {
  if (!audio) return;
  const tone = audio.createOscillator(); tone.frequency.value = 880; tone.connect(audio.destination);
  tone.start(); tone.stop(audio.currentTime + 0.25);
}
function pop(selector) {
  const el = $(selector); if (!el) return;
  el.classList.remove('fc-pop'); void el.offsetWidth; el.classList.add('fc-pop');
}
function celebrate() {
  const burst = document.createElement('div'); burst.className = 'celebration';
  burst.innerHTML = '<i>✳</i><i>●</i><i>◆</i><i>✦</i><i>●</i><i>◆</i>';
  document.body.append(burst); setTimeout(() => burst.remove(), 1100);
}
function weekStreak() {
  const monday = (value) => { const d = new Date(value); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
  const weeks = new Set(state.logs.map((log) => monday(log.createdAt).getTime()));
  const cursor = monday(Date.now());
  if (!weeks.has(cursor.getTime())) cursor.setDate(cursor.getDate() - 7);
  let total = 0;
  while (weeks.has(cursor.getTime())) { total += 1; cursor.setDate(cursor.getDate() - 7); }
  return total;
}
function recordSet(index) {
  const exercise = state.plan.schedule[state.activeSession].exercises[index];
  const weight = $(`[data-weight="${index}"]`).value.trim();
  const reps = Number($(`[data-reps="${index}"]`).value);
  if (!Number.isInteger(reps) || reps < 1 || reps > 100) { toast('Informe um número válido de repetições.'); return; }
  if (weight && (!Number.isFinite(Number(weight)) || Number(weight) < 0 || Number(weight) > 1000)) { toast('Confira o valor da carga.'); return; }
  const sessionTitle = state.plan.schedule[state.activeSession].title;
  const setNumber = todayLogs(sessionTitle).filter((log) => log.exercise === exercise.name).length + 1;
  const best = Math.max(0, ...state.logs.filter((log) => log.exercise === exercise.name).map((log) => log.weight || 0));
  const isRecord = best > 0 && Number(weight) > best;
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch {}
  state.logs.unshift({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), exercise: exercise.name, weight: weight ? Number(weight) : null, reps, setNumber, sessionTitle, createdAt: new Date().toISOString() });
  lastLogId = state.logs[0].id; viewEx = -1; persist(); renderHome(); startTimer(exercise.restSeconds || 60, index); toast(isRecord ? `Novo recorde de carga: ${Number(weight)} kg em ${exercise.name}!` : `Série registrada · ${exercise.name}`);
  pop(isRecord ? `[data-log-exercise="${index}"]` : '.rest-strip');
  scrollToExercise(index);
  navigator.wakeLock?.request('screen').then((lock) => setTimeout(() => lock.release(), (exercise.restSeconds || 60) * 1000)).catch(() => {});
}
function scrollToExercise(index) {
  const card = $(`[data-ex-card="${index}"]`); if (!card) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  requestAnimationFrame(() => card.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }));
}
function finishSession() {
  const session = state.plan.schedule[state.activeSession];
  const count = state.logs.filter((log) => log.sessionTitle === session.title && new Date(log.createdAt).toDateString() === new Date().toDateString()).length;
  if (!count) { toast('Registre ao menos uma série antes de concluir a sessão.'); return; }
  state.sessions.unshift({ title: session.title, sets: count, date: new Date().toISOString() });
  toast(`Sessão marcada como concluída. ${count} séries registradas hoje.`);
  celebrate(); showSummary(session.title, todayLogs(session.title));
  state.activeSession = (state.activeSession + 1) % state.plan.schedule.length;
  persist(); renderWorkout(); renderHome();
}
function renderHistory() {
  const logs = state.logs || [];
  const uniqueDays = new Set(logs.map((l) => new Date(l.createdAt).toDateString())).size;
  const volume = logs.reduce((sum, log) => sum + (Number(log.weight || 0) * Number(log.reps || 0)), 0);
  const thisWeek = weeklyVolume(logs);
  const previousStart = new Date(weekStart()); previousStart.setDate(previousStart.getDate() - 7);
  const previousWeek = weeklyVolume(logs, previousStart) - weeklyVolume(logs, weekStart());
  const change = previousWeek > 0 ? Math.round((thisWeek - previousWeek) / previousWeek * 100) : null;
  const bestLoads = new Map(); logs.forEach((log) => { if (log.weight != null) bestLoads.set(log.exercise, Math.max(bestLoads.get(log.exercise) || 0, Number(log.weight))); });
  const best = [...bestLoads.entries()].sort((a, b) => b[1] - a[1])[0];
  const stat = (cls, label, value, dec, unit, foot) => `<div class="history-stat ${cls}"><small>${label}</small><b><span data-count="${value}" data-dec="${dec}">${value}</span>${unit ? `<small>${unit}</small>` : ''}</b><span>${foot}</span></div>`;
  $('#history-summary').innerHTML = stat('glow', 'VOLUME TOTAL', Math.round(volume), 0, 'kg·rep', 'Desde o início') + stat('', 'SÉRIES REGISTRADAS', logs.length, 0, '', `${uniqueDays} dias em movimento`) + stat('', 'ESTA SEMANA', Math.round(thisWeek), 0, 'kg·rep', change === null ? 'Seu primeiro comparativo' : `<em class="${change >= 0 ? 'up' : 'down'}">${change >= 0 ? '↑' : '↓'} ${Math.abs(change)}%</em> versus anterior`) + stat('', 'MELHOR CARGA', best ? best[1] : 0, 1, best ? 'kg' : '', best ? safeText(best[0]) : 'Registre uma série');
  runCounts($('#history-summary'));
  renderTrends(logs);
  const shown = ui.ex === 'all' ? logs : logs.filter((log) => log.exercise === ui.ex);
  $('#history-list').innerHTML = shown.length ? shown.slice(0, 80).map((log, n) => `<div class="history-row" style="--i:${Math.min(n, 12)}"><span>${safeText(log.exercise)}</span><span>${log.weight == null ? '—' : `${log.weight} kg`}</span><span>${log.reps} reps</span><span class="history-date">${formatDate(log.createdAt)}</span></div>`).join('') : `<div class="empty-state"><span class="empty-symbol">⌁</span><b>Seus registros aparecerão aqui.</b><p>Complete uma sessão e registre a primeira série.</p></div>`;
}
function renderCoachContext() {
  let deck = $('#coach-command-deck');
  if (!deck) {
    deck = document.createElement('div'); deck.id = 'coach-command-deck'; deck.className = 'coach-command-deck';
    deck.innerHTML = `<button data-coach-prompt="Faça um check-in rápido comigo: energia, recuperação e prioridade de hoje."><span>◌</span><b>Check-in</b><small>Como ajustar hoje</small></button><button data-coach-prompt="Quero progredir nas cargas com segurança. Qual é o melhor próximo passo?"><span>↗</span><b>Progredir</b><small>Carga e consistência</small></button><button data-coach-prompt="Estou sem motivação para treinar hoje. Me ajude com um plano simples para não perder o ritmo."><span>✳</span><b>Motivação</b><small>Um passo possível</small></button><button data-coach-prompt="Tenho uma dúvida livre e quero uma resposta clara."><span>?</span><b>Pergunte qualquer coisa</b><small>Estou aqui para ajudar</small></button>`;
    $('#view-coach .coach-layout').before(deck);
  }
  $('#coach-objective').textContent = state.profile?.objective || 'Ainda não definido';
  $('#coach-days').textContent = state.profile?.daysPerWeek ? `${state.profile.daysPerWeek} dias/semana` : '—';
  $('#coach-plan').textContent = state.plan?.title || 'Sem plano ativo';
  if (!state.auth?.accessToken) {
    $('#ai-status-title').textContent = 'SEU MOMENTO';
    $('#ai-status-sub').textContent = 'Vamos cuidar do seu ritmo';
  }
  renderChat();
}
function renderChat() {
  const root = $('#chat-messages');
  const messages = state.messages.slice(-60);
  if (!messages.length) {
    root.innerHTML = `<div class="chat-message assistant"><div class="bubble-avatar">✳</div><div class="bubble"><small>KINEVOA · AGORA</small><p>Oi! Sou seu treinador. Posso ajudar a organizar seu treino, revisar sua rotina e registrar como você está se sentindo. Por onde começamos?</p></div></div>`;
  } else {
    root.innerHTML = messages.map((msg) => `<div class="chat-message ${msg.role === 'user' ? 'user' : 'assistant'}">${msg.role === 'assistant' ? '<div class="bubble-avatar">✳</div>' : ''}<div class="bubble"><small>${msg.role === 'user' ? 'VOCÊ' : 'KINEVOA'}</small><p>${safeText(msg.content)}</p>${msg.role === 'assistant' ? `<button class="text-button speak-button" data-speak="${encodeURIComponent(msg.content)}">Ouvir resposta 🔊</button>` : ''}</div></div>`).join('');
  }
  root.scrollTop = root.scrollHeight;
}
function addSystemMessage(content) {
  state.messages.push({ role: 'assistant', content, createdAt: new Date().toISOString() }); persist(); renderChat();
}
function localCoachReply(message) {
  const text = message.toLowerCase();
  if (/n[aã]o (quero|quero mais|consigo).*(viver|viva)|me matar|suic[ií]d/.test(text)) return 'Sinto muito que você esteja passando por isso. Você merece apoio agora: no Brasil, ligue ou converse com o CVV pelo 188 (24 horas). Se houver risco imediato, ligue para o SAMU 192 ou procure uma emergência. Se puder, avise alguém de confiança e não fique só.';
  if (/(emagrec|perd).*(\b[5-9]\b|\d{2,})\s*kg.*(semana|dias)|\d+\s*kg.*(1|duas|2)\s*seman/.test(text)) return 'Essa é uma meta muito acelerada e pode colocar sua saúde em risco. Não vou sugerir uma estratégia extrema. Um caminho seguro é definir uma meta gradual com acompanhamento de nutricionista ou médico, especialmente se houver sintomas, histórico de transtorno alimentar ou alguma condição de saúde.';
  if (/\bdor(es)?\b|doendo|d[oó]i\b|machuc|les[aã]o|desconforto|tontura|falta de ar/.test(text)) return 'Não tente treinar por cima de uma dor. Interrompa o movimento que causa o desconforto e procure orientação de um profissional habilitado. Posso ajudar a registrar o que você relatou, mas não consigo diagnosticar a causa.';
  if (/cansad|exaust|sem energia|sono ruim/.test(text)) return `Vamos ajustar a expectativa de hoje${initialName() ? `, ${initialName()}` : ''}. Considere reduzir o volume, alongar o aquecimento ou fazer uma sessão mais leve. Não precisa compensar um dia de pouca energia com excesso de esforço. Quer revisar a sessão de hoje?`;
  if (/carga|peso|progred|aument/.test(text)) return 'Para progredir com segurança, observe primeiro a qualidade das repetições e se você concluiu todas as séries dentro da faixa planejada. Registre a carga e as repetições por algumas sessões; só então considere um pequeno aumento, sem sacrificar a técnica.';
  if (/treino|plano|semana|hoje/.test(text)) return state.plan ? `Seu plano atual é “${state.plan.title}”, com ${state.plan.schedule.length} sessões. Abra “Treino de hoje” para registrar as séries. Se quiser mudar a divisão, posso ajudar a revisar a proposta antes de você aprovar outra.` : 'Ainda não temos um plano ativo. Complete seu perfil e abra “Meu plano” para criar uma proposta. Você poderá revisar e aprovar antes de ativar.';
  if (/peito|costas|perna|ombro|bra[cç]o/.test(text)) return 'Posso ajudar a organizar o grupo muscular e revisar o volume semanal. O ideal é distribuir o trabalho com recuperação suficiente e escolher exercícios compatíveis com sua experiência, equipamentos e eventuais limitações.';
  if (/comi|aliment|dieta|prote[ií]na|caloria/.test(text)) return 'Posso ajudar com hábitos alimentares gerais para apoiar sua rotina, como regularidade, hidratação e refeições compatíveis com sua rotina. Para metas clínicas, restrições ou um plano alimentar individual, o caminho seguro é conversar com nutricionista.';
  if (/ansios|triste|desanimad|estress/.test(text)) return 'Sinto que esteja pesado. Você não precisa transformar um dia difícil em desempenho. Se fizer sentido, escolha algo pequeno agora: água, uma caminhada curta, descanso ou falar com alguém de confiança. Se esse sentimento estiver intenso ou persistente, procure apoio profissional.';
  if (/^\s*(ol[aá]|oi\b|bom dia|boa tarde|boa noite)/.test(text)) return `Olá${initialName() ? `, ${initialName()}` : ''}! Como está sua energia para treinar hoje? Posso falar sobre o plano, registrar seu desempenho ou ajudar a adaptar a rotina.`;
  return `Entendi. ${state.profile ? `Considerando seu objetivo de ${state.profile.objective.toLowerCase()} e sua rotina de ${state.profile.daysPerWeek} dias por semana, ` : ''}posso ajudar a organizar o próximo passo. Me conte se isso está relacionado ao seu treino de hoje, à recuperação ou à evolução das cargas.`;
}
async function sendChat(text) {
  const message = String(text || '').trim();
  if (!message) return;
  if (chatBusy) { toast('Aguarde a resposta anterior.'); return; }
  if (/^(monte|crie|gere).*(treino|plano)/i.test(message)) { $('#chat-input').value = ''; setView('plan'); await generateProposal(); return; }
  chatBusy = true;
  $('#ai-status-sub').textContent = 'Pensando...';
  $('#chat-input').value = '';
  state.messages.push({ role: 'user', content: message, createdAt: new Date().toISOString() });
  renderChat(); persist();
  let reply;
  try {
    const response = await fetch('/.netlify/functions/coach', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${state.auth?.accessToken || ''}` },
      body: JSON.stringify({ action: 'chat', message, profile: state.profile && { ...state.profile, energiaHoje: state.mood, seriesRecentes: state.logs.slice(0, 8).map((l) => `${l.exercise}: ${l.weight ?? '-'}kg x ${l.reps}`) }, plan: state.plan, history: state.messages.slice(-13, -1).map(({ role, content }) => ({ role, content })) }),
    });
    const data = await readReply(response);
    reply = String(data.reply || '').trim();
    if (!reply) throw new Error('Empty response');
    $('#ai-status-title').textContent = 'SEU TREINADOR';
    $('#ai-status-sub').textContent = 'Pensando junto com você';
    $('#connection-label').textContent = 'Tudo pronto para você';
  } catch (error) {
    if (state.auth?.accessToken) toast(error.message);
    reply = localCoachReply(message);
    $('#ai-status-title').textContent = 'SEU TREINADOR';
    $('#ai-status-sub').textContent = 'Aqui para ajudar no seu treino';
  }
  state.messages.push({ role: 'assistant', content: reply, createdAt: new Date().toISOString() });
  chatBusy = false;
  persist(); renderChat();
}
function speak(text) {
  if (!('speechSynthesis' in window)) { toast('A leitura de voz não está disponível neste navegador.'); return; }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(String(text));
  utterance.lang = 'pt-BR'; utterance.rate = .96; utterance.pitch = 1;
  window.speechSynthesis.speak(utterance);
}
function startVoiceInput() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    $('#voice-note').textContent = 'Seu navegador não oferece ditado direto neste app. Toque no campo de mensagem e use o microfone do teclado do iPhone/Android.';
    $('#chat-input').focus();
    toast('Use o microfone do teclado para ditar sua mensagem.');
    return;
  }
  if (recognition) { try { recognition.stop(); } catch {} }
  recognition = new Recognition();
  recognition.lang = 'pt-BR'; recognition.interimResults = false; recognition.maxAlternatives = 1;
  const button = $('#mic-button');
  button.classList.add('recording'); button.textContent = '●';
  $('#voice-note').textContent = 'Ouvindo... fale sua mensagem. Ela aparecerá no campo para você revisar.';
  recognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || '';
    if (transcript) $('#chat-input').value = transcript;
    $('#voice-note').textContent = 'Mensagem transcrita. Revise e toque em enviar.';
  };
  recognition.onerror = (event) => {
    $('#voice-note').textContent = event.error === 'not-allowed' ? 'Permita o uso do microfone nas configurações do navegador.' : 'Não consegui captar a fala. Você pode usar o ditado do teclado.';
  };
  recognition.onend = () => { button.classList.remove('recording'); button.textContent = '⌁'; };
  try { recognition.start(); } catch { button.classList.remove('recording'); button.textContent = '⌁'; toast('Não foi possível iniciar o microfone.'); }
}
function saveProfileFromForm(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const profile = Object.fromEntries(form.entries());
  delete profile.accessCode; // campo legado oculto: nunca persista segredos no perfil
  profile.name = String(profile.name || '').trim();
  profile.daysPerWeek = Number(profile.daysPerWeek || 3);
  profile.sessionMinutes = Number(profile.sessionMinutes || 60);
  if (!profile.name) { toast('Informe como quer ser chamado.'); $('#p-name').focus(); return; }
  if (profile.age && (Number(profile.age) < 16 || Number(profile.age) > 100)) { toast('Confira a idade informada.'); return; }
  state.profile = profile; persist(); updateTopbar(); renderHome(); renderCoachContext(); toast('Perfil salvo. Vamos construir sua rotina.'); setView('home');
}
function approveProposal() {
  if (!state.proposal) return;
  clearInterval(restInterval); restInterval = null; restRemaining = 0; state.plan = state.proposal; state.proposal = null; state.activeSession = 0; persist(); renderPlan(); renderHome(); toast('Plano aprovado e ativado.'); setView('workout');
}
function exportData() {
  const backup = { ...state, auth: null };
  const blob = new Blob([JSON.stringify({ app: 'FitCoach', exportedAt: new Date().toISOString(), ...backup }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `fitcoach-backup-${new Date().toISOString().slice(0,10)}.json`; anchor.click(); URL.revokeObjectURL(url); toast('Backup exportado.');
}

async function importData(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== 'FitCoach' || !Array.isArray(data.logs)) throw new Error();
    const logs = data.logs.map((log) => ({ ...log, exercise: String(log.exercise), weight: log.weight == null ? null : Number(log.weight) || 0, reps: Number(log.reps) || 0 }));
    const plan = data.plan ? normalizePlan(data.plan) : null;
    if (!confirm('Substituir os dados deste aparelho pelos do backup?')) return;
    const revive = (kind, list) => list.map((item) => (state.deleted.includes(`${kind}|${recordId(kind, item)}`) ? { ...item, id: `${recordId(kind, item)}-r${Date.now()}` } : item));
    state = { ...state, profile: data.profile || null, plan, proposal: null, logs: revive('log', logs), sessions: revive('session', Array.isArray(data.sessions) ? data.sessions : []), messages: revive('message', Array.isArray(data.messages) ? data.messages : []), activeSession: 0 };
    persist(); init(); toast('Backup restaurado.');
  } catch { toast('Esse arquivo não é um backup válido do FitCoach.'); }
}
$('#import-data').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', (event) => { const [file] = event.target.files; if (file) importData(file); event.target.value = ''; });

// Event delegation keeps navigation working after dynamic rendering.
document.addEventListener('click', (event) => {
  const viewButton = event.target.closest('[data-view]');
  if (viewButton) { setView(viewButton.dataset.view); return; }
  const sessionButton = event.target.closest('[data-session]');
  if (sessionButton) { state.activeSession = Number(sessionButton.dataset.session); persist(); renderWorkout(); return; }
  const gotoRow = event.target.closest('[data-goto]');
  if (gotoRow) { viewEx = Number(gotoRow.dataset.goto); renderWorkout(); scrollToExercise(viewEx); return; }
  if (event.target.closest('#go-current')) {
    const cards = $$('.ex-card'); const cur = cards.findIndex((c) => c.classList.contains('is-current'));
    if (cur >= 0) scrollToExercise(cur); else $('#finish-session')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  }
  const startButton = event.target.closest('[data-start-session]');
  if (startButton) { state.activeSession = Number(startButton.dataset.startSession); persist(); setView('workout'); return; }
  const logButton = event.target.closest('[data-log-exercise]');
  if (logButton) { recordSet(Number(logButton.dataset.logExercise)); return; }
  const speakButton = event.target.closest('[data-speak]');
  if (speakButton) { speak(decodeURIComponent(speakButton.dataset.speak)); return; }
  const coachPrompt = event.target.closest('[data-coach-prompt]');
  if (coachPrompt) { sendChat(coachPrompt.dataset.coachPrompt); return; }
  if (event.target.closest('#approve-proposal')) approveProposal();
  if (event.target.closest('#reject-proposal')) { state.proposal = null; persist(); renderPlan(); toast('Sugestão descartada.'); }
  if (event.target.closest('#new-proposal')) generateProposal();
  if (event.target.closest('#finish-session')) finishSession();
  if (event.target.closest('#stop-timer')) stopTimer();
  if (event.target.closest('#add-rest') && restInterval) { restEnd += 15000; restTotal += 15; tickTimer(); }
  const reopen = event.target.closest('[data-reopen]');
  if (reopen) reopen.closest('.ex-card').classList.add('reopen');
  if (event.target.closest('#clear-chat')) { forget('message'); state.messages = []; persist(); renderChat(); toast('Conversa limpa neste aparelho.'); }
  if (event.target.closest('#clear-logs')) { if (confirm('Apagar todos os registros de treino, inclusive do banco de dados?')) { forget('log'); forget('session'); state.logs = []; state.sessions = []; persist(); renderHistory(); renderHome(); toast('Histórico apagado.'); } }
  if (event.target.closest('#export-data')) exportData();
});
$('#hero-action').addEventListener('click', () => setView(state.plan ? 'workout' : (profileComplete() ? 'plan' : 'profile')));
$$('[data-hero-mood]').forEach((button) => button.addEventListener('click', () => {
  state.mood = button.dataset.heroMood; state.moodDate = new Date().toDateString();
  state.moods.unshift({ id: `${Date.now()}`, mood: state.mood, createdAt: new Date().toISOString() });
  persist(); renderHome(); pop(button);
}));
$('#profile-form').addEventListener('submit', saveProfileFromForm);
$('#auth-form').addEventListener('submit', authenticate);
$('#auth-switch').addEventListener('click', () => setAuthMode(authMode === 'signup' ? 'signin' : 'signup'));
$('#forgot-password').addEventListener('click', async () => {
  const email = $('#auth-email').value.trim(); if (!email) { $('#auth-feedback').textContent = 'Informe seu e-mail para receber as instruções.'; return; }
  const response = await fetch('/.netlify/functions/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'reset', email }) });
  const data = await response.json().catch(() => ({})); $('#auth-feedback').textContent = data.message || data.error || 'Não foi possível solicitar a redefinição.';
});
$('#auth-dismiss').addEventListener('click', closeAuthGate);
$('#open-account').addEventListener('click', () => openAuthGate('signup'));
$('#logout').addEventListener('click', () => { state.auth = null; persist(); updateAuthGate(); toast('Você saiu da conta neste aparelho.'); });
$('#delete-account').addEventListener('click', async () => {
  if (!state.auth?.accessToken) return toast('Entre em uma conta para excluí-la.');
  if (!confirm('Excluir permanentemente sua conta e seus dados sincronizados? Esta ação não pode ser desfeita.')) return;
  const response = await fetch('/.netlify/functions/auth', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${state.auth.accessToken}` }, body: JSON.stringify({ action: 'delete' }) });
  if (!response.ok) return toast('Não foi possível excluir a conta agora. Tente novamente.');
  state = JSON.parse(JSON.stringify(defaultState)); persist(); updateAuthGate(); toast('Conta e dados sincronizados excluídos.');
});
$('#generate-plan').addEventListener('click', generateProposal);
$('#chat-form').addEventListener('submit', (event) => { event.preventDefault(); sendChat($('#chat-input').value); });
$('#mic-button').addEventListener('click', startVoiceInput);
$('#mood-options').addEventListener('click', (event) => {
  const btn = event.target.closest('[data-mood]'); if (!btn) return;
  state.mood = btn.dataset.mood; state.moodDate = new Date().toDateString(); state.moods.unshift({ id: `${Date.now()}`, mood: state.mood, createdAt: new Date().toISOString() }); persist(); renderHome(); pop(`#mood-options [data-mood="${state.mood}"]`);
});
$('#chat-suggestions').addEventListener('click', (event) => {
  const btn = event.target.closest('button'); if (btn) sendChat(btn.textContent);
});

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault(); deferredInstallPrompt = event; $('#install-button').hidden = false;
});
$('#install-button').addEventListener('click', async () => {
  if (!deferredInstallPrompt) { toast('No iPhone: Safari → Compartilhar → Adicionar à Tela de Início.'); return; }
  deferredInstallPrompt.prompt(); await deferredInstallPrompt.userChoice; deferredInstallPrompt = null; $('#install-button').hidden = true;
});
window.addEventListener('online', () => { $('#connection-label').textContent = 'Tudo pronto para você'; });
window.addEventListener('offline', () => { $('#connection-label').textContent = 'Seu treino continua com você'; });
document.addEventListener('pointerdown', (event) => {
  const button = event.target.closest('.button, .mood-options button, .nav-item');
  if (!button || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const dot = document.createElement('i'); dot.className = 'fc-ripple';
  const rect = button.getBoundingClientRect(); dot.style.left = `${event.clientX - rect.left}px`; dot.style.top = `${event.clientY - rect.top}px`;
  button.append(dot); setTimeout(() => dot.remove(), 550);
});

// Register the service worker only on HTTPS or localhost.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

$('.brand').addEventListener('click', (event) => { event.preventDefault(); setView('home'); });
if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !navigator.standalone) $('#install-button').hidden = false;

// ---------- Interatividade e animações (Visão geral / Evolução) ----------
const ui = { ring: 'sets', metric: 'volume', ex: 'all' };
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt = (n, dec = 0) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
function setCount(el, to, dec = 0) {
  if (!el) return;
  const from = Number(el.dataset.v ?? 0); el.dataset.v = to;
  if (reduced() || from === to) { el.textContent = fmt(to, dec); return; }
  const t0 = performance.now();
  const step = (t) => { const k = Math.min(1, (t - t0) / 900); el.textContent = fmt(from + (to - from) * (1 - Math.pow(1 - k, 3)), dec); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function runCounts(root) { $$('[data-count]', root).forEach((el) => setCount(el, Number(el.dataset.count), Number(el.dataset.dec || 0))); }
const METRICS = { volume: ['Volume', 'kg·rep'], sets: ['Séries', 'séries'], load: ['Carga máx.', 'kg'] };
function weekSeries(logs, n = 8) {
  return Array.from({ length: n }, (_, i) => {
    const s = new Date(weekStart()); s.setDate(s.getDate() - (n - 1 - i) * 7); const e = new Date(s); e.setDate(e.getDate() + 7);
    const w = logs.filter((l) => { const d = new Date(l.createdAt); return d >= s && d < e; });
    return { label: s.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', ''), volume: w.reduce((a, l) => a + Number(l.weight || 0) * Number(l.reps || 0), 0), sets: w.length, load: Math.max(0, ...w.map((l) => Number(l.weight || 0))) };
  });
}
function renderTrends(all) {
  let root = $('#history-trends');
  if (!root) { root = document.createElement('section'); root.id = 'history-trends'; root.className = 'history-trends'; $('#history-summary').after(root); }
  const names = [...new Set(all.map((l) => l.exercise))];
  if (ui.ex !== 'all' && !names.includes(ui.ex)) ui.ex = 'all';
  const logs = ui.ex === 'all' ? all : all.filter((l) => l.exercise === ui.ex);
  const weeks = weekSeries(logs), key = ui.metric, [mName, unit] = METRICS[key];
  const vals = weeks.map((w) => w[key]), max = Math.max(1, ...vals);
  const pts = vals.map((v, i) => [i / (vals.length - 1) * 100, 92 - v / max * 78]);
  const line = pts.map(([x, y], i) => { if (!i) return `M${x},${y}`; const [px, py] = pts[i - 1], cx = (px + x) / 2; return `C${cx},${py} ${cx},${y} ${x},${y}`; }).join(' ');
  const last = vals[vals.length - 1], prev = vals[vals.length - 2];
  const delta = prev > 0 ? Math.round((last - prev) / prev * 100) : null;
  const prs = names.map((n) => { const ls = all.filter((l) => l.exercise === n && l.weight != null).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)); if (!ls.length) return null; const best = Math.max(...ls.map((l) => l.weight)); return { n, best, gain: best - ls[0].weight, count: ls.length }; }).filter(Boolean).sort((a, b) => b.count - a.count).slice(0, 4);
  const topBest = Math.max(1, ...prs.map((p) => p.best));
  const sum = (a, k) => a.reduce((s, w) => s + w[k], 0), cur = weeks.slice(4), old = weeks.slice(0, 4);
  const cmp = [['Volume', sum(cur, 'volume'), sum(old, 'volume'), 'kg·rep'], ['Séries', sum(cur, 'sets'), sum(old, 'sets'), 'séries'], ['Carga máx.', Math.max(...cur.map((w) => w.load)), Math.max(...old.map((w) => w.load)), 'kg']].map(([n, a, b, u]) => { const d = b > 0 ? Math.round((a - b) / b * 100) : null; return `<div><small>${n}</small><b>${fmt(a)} <small>${u}</small></b><span class="${d === null ? '' : d >= 0 ? 'up' : 'down'}">${d === null ? 'sem base anterior' : `${d >= 0 ? '↑' : '↓'} ${Math.abs(d)}% vs. ${fmt(b)}`}</span></div>`; }).join('');
  const html = `<article class="trend-card"><div class="trends-heading"><div><p class="eyebrow">TENDÊNCIA · 8 SEMANAS</p><h3>${mName}${ui.ex === 'all' ? '' : ` · ${safeText(ui.ex)}`}</h3></div><span class="${delta === null ? '' : delta >= 0 ? 'up' : 'down'}">${delta === null ? (all.length ? 'Acompanhe o ritmo, não a perfeição.' : 'Seu gráfico aparecerá aqui.') : `${delta >= 0 ? '↑' : '↓'} ${Math.abs(delta)}% vs. semana anterior`}</span></div>
<div class="seg">${Object.entries(METRICS).map(([k, [name]]) => `<button class="${k === key ? 'on' : ''}" data-metric="${k}">${name}</button>`).join('')}</div>
<div class="chart-wrap"><svg class="chart-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8f36b" stop-opacity=".32"/><stop offset="1" stop-color="#c8f36b" stop-opacity="0"/></linearGradient></defs>${[25, 50, 75].map((y) => `<line x1="0" x2="100" y1="${y}" y2="${y}" class="grid"/>`).join('')}<path class="area" d="${line} L100,100 L0,100 Z"/><path class="stroke" pathLength="1" d="${line}"/></svg>${pts.map(([x, y], i) => `<button class="dot ${vals[i] ? '' : 'zero'}" style="left:${x}%;top:${y}%;--i:${i}" aria-label="${weeks[i].label}: ${fmt(vals[i])} ${unit}"><span class="tip"><b>${weeks[i].label}</b>${fmt(vals[i])} ${unit}</span></button>`).join('')}</div>
<div class="chart-axis">${weeks.map((w) => `<small>${w.label}</small>`).join('')}</div>
<div class="chips"><button class="${ui.ex === 'all' ? 'on' : ''}" data-ex="all">Geral</button>${names.slice(0, 8).map((n) => `<button class="${ui.ex === n ? 'on' : ''}" data-ex="${safeText(n)}">${safeText(n)}</button>`).join('')}</div><div class="cmp"><p class="eyebrow">ÚLTIMAS 4 SEMANAS × 4 ANTERIORES</p><div class="cmp-grid">${cmp}</div></div></article>
<article class="pr-card"><p class="eyebrow">RECORDES PESSOAIS</p><h3>Suas cargas</h3>${prs.length ? prs.map((p, i) => `<button class="pr-row" data-ex="${safeText(p.n)}" style="--i:${i}"><div><b>${safeText(p.n)}</b><small>${p.count} registros${p.gain > 0 ? ` · <em class="up">+${fmt(p.gain, 1)} kg</em>` : ''}</small></div><strong>${fmt(p.best, 1)}<small>kg</small></strong><i style="--w:${p.best / topBest * 100}%"></i></button>`).join('') : '<p class="muted-note">Registre cargas para ver seus recordes e quanto você evoluiu.</p>'}</article>`;
  if (root._html !== html) { root._html = html; root.innerHTML = html; }
}
document.addEventListener('click', (event) => {
  const metric = event.target.closest('[data-metric]'), ex = event.target.closest('[data-ex]'), ring = event.target.closest('[data-ring]');
  if (metric) { ui.metric = metric.dataset.metric; renderHistory(); }
  else if (ex) { ui.ex = ex.dataset.ex === ui.ex ? 'all' : ex.dataset.ex; renderHistory(); }
  else if (ring) { ui.ring = ui.ring === 'sets' ? 'days' : 'sets'; renderHome(); }
});
document.addEventListener('pointermove', (event) => {
  const card = event.target.closest?.('.metric-card,.consistency-card,.week-activity,.insight-card,.history-stat,.heat-card,.badges-card,.trend-card,.pr-card');
  if (card) { const r = card.getBoundingClientRect(); card.style.setProperty('--mx', `${event.clientX - r.left}px`); card.style.setProperty('--my', `${event.clientY - r.top}px`); }
  const hero = event.target.closest?.('.hero-panel');
  if (hero && !reduced()) { const r = hero.getBoundingClientRect(); hero.style.setProperty('--px', ((event.clientX - r.left) / r.width - .5).toFixed(3)); hero.style.setProperty('--py', ((event.clientY - r.top) / r.height - .5).toFixed(3)); }
});

function showSummary(title, logs) {
  const vol = Math.round(logs.reduce((s, l) => s + Number(l.weight || 0) * l.reps, 0));
  const mins = Math.max(1, Math.round((Date.now() - Math.min(...logs.map((l) => new Date(l.createdAt)))) / 60000));
  const todayStr = new Date().toDateString();
  const records = [...new Set(logs.map((l) => l.exercise))].filter((n) => {
    const top = Math.max(0, ...logs.filter((l) => l.exercise === n).map((l) => l.weight || 0));
    const before = Math.max(0, ...state.logs.filter((l) => l.exercise === n && new Date(l.createdAt).toDateString() !== todayStr).map((l) => l.weight || 0));
    return before > 0 && top > before;
  });
  const exercises = new Set(logs.map((l) => l.exercise)).size;
  ui.share = { title: `Sessão concluída · ${title}`, lines: [`${logs.length} séries · ${exercises} exercícios`, `${fmt(vol)} kg·rep de volume`, `${mins} min de treino`, ...records.map((n) => `Recorde: ${n}`)] };
  $('.sum-modal')?.remove();
  const modal = document.createElement('div'); modal.className = 'sum-modal';
  modal.innerHTML = `<div class="sum-card" role="dialog" aria-modal="true" aria-label="Resumo da sessão"><span class="sum-check">✓</span><p class="eyebrow">SESSÃO CONCLUÍDA</p><h2>${safeText(title)}</h2><div class="sum-grid"><div><b data-count="${logs.length}">0</b><small>séries</small></div><div><b data-count="${vol}">0</b><small>kg·rep</small></div><div><b data-count="${mins}">0</b><small>minutos</small></div></div>${records.length ? `<div class="sum-prs">${records.map((n) => `<span>🏆 Recorde em ${safeText(n)}</span>`).join('')}</div>` : '<p class="muted-note">Boa! Consistência é o que constrói resultado.</p>'}<div class="sum-actions"><button class="button button-secondary" data-share="session">Compartilhar ↗</button><button class="button button-primary" data-close-summary>Continuar</button></div></div>`;
  document.body.append(modal); runCounts(modal); modal.querySelector('[data-close-summary]').focus();
}
async function shareCard({ title, lines }) {
  const c = document.createElement('canvas'); c.width = c.height = 1080; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 1080, 1080); bg.addColorStop(0, '#1b2b1e'); bg.addColorStop(1, '#090e0b'); g.fillStyle = bg; g.fillRect(0, 0, 1080, 1080);
  g.strokeStyle = 'rgba(200,243,107,.25)'; g.lineWidth = 3; g.beginPath(); g.arc(900, 180, 220, 0, 7); g.stroke(); g.beginPath(); g.arc(900, 180, 150, 0, 7); g.stroke();
  g.fillStyle = '#c8f36b'; g.font = '800 34px system-ui,sans-serif'; g.fillText('FITCOACH', 90, 130);
  g.fillStyle = '#f1f5ee'; g.font = '900 78px system-ui,sans-serif';
  const words = String(title).split(' '); let row = '', y = 330;
  words.forEach((w) => { if (g.measureText(`${row}${w} `).width > 880) { g.fillText(row, 90, y); row = ''; y += 90; } row += `${w} `; }); g.fillText(row, 90, y); y += 100;
  g.font = '600 46px system-ui,sans-serif'; lines.slice(0, 7).forEach((l) => { g.fillStyle = '#c8f36b'; g.fillText('✳', 90, y); g.fillStyle = '#d5e0d2'; g.fillText(l, 150, y); y += 78; });
  g.fillStyle = '#74857a'; g.font = '600 30px system-ui,sans-serif'; g.fillText(new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }), 90, 1000);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png')); const file = new File([blob], 'fitcoach.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'FitCoach', text: title }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'fitcoach-conquista.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast('Imagem salva. Agora é só compartilhar!');
}
document.addEventListener('click', (event) => {
  const goal = event.target.closest('[data-goal]'), share = event.target.closest('[data-share]');
  if (goal) { const cur = Number(state.goal) || state.plan?.schedule?.length || Number(state.profile?.daysPerWeek) || 3; state.goal = Math.max(1, Math.min(7, cur + Number(goal.dataset.goal))); ui.ring = 'days'; persist(); renderHome(); }
  else if (share) shareCard(share.dataset.share === 'badges' ? { title: `${ui.badgeLines.length} conquistas no FitCoach`, lines: ui.badgeLines.length ? ui.badgeLines : ['Começando a jornada'] } : ui.share);
  else if (event.target.closest('[data-close-summary]') || event.target.classList.contains('sum-modal')) { $('.sum-modal')?.remove(); setView('history'); }
});

function init() {
  updateTopbar(); renderHome(); renderProfileForm(); renderPlan(); renderWorkout(); renderCoachContext(); renderHistory();
  setAuthMode('signup'); updateAuthGate();
  if (navigator.onLine) $('#connection-label').textContent = 'Tudo pronto para você';
  else $('#connection-label').textContent = 'Seu treino continua com você';
  document.title = 'Kinevoa — Treino com intenção';
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', BRAND);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) node.nodeValue = node.nodeValue.replace(/FitCoach/gi, BRAND);
}
init();
