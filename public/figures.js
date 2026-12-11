/* Kinevoa — ilustrações animadas de execução (SVG próprio, sem imagens externas).
   Cada exercício vira um tipo de movimento; o boneco alterna entre a posição
   inicial e a final, com uma sombra marcando o ponto final do movimento. */
(() => {
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  const RULES = [
    [/esteira|corrida|correr|bicicleta|bike|caminhada|eliptico|cardio|jump|polichinelo/, 'cardio'],
    [/leg press/, 'legpress'],
    [/extensora|flexora/, 'legext'],
    [/panturrilha/, 'calf'],
    [/ponte|gluteo|hip thrust/, 'bridge'],
    [/afundo|passada|avanco|lunge|step-up|subida no banco/, 'lunge'],
    [/stiff|terra|levantamento|good morning/, 'hinge'],
    [/agachamento|squat|goblet|hack/, 'squat'],
    [/flexao|pike/, 'pushup'],
    [/prancha|plank/, 'plank'],
    [/dead bug|abdominal|crunch|core/, 'deadbug'],
    [/elevacao|crucifixo inverso/, 'lateral'],
    [/supino|crucifixo|peitoral|chest|pullover/, 'press'],
    [/puxada|pulldown|barra fixa|face pull/, 'pulldown'],
    [/remada|row|superman|anjo/, 'row'],
    [/desenvolvimento|ombro/, 'shoulderpress'],
    [/triceps/, 'triceps'],
    [/rosca|biceps/, 'curl'],
  ];
  const typeOf = (name) => { const key = norm(name); for (const [re, t] of RULES) if (re.test(key)) return t; return 'generic'; };

  /* pose: n=ombro, p=quadril, k=joelho, f=pé, e=cotovelo, w=mão (+ k2,f2,e2,w2 do lado de trás) */
  const S = (o) => o;
  const STAND = { n: [80, 26], p: [80, 58], k: [81, 83], f: [80, 108] };
  const T = {
    squat: [
      S({ ...STAND, p: [78, 58], e: [90, 38], w: [82, 28] }),
      S({ n: [86, 50], p: [64, 76], k: [89, 80], f: [82, 108], e: [98, 62], w: [88, 52] }),
    ],
    hinge: [
      S({ n: [74, 26], p: [72, 58], k: [74, 83], f: [72, 108], e: [75, 42], w: [78, 58] }),
      S({ n: [93, 50], p: [62, 58], k: [66, 82], f: [64, 108], e: [95, 64], w: [94, 84] }),
    ],
    lunge: [
      S({ ...STAND, e: [80, 40], w: [80, 54], k2: [77, 83], f2: [76, 108] }),
      S({ n: [80, 44], p: [80, 76], k: [104, 78], f: [104, 108], e: [80, 58], w: [80, 70], k2: [62, 96], f2: [46, 106] }),
    ],
    legpress: [
      S({ n: [30, 64], p: [54, 88], k: [70, 66], f: [84, 86], e: [44, 72], w: [52, 80] }),
      S({ n: [30, 64], p: [54, 88], k: [82, 76], f: [108, 66], e: [44, 72], w: [52, 80] }),
    ],
    legext: [
      S({ n: [52, 48], p: [56, 82], k: [84, 82], f: [86, 108], e: [56, 66], w: [64, 80] }),
      S({ n: [52, 48], p: [56, 82], k: [84, 82], f: [112, 84], e: [56, 66], w: [64, 80] }),
    ],
    calf: [
      S({ ...STAND, e: [80, 42], w: [80, 58] }),
      S({ n: [80, 19], p: [80, 51], k: [81, 76], f: [80, 103], e: [80, 35], w: [80, 51] }),
    ],
    bridge: [
      S({ n: [34, 98], p: [68, 100], k: [88, 80], f: [94, 108], e: [46, 102], w: [60, 104] }),
      S({ n: [34, 98], p: [66, 78], k: [90, 78], f: [94, 108], e: [46, 102], w: [60, 104] }),
    ],
    press: [
      S({ n: [92, 76], p: [56, 80], k: [32, 72], f: [30, 108], e: [100, 70], w: [94, 56] }),
      S({ n: [92, 76], p: [56, 80], k: [32, 72], f: [30, 108], e: [94, 58], w: [94, 40] }),
    ],
    pushup: [
      S({ n: [100, 70], p: [68, 84], k: [48, 95], f: [28, 106], e: [103, 88], w: [106, 106] }),
      S({ n: [100, 92], p: [68, 99], k: [48, 102], f: [28, 106], e: [112, 100], w: [106, 106] }),
    ],
    row: [
      S({ n: [92, 50], p: [60, 58], k: [66, 82], f: [62, 108], e: [94, 66], w: [94, 84] }),
      S({ n: [92, 50], p: [60, 58], k: [66, 82], f: [62, 108], e: [76, 62], w: [90, 66] }),
    ],
    pulldown: [
      S({ n: [58, 58], p: [56, 92], k: [84, 88], f: [88, 108], e: [70, 40], w: [78, 22] }),
      S({ n: [58, 58], p: [56, 92], k: [84, 88], f: [88, 108], e: [60, 74], w: [72, 56] }),
    ],
    shoulderpress: [
      S({ ...STAND, e: [92, 40], w: [90, 24] }),
      S({ ...STAND, e: [88, 13], w: [86, 0] }),
    ],
    lateral: [
      S({ ...STAND, e: [82, 42], w: [84, 56] }),
      S({ ...STAND, e: [98, 28], w: [116, 28] }),
    ],
    curl: [
      S({ ...STAND, e: [82, 44], w: [82, 62] }),
      S({ ...STAND, e: [82, 44], w: [98, 38] }),
    ],
    triceps: [
      S({ n: [84, 26], p: [80, 58], k: [81, 83], f: [80, 108], e: [88, 44], w: [100, 34] }),
      S({ n: [84, 26], p: [80, 58], k: [81, 83], f: [80, 108], e: [88, 44], w: [90, 62] }),
    ],
    plank: [
      S({ n: [98, 84], p: [62, 92], k: [44, 99], f: [26, 106], e: [98, 104], w: [114, 104] }),
      S({ n: [98, 86], p: [62, 94], k: [44, 100], f: [26, 106], e: [98, 104], w: [114, 104] }),
    ],
    deadbug: [
      S({ n: [36, 98], p: [72, 100], k: [90, 84], f: [114, 84], e: [40, 80], w: [42, 62], k2: [86, 82], f2: [110, 82], e2: [36, 80], w2: [38, 62] }),
      S({ n: [36, 98], p: [72, 100], k: [100, 98], f: [130, 102], e: [40, 80], w: [42, 62], k2: [86, 82], f2: [110, 82], e2: [24, 92], w2: [8, 98] }),
    ],
    cardio: [
      S({ n: [86, 26], p: [80, 58], k: [100, 68], f: [90, 90], e: [98, 40], w: [106, 30], k2: [74, 84], f2: [58, 100], e2: [70, 40], w2: [62, 52] }),
      S({ n: [86, 26], p: [80, 58], k: [74, 84], f: [58, 100], e: [70, 40], w: [62, 52], k2: [100, 68], f2: [90, 90], e2: [98, 40], w2: [106, 30] }),
    ],
    generic: [
      S({ ...STAND, e: [82, 42], w: [84, 58] }),
      S({ ...STAND, e: [90, 16], w: [88, 0] }),
    ],
  };

  const WEIGHT = { squat: 'w', hinge: 'w', press: 'w', row: 'w', shoulderpress: 'w', curl: 'w', lateral: 'w', lunge: 'w', calf: 'w' };
  const f1 = (n) => (Math.round(n * 10) / 10);
  const fill = (o) => {
    const q = { ...o };
    q.k2 = q.k2 || [q.k[0] - 5, q.k[1]];
    q.f2 = q.f2 || [q.f[0] - 7, q.f[1]];
    q.e2 = q.e2 || [q.e[0] - 4, q.e[1]];
    q.w2 = q.w2 || [q.w[0] - 4, q.w[1]];
    return q;
  };
  const line = (...pts) => 'M' + pts.map((p) => `${f1(p[0])} ${f1(p[1])}`).join(' L');
  const headOf = (q) => {
    const dx = q.n[0] - q.p[0], dy = q.n[1] - q.p[1], len = Math.hypot(dx, dy) || 1;
    return [q.n[0] + (dx / len) * 11, q.n[1] + (dy / len) * 11];
  };

  function render(name, opts = {}) {
    const type = opts.type || typeOf(name);
    let [a0, b0] = T[type] || T.generic;
    if (opts.pose === 'b') [a0, b0] = [b0, a0];
    const A = fill(a0), B = fill(b0);
    const still = !!opts.still;
    const loop = type === 'cardio';
    const dur = loop ? 0.9 : (opts.dur || 2.8);
    const anim = (attr, va, vb) => {
      if (still) return '';
      return loop
        ? `<animate attributeName="${attr}" values="${va};${vb};${va}" keyTimes="0;.5;1" dur="${dur}s" repeatCount="indefinite" calcMode="linear"/>`
        : `<animate attributeName="${attr}" values="${va};${vb};${vb};${va};${va}" keyTimes="0;.4;.5;.9;1" dur="${dur}s" repeatCount="indefinite" calcMode="spline" keySplines=".45 0 .55 1;0 0 1 1;.45 0 .55 1;0 0 1 1"/>`;
    };
    const part = (cls, fn) => `<path class="${cls}" d="${fn(A)}">${anim('d', fn(A), fn(B))}</path>`;
    const ghost = opts.ghost
      ? `<g class="kf-ghost">${[(q) => line(q.n, q.p), (q) => line(q.p, q.k, q.f), (q) => line(q.n, q.e, q.w)].map((fn) => `<path d="${fn(B)}"/>`).join('')}</g>`
      : '';

    // cenário
    let stage = '';
    if (type === 'press') stage = '<rect class="kf-eq" x="22" y="84" width="92" height="7" rx="3"/><path class="kf-eq" d="M34 91V108M100 91V108"/>';
    if (type === 'legext') stage = '<rect class="kf-eq" x="38" y="86" width="40" height="7" rx="3"/><path class="kf-eq" d="M44 50V86M50 93V108M72 93V108"/>';
    if (type === 'pulldown') stage = '<rect class="kf-eq" x="38" y="94" width="36" height="7" rx="3"/><path class="kf-eq" d="M56 101V108M74 80V90"/>';
    if (type === 'legpress') stage = '<path class="kf-eq" d="M22 68L56 98M56 98H72M122 56V108M24 70L24 108"/>';
    if (type === 'bridge') stage = '<path class="kf-eq" d="M20 103H60" opacity=".0"/>';
    if (type === 'cardio') {
      stage = `<rect class="kf-eq" x="30" y="108" width="110" height="5" rx="2.5"/><path class="kf-belt" d="M34 110.5H136">${still ? '' : '<animate attributeName="stroke-dashoffset" from="0" to="-16" dur=".5s" repeatCount="indefinite"/>'}</path>`;
    }
    const floor = type === 'cardio' ? '' : '<path class="kf-floor" d="M8 108.5H152"/>';

    // equipamento que se move junto com o corpo
    let move = '';
    const at = (cls, r, key) => `<circle class="${cls}" r="${r}" cx="${f1(A[key][0])}" cy="${f1(A[key][1])}">${anim('cx', f1(A[key][0]), f1(B[key][0]))}${anim('cy', f1(A[key][1]), f1(B[key][1]))}</circle>`;
    if (WEIGHT[type]) move += at('kf-plate', type === 'lateral' || type === 'curl' || type === 'lunge' || type === 'calf' ? 4 : 6, 'w');
    if (type === 'pulldown') move += `<line class="kf-cable" x1="76" y1="-4" x2="${f1(A.w[0])}" y2="${f1(A.w[1])}">${anim('x2', f1(A.w[0]), f1(B.w[0]))}${anim('y2', f1(A.w[1]), f1(B.w[1]))}</line>` + at('kf-plate', 3.5, 'w');
    if (type === 'triceps') move += `<line class="kf-cable" x1="104" y1="-4" x2="${f1(A.w[0])}" y2="${f1(A.w[1])}">${anim('x2', f1(A.w[0]), f1(B.w[0]))}${anim('y2', f1(A.w[1]), f1(B.w[1]))}</line>` + at('kf-plate', 3.5, 'w');
    if (type === 'legpress') move += `<line class="kf-plateline" x1="${f1(A.f[0] + 8)}" y1="${f1(A.f[1] - 16)}" x2="${f1(A.f[0] + 8)}" y2="${f1(A.f[1] + 14)}">${anim('x1', f1(A.f[0] + 8), f1(B.f[0] + 8))}${anim('x2', f1(A.f[0] + 8), f1(B.f[0] + 8))}${anim('y1', f1(A.f[1] - 16), f1(B.f[1] - 16))}${anim('y2', f1(A.f[1] + 14), f1(B.f[1] + 14))}</line>`;
    if (type === 'legext') move += at('kf-plate', 4, 'f');

    const h = headOf(A), h2 = headOf(B);
    const head = `<circle class="kf-head" r="7.5" cx="${f1(h[0])}" cy="${f1(h[1])}">${anim('cx', f1(h[0]), f1(h2[0]))}${anim('cy', f1(h[1]), f1(h2[1]))}</circle>`;

    return `<svg class="kfig kf-${type}" viewBox="0 0 160 116" role="img" aria-label="Ilustração do movimento: ${String(name || '').replace(/"/g, '')}" preserveAspectRatio="xMidYMid meet">`
      + floor + stage + ghost
      + part('kf-far', (q) => line(q.p, q.k2, q.f2) + line(q.n, q.e2, q.w2))
      + part('kf-body', (q) => line(q.n, q.p))
      + part('kf-leg', (q) => line(q.p, q.k, q.f))
      + part('kf-arm', (q) => line(q.n, q.e, q.w))
      + head + move + '</svg>';
  }

  window.KFig = { render, typeOf };
})();
