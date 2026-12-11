/* Kinevoa — gerador de treinos personalizado (roda 100% no aparelho, funciona offline).
   Usa: gênero, idade, peso/altura (IMC), nível, objetivo, dias, tempo, equipamento,
   método de divisão e de volume. Cada geração usa uma "semente" aleatória, então o mesmo
   perfil gera treinos diferentes a cada vez (e nunca repete exercícios entre sessões
   parecidas do mesmo plano). */
(function (root) {
  'use strict';
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  /* ───────────── Banco de exercícios ─────────────
     [nome, grupo, papel (c=composto, i=isolado), nível mínimo (1–3),
      equipamento (G=academia completa, C=academia de condomínio, H=casa com halteres, B=peso corporal),
      flags (i=alto impacto, x=técnico/carga axial pesada, r=regressão só para iniciantes), repetições fixas (opcional)] */
  const DB = [
    // PEITO
    ['Supino máquina', 'peito', 'c', 1, 'G'],
    ['Supino com halteres', 'peito', 'c', 1, 'GC'],
    ['Supino no chão com halteres', 'peito', 'c', 1, 'H'],
    ['Supino inclinado com halteres', 'peito', 'c', 1, 'GC'],
    ['Supino inclinado na máquina', 'peito', 'c', 1, 'G'],
    ['Supino reto com barra', 'peito', 'c', 2, 'G', 'x'],
    ['Crucifixo na máquina', 'peito', 'i', 1, 'G'],
    ['Crucifixo com halteres', 'peito', 'i', 2, 'GC'],
    ['Crucifixo no chão com halteres', 'peito', 'i', 1, 'H'],
    ['Crossover na polia', 'peito', 'i', 2, 'G'],
    ['Flexão de braços com joelhos apoiados', 'peito', 'c', 1, 'GCHB', 'r'],
    ['Flexão inclinada (mãos elevadas)', 'peito', 'c', 1, 'HB', 'r'],
    ['Flexão de braços', 'peito', 'c', 2, 'GCHB'],
    ['Flexão com pausa', 'peito', 'c', 2, 'HB'],
    ['Flexão declinada (pés elevados)', 'peito', 'c', 3, 'HB'],
    // COSTAS
    ['Puxada frontal', 'costas', 'c', 1, 'G'],
    ['Puxada na polia', 'costas', 'c', 1, 'C'],
    ['Puxada supinada', 'costas', 'c', 2, 'G'],
    ['Barra fixa assistida', 'costas', 'c', 2, 'G'],
    ['Barra fixa', 'costas', 'c', 3, 'G', 'x'],
    ['Remada baixa', 'costas', 'c', 1, 'G'],
    ['Remada baixa na polia', 'costas', 'c', 1, 'C'],
    ['Remada articulada na máquina', 'costas', 'c', 1, 'G'],
    ['Remada cavalinho', 'costas', 'c', 2, 'G'],
    ['Remada curvada com halteres', 'costas', 'c', 2, 'GCH'],
    ['Remada unilateral com halter', 'costas', 'c', 1, 'GCH'],
    ['Remada curvada com barra', 'costas', 'c', 3, 'G', 'x'],
    ['Remada curvada com mochila carregada', 'costas', 'c', 1, 'B'],
    ['Remada invertida na mesa firme', 'costas', 'c', 2, 'B'],
    ['Pullover na polia', 'costas', 'i', 2, 'G'],
    ['Pullover com halter no chão', 'costas', 'i', 2, 'CH'],
    ['Superman', 'costas', 'i', 1, 'HB'],
    ['Anjo reverso no chão', 'costas', 'i', 1, 'HB'],
    // OMBROS
    ['Desenvolvimento na máquina', 'ombros', 'c', 1, 'G'],
    ['Desenvolvimento com halteres', 'ombros', 'c', 1, 'GCH'],
    ['Desenvolvimento Arnold', 'ombros', 'c', 2, 'GCH'],
    ['Desenvolvimento com barra', 'ombros', 'c', 3, 'G', 'x'],
    ['Desenvolvimento com mochila', 'ombros', 'c', 1, 'B'],
    ['Flexão pike', 'ombros', 'c', 2, 'HB'],
    ['Elevação lateral na máquina', 'ombros', 'i', 1, 'G'],
    ['Elevação lateral', 'ombros', 'i', 1, 'GCH'],
    ['Elevação lateral na polia', 'ombros', 'i', 2, 'G'],
    ['Elevação lateral com garrafas de água', 'ombros', 'i', 1, 'B'],
    ['Elevação frontal com halteres', 'ombros', 'i', 2, 'GCH'],
    ['Encolhimento com halteres', 'ombros', 'i', 1, 'GCH'],
    // DELTOIDE POSTERIOR / ESCÁPULAS
    ['Crucifixo inverso na máquina', 'deltpost', 'i', 1, 'G'],
    ['Crucifixo inverso com halteres', 'deltpost', 'i', 1, 'GCH'],
    ['Face pull', 'deltpost', 'i', 1, 'G'],
    ['Elevação em T deitado', 'deltpost', 'i', 1, 'HB'],
    ['Elevação em Y deitado', 'deltpost', 'i', 1, 'B'],
    // BÍCEPS
    ['Rosca direta', 'biceps', 'i', 1, 'G'],
    ['Rosca direta com halteres', 'biceps', 'i', 1, 'GCH'],
    ['Rosca alternada com halteres', 'biceps', 'i', 1, 'GCH'],
    ['Rosca martelo', 'biceps', 'i', 1, 'GCH'],
    ['Rosca na polia', 'biceps', 'i', 1, 'G'],
    ['Rosca Scott na máquina', 'biceps', 'i', 2, 'G'],
    ['Rosca concentrada', 'biceps', 'i', 2, 'GCH'],
    ['Rosca inclinada com halteres', 'biceps', 'i', 2, 'GC'],
    ['Rosca com mochila carregada', 'biceps', 'i', 1, 'B'],
    // TRÍCEPS
    ['Tríceps na polia (corda)', 'triceps', 'i', 1, 'GC'],
    ['Tríceps na máquina', 'triceps', 'i', 1, 'G'],
    ['Tríceps francês com halter', 'triceps', 'i', 1, 'GCH'],
    ['Tríceps coice com halter', 'triceps', 'i', 1, 'GCH'],
    ['Tríceps testa com halteres', 'triceps', 'i', 2, 'GCH'],
    ['Tríceps no banco (mergulho)', 'triceps', 'c', 2, 'GCHB'],
    ['Flexão com mãos próximas', 'triceps', 'c', 2, 'HB'],
    ['Flexão diamante inclinada', 'triceps', 'c', 2, 'HB'],
    // QUADRÍCEPS
    ['Leg press', 'quadriceps', 'c', 1, 'G'],
    ['Agachamento goblet', 'quadriceps', 'c', 1, 'GCH'],
    ['Agachamento com halteres', 'quadriceps', 'c', 1, 'CH'],
    ['Agachamento no smith', 'quadriceps', 'c', 2, 'G'],
    ['Agachamento hack', 'quadriceps', 'c', 2, 'G'],
    ['Agachamento livre com barra', 'quadriceps', 'c', 3, 'G', 'x'],
    ['Agachamento búlgaro com halteres', 'quadriceps', 'c', 2, 'GCH'],
    ['Afundo com halteres', 'quadriceps', 'c', 2, 'GCH'],
    ['Agachamento livre', 'quadriceps', 'c', 1, 'B'],
    ['Agachamento com mochila carregada', 'quadriceps', 'c', 1, 'B'],
    ['Afundo alternado', 'quadriceps', 'c', 1, 'B'],
    ['Agachamento búlgaro', 'quadriceps', 'c', 2, 'B'],
    ['Agachamento com salto', 'quadriceps', 'c', 2, 'B', 'i'],
    ['Cadeira extensora', 'quadriceps', 'i', 1, 'GC'],
    ['Agachamento isométrico na parede', 'quadriceps', 'i', 1, 'B', '', '20–40s'],
    // POSTERIORES DE COXA
    ['Mesa flexora', 'posterior', 'i', 1, 'G'],
    ['Cadeira flexora', 'posterior', 'i', 1, 'G'],
    ['Stiff com halteres', 'posterior', 'c', 1, 'GCH'],
    ['Stiff unilateral com halter', 'posterior', 'c', 2, 'GCH'],
    ['Stiff com barra', 'posterior', 'c', 2, 'G', 'x'],
    ['Levantamento terra romeno', 'posterior', 'c', 2, 'G', 'x'],
    ['Stiff com mochila carregada', 'posterior', 'c', 1, 'B'],
    ['Flexora de posterior deslizando', 'posterior', 'i', 2, 'B'],
    ['Hiperextensão no banco', 'posterior', 'i', 1, 'G'],
    // GLÚTEOS
    ['Elevação pélvica (hip thrust) na máquina', 'gluteos', 'c', 1, 'G'],
    ['Elevação pélvica (hip thrust) com halter', 'gluteos', 'c', 1, 'GCH'],
    ['Elevação pélvica (hip thrust) com barra', 'gluteos', 'c', 2, 'G'],
    ['Agachamento sumô com halter', 'gluteos', 'c', 1, 'GCH'],
    ['Agachamento sumô', 'gluteos', 'c', 1, 'B'],
    ['Passada com halteres', 'gluteos', 'c', 2, 'GCH'],
    ['Afundo reverso com halteres', 'gluteos', 'c', 2, 'GCH'],
    ['Step-up com halteres', 'gluteos', 'c', 1, 'GCH'],
    ['Subida no banco (step-up)', 'gluteos', 'c', 1, 'B'],
    ['Ponte de glúteos', 'gluteos', 'i', 1, 'GCHB'],
    ['Ponte de glúteos unilateral', 'gluteos', 'i', 2, 'HB'],
    ['Cadeira abdutora', 'gluteos', 'i', 1, 'G'],
    ['Abdução de quadril na polia', 'gluteos', 'i', 2, 'G'],
    ['Coice na polia (extensão de quadril)', 'gluteos', 'i', 1, 'G'],
    ['Coice em quatro apoios', 'gluteos', 'i', 1, 'CHB'],
    ['Abdução de quadril deitado', 'gluteos', 'i', 1, 'HB'],
    ['Ostra (clamshell)', 'gluteos', 'i', 1, 'HB'],
    // PANTURRILHAS
    ['Panturrilha em pé na máquina', 'panturrilha', 'i', 1, 'G'],
    ['Panturrilha sentada na máquina', 'panturrilha', 'i', 1, 'G'],
    ['Panturrilha no leg press', 'panturrilha', 'i', 1, 'G'],
    ['Panturrilha em pé com halteres', 'panturrilha', 'i', 1, 'CH'],
    ['Panturrilha em pé', 'panturrilha', 'i', 1, 'B', '', '15–25'],
    // CORE
    ['Prancha', 'core', 'i', 1, 'GCHB', '', '20–40s'],
    ['Prancha lateral', 'core', 'i', 2, 'GCHB', '', '15–30s cada lado'],
    ['Dead bug', 'core', 'i', 1, 'GCHB', '', '8–12 cada lado'],
    ['Bird dog', 'core', 'i', 1, 'GCHB', '', '8–12 cada lado'],
    ['Abdominal crunch', 'core', 'i', 1, 'GCHB', '', '12–20'],
    ['Abdominal infra no solo', 'core', 'i', 1, 'GCHB', '', '10–15'],
    ['Abdominal na polia', 'core', 'i', 2, 'G', '', '12–15'],
    ['Rotação russa com halter', 'core', 'i', 2, 'GCH', '', '12–20'],
    ['Pallof press na polia', 'core', 'i', 2, 'GC', '', '10–12 cada lado'],
    // CARDIO (finalizador opcional)
    ['Esteira em caminhada inclinada', 'cardio', 'i', 1, 'GC', '', '10–15 min'],
    ['Bicicleta ergométrica', 'cardio', 'i', 1, 'GC', '', '10–15 min'],
    ['Elíptico', 'cardio', 'i', 1, 'G', '', '10–15 min'],
    ['Caminhada rápida ao ar livre', 'cardio', 'i', 1, 'GCHB', '', '10–15 min'],
    ['Marcha elevando os joelhos (baixo impacto)', 'cardio', 'i', 1, 'HB', '', '3–5 min'],
    ['Corrida leve na esteira', 'cardio', 'i', 2, 'GC', 'i', '8–12 min'],
    ['Polichinelo', 'cardio', 'i', 1, 'HB', 'i', '3–5 min'],
  ].map(([name, group, role, lvl, eq, flags = '', reps = '']) => ({ name, group, role, lvl, eq, flags, reps, key: keyOf(name) }));

  function keyOf(name) {
    const w = norm(name).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
    return w[0] === 'elevacao' ? `${w[0]} ${w[1]}` : w[0];
  }

  const LABEL = { peito: 'peito', costas: 'costas', ombros: 'ombros', deltpost: 'ombros posteriores', biceps: 'bíceps', triceps: 'tríceps', quadriceps: 'quadríceps', posterior: 'posteriores de coxa', gluteos: 'glúteos', panturrilha: 'panturrilhas', core: 'abdômen/core' };
  const EQUIP_LETTER = { 'Academia completa': 'G', 'Academia de condomínio': 'C', 'Casa com halteres': 'H', 'Peso corporal': 'B' };

  /* ───────────── Aleatoriedade com semente ───────────── */
  function rngFrom(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function weightedPick(items, weightOf, rng) {
    const ws = items.map(weightOf);
    const total = ws.reduce((s, w) => s + w, 0);
    if (total <= 0) return items[Math.floor(rng() * items.length)];
    let r = rng() * total;
    for (let i = 0; i < items.length; i += 1) { r -= ws[i]; if (r <= 0) return items[i]; }
    return items[items.length - 1];
  }

  /* ───────────── Contexto a partir do perfil ───────────── */
  function buildContext(profile = {}) {
    const g = norm(profile.gender);
    const sex = /^fem|mulher/.test(g) ? 'F' : /^masc|homem/.test(g) ? 'M' : 'N';
    const age = Number(profile.age) || null;
    const h = Number(profile.heightCm) || null;
    const w = Number(profile.weightKg) || null;
    const bmi = h && w ? w / ((h / 100) ** 2) : null;
    const level = ({ 'Iniciante': 1, 'Intermediário': 2, 'Avançado': 3 })[profile.experience] || 1;
    const obj = norm(profile.objective);
    const objective = /forca/.test(obj) ? 'forca' : /emagrec/.test(obj) ? 'emagrecimento' : /condicion/.test(obj) ? 'condicionamento' : /saude/.test(obj) ? 'saude' : 'hipertrofia';
    const vol = norm(profile.volumeMethod);
    const volume = /alto/.test(vol) ? 'high' : /baixo/.test(vol) ? 'low' : 'auto';
    const equipLetter = EQUIP_LETTER[profile.equipment] || 'G';
    const minutes = Number(profile.sessionMinutes) || 60;
    const days = Math.max(2, Math.min(6, Number(profile.daysPerWeek) || 3));
    const lowImpact = (bmi != null && bmi >= 30) || (age != null && age >= 45) || level === 1 || objective === 'saude';
    const underweight = bmi != null && bmi < 18.5;
    const noHeavyAxial = level === 1 || (age != null && (age >= 55 || age < 18));
    return { sex, age, bmi, level, objective, volume, equipLetter, minutes, days, lowImpact, underweight, noHeavyAxial, method: profile.trainingMethod || 'Automático', prefs: parsePreferences(profile.preferences) };
  }

  /* Lê "evitar/sem/não gosto de X" e "gosto/prefiro Y" no texto livre de preferências. */
  function parsePreferences(text) {
    const t = norm(text);
    const out = { avoid: [], like: [] };
    if (!t.trim()) return out;
    const stop = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'em', 'e', 'ou', 'para', 'por', 'treino', 'exercicio', 'exercicios', 'a', 'o', 'as', 'os', 'muito', 'fazer']);
    const words = (s) => s.split(/[^a-z0-9]+/).filter((x) => x.length >= 4 && !stop.has(x));
    t.split(/[.;\n]+/).forEach((clause) => {
      const neg = clause.match(/(?:evit\w*|sem|nao gosto d\w+|nao quero|odeio|detesto|nao faco)\s+(.*)/);
      const pos = clause.match(/(?:gosto d\w+|prefiro|adoro|quero mais)\s+(.*)/);
      if (neg) out.avoid.push(...words(neg[1]));
      else if (pos) out.like.push(...words(pos[1]));
    });
    return out;
  }
  const stem = (w) => w.replace(/(s|es)$/, '');

  /* ───────────── Pesos de ênfase por tipo de dia e gênero ───────────── */
  const DAYS = {
    push:       { M: { peito: 3, ombros: 2, triceps: 2 }, F: { peito: 2, ombros: 3, triceps: 1.5, core: 0.8 }, N: { peito: 2.5, ombros: 2.5, triceps: 1.5 } },
    pull:       { M: { costas: 4, deltpost: 0.8, biceps: 2 }, F: { costas: 4, deltpost: 1.2, biceps: 1.2, core: 0.8 }, N: { costas: 4, deltpost: 1, biceps: 1.5 } },
    legs:       { M: { quadriceps: 3, posterior: 2, gluteos: 1.5, panturrilha: 1, core: 1 }, F: { gluteos: 3.5, posterior: 2.5, quadriceps: 2, panturrilha: 1, core: 1 }, N: { quadriceps: 2.5, posterior: 2, gluteos: 2, panturrilha: 1, core: 1 } },
    lowerQuad:  { M: { quadriceps: 3.5, posterior: 1.5, gluteos: 1.5, panturrilha: 1.5, core: 1 }, F: { quadriceps: 3, gluteos: 2.5, posterior: 1.5, panturrilha: 1, core: 1 }, N: { quadriceps: 3, posterior: 1.5, gluteos: 2, panturrilha: 1.2, core: 1 } },
    lowerGlute: { M: { posterior: 3, gluteos: 2.5, quadriceps: 1.5, panturrilha: 1.5, core: 1 }, F: { gluteos: 4, posterior: 3, quadriceps: 1, panturrilha: 1, core: 1 }, N: { posterior: 3, gluteos: 3, quadriceps: 1.5, panturrilha: 1.2, core: 1 } },
    glutecore:  { M: { gluteos: 3, core: 3, panturrilha: 1 }, F: { gluteos: 4, core: 2.5, posterior: 1.5 }, N: { gluteos: 3, core: 3, posterior: 1 } },
    upper:      { M: { peito: 3, costas: 3, ombros: 2, deltpost: 0.7, biceps: 1.5, triceps: 1.5 }, F: { costas: 3, peito: 2, ombros: 2.5, deltpost: 1, biceps: 1, triceps: 1.2 }, N: { peito: 2.5, costas: 3, ombros: 2, deltpost: 0.8, biceps: 1.2, triceps: 1.2 } },
    full:       { M: { peito: 2, costas: 2, quadriceps: 2, posterior: 1, ombros: 1, core: 0.7, biceps: 0.4, triceps: 0.4 }, F: { gluteos: 2, quadriceps: 1.5, posterior: 1.2, costas: 2, peito: 1, ombros: 1, deltpost: 0.4, core: 0.7 }, N: { peito: 1.5, costas: 2, quadriceps: 1.7, posterior: 1.2, gluteos: 1, ombros: 1, core: 0.7 } },
  };
  const LEG_GROUPS = ['quadriceps', 'posterior', 'gluteos', 'panturrilha'];
  const PULL_GROUPS = ['costas', 'deltpost', 'biceps'];
  const PUSH_GROUPS = ['peito', 'ombros', 'triceps'];

  function weightsFor(day, sex) {
    const w = { ...(DAYS[day.kind][sex] || DAYS[day.kind].N) };
    const mul = (groups, m) => groups.forEach((g) => { if (w[g]) w[g] *= m; });
    if (day.kind === 'full') {
      if (day.v === 1) { mul(LEG_GROUPS, 1.4); mul([...PUSH_GROUPS, ...PULL_GROUPS], 0.8); }
      if (day.v === 2) { mul(PULL_GROUPS, 1.4); mul(['core'], 1.4); mul(LEG_GROUPS, 0.85); }
    }
    if (day.kind === 'upper') {
      if (day.v === 'push') { mul(PUSH_GROUPS, 1.4); mul(PULL_GROUPS, 0.8); }
      if (day.v === 'pull') { mul(PULL_GROUPS, 1.4); mul(PUSH_GROUPS, 0.8); }
    }
    return w;
  }

  function dayTitle(day, sex) {
    const L = '';
    switch (day.kind) {
      case 'full': return `Corpo inteiro${L}`;
      case 'push': return `Empurrar${L}`;
      case 'pull': return `Puxar${L}`;
      case 'legs': return sex === 'F' ? `Pernas e glúteos${L}` : `Pernas${L}`;
      case 'upper': return `Superiores${L}`;
      case 'lowerQuad': return sex === 'F' ? `Quadríceps e glúteos${L}` : `Inferiores${L}`;
      case 'lowerGlute': return sex === 'F' ? `Glúteos e posteriores${L}` : `Inferiores${L}`;
      case 'glutecore': return `Glúteos e core${L}`;
      default: return `Treino${L}`;
    }
  }

  /* ───────────── Escolha da divisão semanal ───────────── */
  const D = (kind, v) => ({ kind, v });
  function splitCandidates(ctx) {
    const { days, level, sex } = ctx;
    const F = sex === 'F';
    const full = (n) => Array.from({ length: n }, (_, i) => D('full', i));
    const ppl = (n) => [D('push'), D('pull'), D('legs'), D('push'), D('pull'), D('legs')].slice(0, n);
    const ul = (n) => [D('upper', 'push'), D('lowerQuad'), D('upper', 'pull'), D('lowerGlute')].slice(0, n);
    const out = [];
    const add = (name, list, weight) => { if (weight > 0) out.push({ name, list, weight }); };
    if (days === 2) add('Corpo inteiro', full(2), 1);
    if (days === 3) {
      add('Corpo inteiro', full(3), level === 1 ? 4 : 2);
      add('Push / Pull / Legs', ppl(3), level >= 2 ? (F ? 1.2 : 2.5) : 0.4);
      add('Superior / Inferior / Corpo inteiro', [D('upper', 'push'), D('lowerQuad'), D('full', 2)], 2);
      if (F) add('Inferior / Superior / Glúteos', [D('lowerGlute'), D('upper', 'pull'), D('lowerQuad')], 3);
    }
    if (days === 4) {
      add('Superior / Inferior', ul(4), 3);
      if (level >= 2) add('Push / Pull / Legs + Corpo inteiro', [D('push'), D('pull'), D('legs'), D('full', 2)], F ? 0.8 : 1.6);
      if (F) add('Foco em glúteos e pernas', [D('lowerGlute'), D('upper', 'push'), D('lowerQuad'), D('upper', 'pull')], 3);
    }
    if (days === 5) {
      add('Push / Pull / Legs + Superior / Inferior', [D('push'), D('pull'), D('legs'), D('upper', 'push'), D('lowerGlute')], level >= 2 ? 2.5 : 0.8);
      add('Superior / Inferior + Corpo inteiro', [D('upper', 'push'), D('lowerQuad'), D('upper', 'pull'), D('lowerGlute'), D('full', 2)], 2.2);
      if (F) add('Foco em glúteos e pernas (5 dias)', [D('lowerGlute'), D('upper', 'pull'), D('lowerQuad'), D('upper', 'push'), D('glutecore')], 3.2);
    }
    if (days === 6) {
      add('Push / Pull / Legs ×2', ppl(6), level >= 2 ? 3 : 1);
      add('Superior / Inferior ×3', [D('upper', 'push'), D('lowerQuad'), D('upper', 'pull'), D('lowerGlute'), D('full', 2), D('glutecore')], level === 1 ? 3 : 1.6);
      if (F) add('Foco em glúteos e pernas (6 dias)', [D('lowerGlute'), D('push'), D('pull'), D('lowerQuad'), D('upper', 'pull'), D('glutecore')], 3.2);
    }
    return out;
  }
  function pickSplit(ctx, rng) {
    const { method, days } = ctx;
    if (method === 'Corpo inteiro') return { name: 'Corpo inteiro', list: Array.from({ length: Math.min(days, 3) }, (_, i) => D('full', i)) };
    if (method === 'Upper / Lower') return { name: 'Superior / Inferior', list: [D('upper', 'push'), D('lowerQuad'), D('upper', 'pull'), D('lowerGlute')].slice(0, Math.min(days, 4)) };
    if (method === 'Push / Pull / Legs') return { name: 'Push / Pull / Legs', list: [D('push'), D('pull'), D('legs'), D('push'), D('pull'), D('legs')].slice(0, days) };
    const cands = splitCandidates(ctx);
    return weightedPick(cands, (c) => c.weight, rng);
  }

  /* ───────────── Quantos exercícios por sessão ───────────── */
  function exerciseCount(ctx, day) {
    let n = ({ 30: 4, 45: 5, 60: 7, 75: 8, 90: 10 })[ctx.minutes] || 7;
    if (day.kind === 'full') n += 1;
    if (day.kind === 'glutecore') n -= 1;
    if (ctx.level === 1) n -= 1;
    if (ctx.age != null && ctx.age >= 60) n -= 1;
    if (ctx.volume === 'high') n += ctx.minutes >= 60 ? 2 : 1;
    if (ctx.volume === 'low') n = Math.round(n * 0.6);
    return Math.max(3, Math.min(12, n));
  }

  /* Distribui n exercícios entre os grupos proporcionalmente aos pesos (maior resto). */
  function allocate(weights, n, poolSize) {
    const groups = Object.keys(weights).filter((g) => poolSize[g] > 0);
    const total = groups.reduce((s, g) => s + weights[g], 0) || 1;
    const raw = groups.map((g) => ({ g, v: (weights[g] / total) * n }));
    const slots = {};
    raw.forEach(({ g, v }) => { slots[g] = Math.floor(v); });
    let left = n - Object.values(slots).reduce((s, x) => s + x, 0);
    raw.sort((a, b) => (b.v - Math.floor(b.v)) - (a.v - Math.floor(a.v)));
    for (let i = 0; left > 0 && raw.length; i = (i + 1) % raw.length) { slots[raw[i].g] += 1; left -= 1; }
    // grupos principais não podem ficar sem nenhum exercício se couber
    groups.sort((a, b) => weights[b] - weights[a]).forEach((g) => {
      if (slots[g] === 0 && weights[g] >= 1) {
        const donor = groups.find((d) => slots[d] > 1);
        if (donor) { slots[donor] -= 1; slots[g] = 1; }
      }
    });
    // respeita o tamanho do banco disponível e realoca o excedente
    let overflow = 0;
    groups.forEach((g) => { if (slots[g] > poolSize[g]) { overflow += slots[g] - poolSize[g]; slots[g] = poolSize[g]; } });
    while (overflow > 0) {
      const target = groups.filter((g) => slots[g] < poolSize[g]).sort((a, b) => weights[b] - weights[a])[0];
      if (!target) break;
      slots[target] += 1; overflow -= 1;
    }
    return slots;
  }

  /* ───────────── Seleção de exercícios ───────────── */
  function eligible(ex, ctx) {
    if (!ex.eq.includes(ctx.equipLetter)) return false;
    if (ex.lvl > ctx.level) return false;
    if (ex.flags.includes('i') && ctx.lowImpact) return false;
    if (ex.flags.includes('x') && ctx.noHeavyAxial) return false;
    if (ex.flags.includes('r') && ctx.level > 1) return false;
    const n = norm(ex.name);
    if (ctx.prefs.avoid.some((w) => n.includes(stem(w)))) return false;
    return true;
  }

  function pickForGroup(group, count, ctx, rng, st) {
    const pool = DB.filter((ex) => ex.group === group && eligible(ex, ctx));
    const chosen = [];
    for (let i = 0; i < count && pool.length > chosen.length; i += 1) {
      const options = pool.filter((ex) => !chosen.includes(ex));
      const pick = weightedPick(options, (ex) => {
        let w = 1;
        if (!chosen.length && ex.role === 'c') w *= 6;
        if (chosen.length && ex.role === 'i') w *= 1.6;
        if (ex.lvl === ctx.level) w *= 1.3;
        if (st.planUsed.has(ex.name)) w *= 0.12;
        if (st.avoid.has(ex.name)) w *= 0.3;
        if (st.sessionKeys.has(ex.key) || chosen.some((c) => c.key === ex.key)) w *= 0.2;
        const n = norm(ex.name);
        if (ctx.prefs.like.some((l) => n.includes(stem(l)) || (/maquina/.test(l) && /maquina|polia/.test(n)) || (/halter/.test(l) && /halter/.test(n)))) w *= 1.8;
        return w;
      }, rng);
      chosen.push(pick);
    }
    return chosen;
  }

  /* ───────────── Séries, repetições e descanso ───────────── */
  const dash = '–';
  function prescribe(ex, ctx, flags) {
    const comp = ex.role === 'c';
    const bwOnly = ctx.equipLetter === 'B';
    const timed = Boolean(ex.reps);
    let sets = comp ? (ctx.level === 3 ? 4 : 3) : (ctx.level === 1 ? 2 : 3);
    let reps; let rest;
    const o = ctx.objective;
    if (timed) {
      reps = ex.reps;
      if (ctx.level === 3 && reps === '20–40s') reps = '40–60s';
      rest = ex.group === 'cardio' ? 30 : 45;
      sets = ex.group === 'cardio' ? 1 : (ctx.level === 1 ? 2 : 3);
    } else if (bwOnly) {
      reps = ctx.level === 1 ? `10${dash}15` : ctx.level === 2 ? `12${dash}20` : `15${dash}25`;
      rest = 60;
    } else if (o === 'forca') {
      if (comp) { reps = ctx.level === 1 ? `6${dash}8` : `3${dash}6`; rest = ctx.level === 1 ? 120 : 150; } else { reps = `8${dash}12`; rest = 75; }
    } else if (o === 'emagrecimento' || o === 'condicionamento') {
      reps = comp ? `10${dash}15` : `12${dash}20`; rest = comp ? 60 : 45;
    } else if (o === 'saude') {
      reps = comp ? `8${dash}12` : `10${dash}15`; rest = comp ? 75 : 60;
    } else { // hipertrofia
      if (ctx.sex === 'F') { reps = comp ? `8${dash}12` : `12${dash}15`; } else { reps = comp ? `6${dash}10` : `10${dash}15`; }
      rest = comp ? 90 : 60;
      if (ctx.sex === 'F' && ex.group === 'gluteos' && !comp) reps = `12${dash}20`;
    }
    if (!timed && !bwOnly && ctx.age != null && ctx.age >= 50) { const lo = Number((reps.match(/\d+/) || [8])[0]); if (lo < 8) { reps = `8${dash}10`; } rest += 15; }
    if (!timed && ctx.age != null && ctx.age >= 60) { sets = Math.min(sets, 3); if (!bwOnly) reps = comp ? `8${dash}12` : `10${dash}15`; }

    // método de volume
    if (ctx.volume === 'high' && ex.group !== 'cardio') sets = Math.min(5, sets + 1);
    if (ctx.volume === 'low' && ex.group !== 'cardio') { sets = 2; if (!timed) rest += 30; }
    if (ctx.level === 1 && ctx.minutes <= 30 && ex.group !== 'cardio') sets = Math.min(sets, 2);

    // nota de execução
    const notes = [];
    if (ex.group === 'cardio') notes.push('Ritmo em que você ainda consegue conversar (esforço moderado).');
    else if (timed && /s$/.test(reps.split(' ')[0]) ) notes.push('Mantenha o corpo alinhado e respire normalmente.');
    else if (ctx.level === 1) notes.push('Escolha uma carga que deixe 3 ou mais repetições sobrando; foque na técnica.');
    else if (ctx.level === 2) notes.push('Termine cada série com 1–3 repetições sobrando.');
    else notes.push('Séries finais perto da falha (0–2 repetições sobrando), sem perder a técnica.');
    if (ctx.volume === 'low' && ctx.level >= 2 && !timed) notes.push('Volume baixo: a última série vai bem perto da falha.');
    if (/hip thrust|ponte de gluteos/.test(norm(ex.name))) notes.push('Pausa de 1 s no topo contraindo o glúteo.');
    if (flags.first && ctx.age != null && ctx.age >= 45) notes.push('Faça 1 série leve de aquecimento antes.');
    if (flags.dropset) notes.push('Na última série: drop-set (reduza ~20% da carga e continue).');
    if (/mesa firme/.test(norm(ex.name))) notes.push('Use uma mesa bem estável e resistente.');
    return { name: ex.name, sets, reps, restSeconds: Math.min(240, rest), notes: notes.join(' '), group: ex.group, role: ex.role };
  }

  /* Estima a duração (min) e ajusta a sessão ao tempo informado: primeiro tira séries
     dos isolados, depois remove o último isolado do grupo mais cheio. */
  function estimate(list) {
    return 5 + list.reduce((s, e) => s + (e.sets * (40 + e.restSeconds) + 30) / 60, 0);
  }
  function fitTime(list, ctx) {
    const limit = ctx.minutes * 1.1;
    let guard = 40;
    while (estimate(list) > limit && list.length > 3 && guard-- > 0) {
      const iso = [...list].reverse().find((e) => e.role === 'i' && e.sets > 2 && e.group !== 'core');
      if (iso) { iso.sets -= 1; continue; }
      const perGroup = {}; list.forEach((e) => { perGroup[e.group] = (perGroup[e.group] || 0) + 1; });
      const removable = [...list].reverse().filter((e) => e.role === 'i' && e.group !== 'core' && perGroup[e.group] > 1)
        .sort((a, b) => perGroup[b.group] - perGroup[a.group])[0] || [...list].reverse().find((e) => e.role === 'i') || list[list.length - 1];
      list.splice(list.indexOf(removable), 1);
    }
    return list;
  }

  /* ───────────── Monta uma sessão ───────────── */
  function buildSession(day, index, ctx, rng, st) {
    const weights = weightsFor(day, ctx.sex);
    const poolSize = {};
    Object.keys(weights).forEach((g) => { poolSize[g] = DB.filter((ex) => ex.group === g && eligible(ex, ctx)).length; });
    const n = exerciseCount(ctx, day);
    const slots = allocate(weights, n, poolSize);
    st.sessionKeys = new Set();
    const order = Object.keys(weights);
    let picked = [];
    order.forEach((g) => {
      if (!slots[g]) return;
      pickForGroup(g, slots[g], ctx, rng, st).forEach((ex) => { picked.push(ex); st.sessionKeys.add(ex.key); });
    });
    // compostos primeiro (na ordem do template), isolados depois, core por último
    const rank = (ex) => (ex.group === 'core' ? 2 : ex.role === 'c' ? 0 : 1) * 100 + order.indexOf(ex.group) * 5;
    picked.sort((a, b) => rank(a) - rank(b));
    picked.forEach((ex) => st.planUsed.add(ex.name));

    const dropsetOk = ctx.level === 3 && ctx.objective === 'hipertrofia' && ctx.volume !== 'low';
    const lastIso = [...picked].reverse().find((ex) => ex.role === 'i' && ex.group !== 'core');
    const exercises = fitTime(picked.map((ex, i) => prescribe(ex, ctx, { first: i === 0, dropset: dropsetOk && ex === lastIso && rng() < 0.6 })), ctx);

    // finalizador de cardio
    const wantsCardio = ['emagrecimento', 'condicionamento'].includes(ctx.objective) && ctx.minutes >= 45 && !ctx.underweight && (ctx.objective === 'emagrecimento' || index % 2 === 0);
    if (wantsCardio) {
      const cardio = pickForGroup('cardio', 1, ctx, rng, { ...st, sessionKeys: new Set() })[0];
      if (cardio) exercises.push(prescribe(cardio, ctx, {}));
    }
    const top = Object.entries(weights).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g]) => LABEL[g]);
    return { exercises: exercises.map(({ group, role, ...rest }) => rest), focus: `Foco: ${top.join(' · ')}` };
  }

  /* ───────────── Plano completo ───────────── */
  function generate(profile, options = {}) {
    const ctx = buildContext(profile);
    const seed = (options.seed != null ? options.seed : (Math.random() * 2 ** 32)) >>> 0;
    const rng = rngFrom(seed);
    const split = pickSplit(ctx, rng);
    const st = { planUsed: new Set(), avoid: new Set(options.avoid || []), sessionKeys: new Set() };

    const baseTitle = (d) => dayTitle(d, ctx.sex, 0);
    const total = {}; split.list.forEach((d) => { total[baseTitle(d)] = (total[baseTitle(d)] || 0) + 1; });
    const seen = {};
    const schedule = split.list.map((day, i) => {
      const base = baseTitle(day);
      seen[base] = (seen[base] || 0) + 1;
      const title = total[base] > 1 ? `${base} ${'ABCDEF'[seen[base] - 1]}` : base;
      const built = buildSession(day, i, ctx, rng, st);
      return { day: `Dia ${i + 1}`, title, focus: built.focus, exercises: built.exercises };
    });
    // garante títulos únicos (o histórico usa o título da sessão)
    const titles = new Set();
    schedule.forEach((s) => { let t = s.title; let c = 2; while (titles.has(t)) { t = `${s.title} ${c}`; c += 1; } titles.add(t); s.title = t; });

    const notes = [];
    if (ctx.sex === 'F') notes.push('ênfase maior em glúteos, posteriores e pernas, com séries de repetições um pouco mais altas nos isolados');
    else if (ctx.sex === 'M') notes.push('ênfase maior em peito, costas, ombros e braços, mantendo as pernas completas');
    else notes.push('distribuição equilibrada entre parte superior e inferior');
    if (ctx.age != null) notes.push(ctx.age >= 60 ? 'volume reduzido e descanso maior pela idade, sem cargas axiais pesadas' : ctx.age >= 45 ? 'exercícios de menor impacto e aquecimento extra pela idade' : ctx.age < 18 ? 'técnica e cargas moderadas, sem barras pesadas' : 'volume padrão para a sua faixa etária');
    if (ctx.bmi != null && ctx.bmi >= 30) notes.push('sem exercícios de impacto, para poupar as articulações');
    if (ctx.level === 1) notes.push('exercícios estáveis e fáceis de aprender (máquinas e variações simples)');
    if (ctx.level === 3) notes.push('exercícios mais exigentes e séries perto da falha');
    if (ctx.volume === 'high') notes.push('método de volume alto: mais exercícios e uma série extra');
    if (ctx.volume === 'low') notes.push('método de volume baixo: poucos exercícios, séries curtas e intensas');
    if (ctx.prefs.avoid.length) notes.push('exercícios que você pediu para evitar foram excluídos');
    const missing = [];
    if (ctx.age == null) missing.push('idade');
    if (ctx.bmi == null) missing.push('peso e altura');
    if (ctx.sex === 'N') missing.push('gênero');
    const missingNote = missing.length ? ` Preencha ${missing.join(', ')} no perfil para personalizar ainda mais.` : '';

    return {
      title: `${split.name} · ${ctx.days} dias`,
      summary: `Divisão ${split.name} para ${String(profile.objective || 'seu objetivo').toLowerCase()}. Ajustes aplicados: ${notes.join('; ')}.${missingNote} Revise com um profissional antes de iniciar, especialmente se for iniciante.`,
      schedule,
      generatedAt: new Date().toISOString(),
      source: 'local-generator',
      seed,
    };
  }

  const namesOf = (plan) => (plan?.schedule || []).flatMap((s) => (s.exercises || []).map((e) => e.name));

  root.KGen = { generate, namesOf, DB, buildContext };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.KGen;
}(typeof window !== 'undefined' ? window : globalThis));
