(() => {
  'use strict';
  const { $, $$, el, feedback, stepper, numpad, choices } = App;
  const COLORS = ['var(--a)', 'var(--b)', 'var(--c)'], NAMES = ['A', 'B', 'C'];
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs, text) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  };
  const ltr = t => el('span', { class: 'ltr' }, t);

  /* ---------- الهندسة ---------- */
  const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const lengths = p => [dist(p[1], p[2]), dist(p[0], p[2]), dist(p[0], p[1])]; // الضلع i يقابل الرأس i
  function realAngles(p) {
    const s = lengths(p);
    return [0, 1, 2].map(i => {
      const a = s[i], b = s[(i + 1) % 3], c = s[(i + 2) % 3];
      return Math.acos(Math.max(-1, Math.min(1, (b * b + c * c - a * a) / (2 * b * c)))) * 180 / Math.PI;
    });
  }
  /* رقم الرأس المحصور بين ضلعين متساويين (فرق أقل من 2%)، أو -1 */
  function apexOf(p) {
    const s = lengths(p);
    let best = -1, min = 0.02;
    for (let i = 0; i < 3; i++) {
      const b = s[(i + 1) % 3], c = s[(i + 2) % 3], d = Math.abs(b - c) / Math.max(b, c);
      if (d < min) { min = d; best = i; }
    }
    return best;
  }
  /* نقرّب زاويتين ونحسب الثالثة بالطرح، فيبقى المجموع 180. في متساوي الساقين تُحسب زاوية الرأس بالطرح
     حتى تظهر زاويتا القاعدة متساويتين. */
  function shownAngles(p) {
    const real = realAngles(p), r = real.map(Math.round);
    let k = apexOf(p);
    if (k < 0) k = 2;
    r[k] = 180 - r[(k + 1) % 3] - r[(k + 2) % 3];
    return r;
  }
  const valid = p => p.every(q => q.x >= 36 && q.x <= 364 && q.y >= 36 && q.y <= 264)
    && Math.min(...lengths(p)) >= 100 && Math.min(...realAngles(p)) >= 5;

  /* ---------- رسم مثلث ثابت أو تفاعلي ---------- */
  function arcPath(p, i, r) {
    const a = p[(i + 1) % 3], b = p[(i + 2) % 3], v = p[i];
    const u = q => { const d = dist(v, q); return { x: (q.x - v.x) / d, y: (q.y - v.y) / d }; };
    const m = u(a), n = u(b), sweep = m.x * n.y - m.y * n.x > 0 ? 1 : 0;
    return { d: `M${v.x + m.x * r} ${v.y + m.y * r}A${r} ${r} 0 0 ${sweep} ${v.x + n.x * r} ${v.y + n.y * r}`,
      bis: (() => { const x = m.x + n.x, y = m.y + n.y, d = Math.hypot(x, y) || 1; return { x: x / d, y: y / d }; })() };
  }
  /* حجم خط داخل الرسم لا يقل عن 20px على الشاشة */
  const fontFor = root => { const m = root.ownerSVGElement ? root.ownerSVGElement.getScreenCTM() : root.getScreenCTM(); return Math.max(24, 21 / (m && m.a ? m.a : 1)) * Math.min(1.2, +getComputedStyle(document.documentElement).getPropertyValue('--fs') || 1); };
  function drawAngles(root, p, texts, gap = 0) {
    const size = fontFor(root);
    const spots = p.map((v, i) => { const { bis } = arcPath(p, i, 1); return { x: v.x + bis.x * (gap + 36), y: v.y + bis.y * (gap + 34) + 8 }; });
    for (const [i, k] of [[0, 1], [1, 2], [0, 2], [0, 1]]) { // نباعد بين رقمين متداخلين
      const a = spots[i], b = spots[k], dy = b.y - a.y, need = size * 1.05 - Math.abs(dy);
      if (Math.abs(a.x - b.x) < size * 2.2 && need > 0) { const s = (dy < 0 ? -1 : 1) * need / 2; a.y -= s; b.y += s; }
    }
    p.forEach((v, i) => {
      const { d } = arcPath(p, i, gap + 12);
      root.append(svg('path', { d, fill: 'none', stroke: COLORS[i], 'stroke-width': 5 }));
      root.append(svg('text', { ...spots[i], 'text-anchor': 'middle', 'font-size': size, fill: COLORS[i], class: 'halo' }, texts[i]));
    });
  }

  class Board {
    constructor(k, points, { sides = false } = {}) {
      Object.assign(this, { k, p: points, sides, sel: 0, lastApex: -1, onChange() {} });
      this.svg = $('#board' + k); this.chips = $('#chips' + k); this.edge = $('#edge' + k);
      this.layer = svg('g', {});
      this.svg.append(this.layer);
      this.handles = NAMES.map((n, i) => {
        const g = svg('g', { class: 'handle', tabindex: 0, role: 'button', 'aria-label': 'الرأس ' + n });
        g.append(svg('circle', { fill: COLORS[i], stroke: COLORS[i] }),
          svg('text', { 'text-anchor': 'middle', y: 9, 'font-size': 26, fill: COLORS[i], class: 'halo' }, n));
        g.addEventListener('pointerdown', e => { e.preventDefault(); this.select(i); g.setPointerCapture(e.pointerId); this.drag = e.pointerId; });
        g.addEventListener('pointermove', e => {
          if (this.drag !== e.pointerId) return;
          const m = this.svg.getScreenCTM(), q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
          this.move(i, q);
        });
        const stop = () => { this.drag = null; };
        g.addEventListener('pointerup', stop); g.addEventListener('pointercancel', stop);
        g.addEventListener('keydown', e => {
          const d = { ArrowUp: [0, -10], ArrowDown: [0, 10], ArrowLeft: [-10, 0], ArrowRight: [10, 0] }[e.key];
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.select(i); }
          else if (d) { e.preventDefault(); this.select(i); this.nudge(...d); }
        });
        this.svg.append(g);
        return g;
      });
      this.picks = NAMES.map((n, i) => el('button', { type: 'button', on: { click: () => this.select(i) } }, 'الرأس ' + n));
      $('#pick' + k).append(...this.picks);
      const arrow = (t, name, x, y, col) => el('button', { type: 'button', 'aria-label': name, style: `grid-column:${col}`, on: { click: () => this.nudge(x, y) } }, t);
      $('#pad' + k).append(arrow('↑', 'أعلى', 0, -10, 2), arrow('←', 'يسار', -10, 0, 1), arrow('↓', 'أسفل', 0, 10, 2), arrow('→', 'يمين', 10, 0, 3));
      new ResizeObserver(() => this.draw()).observe(this.svg);
      this.select(0);
    }
    select(i) { this.sel = i; this.picks.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); this.draw(); }
    nudge(x, y) {
      const v = this.p[this.sel], before = { ...v };
      this.move(this.sel, { x: v.x + x, y: v.y + y });
      const now = this.p[this.sel];
      feedback(this.edge, 'info', Math.hypot(now.x - before.x, now.y - before.y) < 1 ? 'وصلت إلى الحد. جرّب اتجاهاً آخر.' : '');
    }
    with(i, q) { return this.p.map((v, k) => k === i ? { x: q.x, y: q.y } : v); }
    move(i, q) {
      let next = this.with(i, q);
      if (!valid(next)) { // أبعد نقطة مسموحة في اتجاه السحب
        const from = this.p[i]; let lo = 0, hi = 1;
        for (let n = 0; n < 12; n++) {
          const t = (lo + hi) / 2;
          if (valid(this.with(i, { x: from.x + (q.x - from.x) * t, y: from.y + (q.y - from.y) * t }))) lo = t; else hi = t;
        }
        next = this.with(i, { x: from.x + (q.x - from.x) * lo, y: from.y + (q.y - from.y) * lo });
      }
      if (this.sides) next = this.snap(next, i);
      this.p = next;
      this.draw();
      this.onChange();
    }
    /* عند اقتراب ضلعين من التساوي (أقل من 2%) نضبطهما متساويين تماماً */
    snap(p, i) {
      const a = apexOf(p);
      if (a < 0) return p;
      const v = p[i]; let q;
      if (a === i) {
        const b = p[(i + 1) % 3], c = p[(i + 2) % 3], d = dist(b, c);
        const u = { x: (c.x - b.x) / d, y: (c.y - b.y) / d };
        const off = (v.x - (b.x + c.x) / 2) * u.x + (v.y - (b.y + c.y) / 2) * u.y;
        q = { x: v.x - u.x * off, y: v.y - u.y * off };
      } else {
        const o = p[a], third = p[3 - a - i], f = dist(o, third) / dist(o, v);
        q = { x: o.x + (v.x - o.x) * f, y: o.y + (v.y - o.y) * f };
      }
      const s = p.map((w, k) => k === i ? q : w);
      return valid(s) ? s : p;
    }
    draw() {
      const p = this.p, ang = shownAngles(p), m = this.svg.getScreenCTM();
      const r = Math.max(28, 28.5 / (m && m.a ? m.a : 1)); // قطر المقبض 56px على الأقل في كل المقاسات
      const g = this.layer, apex = this.sides ? apexOf(p) : -1;
      g.replaceChildren(svg('polygon', { points: p.map(v => v.x + ',' + v.y).join(' '), fill: 'var(--shape)', stroke: 'var(--soft)', 'stroke-width': 5, 'stroke-linejoin': 'round' }));
      if (apex >= 0) {
        const cls = apex !== this.lastApex ? 'pulse' : '';
        for (const o of [(apex + 1) % 3, (apex + 2) % 3])
          g.append(svg('line', { x1: p[apex].x, y1: p[apex].y, x2: p[o].x, y2: p[o].y, stroke: 'var(--iso)', 'stroke-width': 6, 'stroke-linecap': 'round', class: cls }));
      }
      this.lastApex = apex;
      drawAngles(g, p, ang.map(a => a + '°'), r);
      if (this.sides) {
        const s = lengths(p).map(n => (n / 10).toFixed(1));
        const c = { x: (p[0].x + p[1].x + p[2].x) / 3, y: (p[0].y + p[1].y + p[2].y) / 3 };
        s.forEach((t, i) => {
          const a = p[(i + 1) % 3], b = p[(i + 2) % 3], x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, d = Math.hypot(x - c.x, y - c.y) || 1;
          g.append(svg('text', { x: Math.max(26, Math.min(374, x + (x - c.x) / d * 24)), y: Math.max(22, Math.min(292, y + (y - c.y) / d * 20 + 7)), 'text-anchor': 'middle', 'font-size': fontFor(g), fill: i !== apex && apex >= 0 ? 'var(--iso-text)' : 'var(--ink)', class: 'halo' }, t));
        });
        const eq = $('#sides');
        eq.replaceChildren('أطوال الأضلاع: ', ltr(`AB = ${s[2]}`), '، ', ltr(`BC = ${s[0]}`), '، ', ltr(`CA = ${s[1]}`));
        if (apex >= 0) eq.append(' ', el('strong', { style: 'color:var(--iso-text)' }, 'متساويان: ', ltr(NAMES[apex] + NAMES[(apex + 1) % 3]), ' و', ltr(NAMES[apex] + NAMES[(apex + 2) % 3])));
      }
      this.handles.forEach((h, i) => {
        h.setAttribute('transform', `translate(${p[i].x} ${p[i].y})`);
        const c = h.firstChild;
        c.setAttribute('r', r); c.setAttribute('fill-opacity', i === this.sel ? .32 : .12); c.setAttribute('stroke-width', i === this.sel ? 5 : 2);
      });
      this.chips.replaceChildren(...ang.map((a, i) => el('span', { style: `color:${COLORS[i]};border-color:${COLORS[i]}` }, `${NAMES[i]} = ${a}°`)));
    }
  }

  /* ---------- الحالة (في الذاكرة فقط) ---------- */
  const rows = [];
  let lastTriangle = null, ok2 = false, ok3 = false, ok4 = false, done5 = false, correct = 0;
  const b1 = new Board(1, [{ x: 70, y: 240 }, { x: 330, y: 220 }, { x: 170, y: 60 }]);
  const b4 = new Board(4, [{ x: 60, y: 230 }, { x: 340, y: 250 }, { x: 130, y: 60 }], { sides: true });

  const nav = stepper({
    label: i => i === 0 ? '' : i <= 5 ? `المحطة ${i} من 5` : 'اكتمل التحقيق',
    canNext: i => [true,
      rows.length >= 3 || `سجّل ثلاثة مثلثات أولاً. سجّلت ${rows.length} من 3.`,
      ok2 || 'اختر ما تلاحظه في عمود المجموع أولاً.',
      ok3 || 'صُغ قاعدتك، ثم قارنها بالقاعدة الرسمية.',
      ok4 || 'اختر ماذا يحدث للزاويتين أولاً.',
      done5 || 'أكمل المسائل الخمس أولاً.', true][i],
    onShow: i => { if (i === 1) b1.draw(); if (i === 4) b4.draw(); if (i === 5) sketch(PROBLEMS[q]); if (i === 6) result(); }
  });
  $('#start').onclick = () => nav.go(1);
  document.addEventListener('viewchange', () => { b1.draw(); b4.draw(); sketch(PROBLEMS[q]); }); // يعيد ضبط حجم الأرقام

  /* المحطة 1 */
  function drawTables() {
    $$('[data-table]').forEach(box => {
      if (!rows.length) { box.replaceChildren(el('p', { class: 'muted' }, 'لم تسجّل أي مثلث بعد.')); return; }
      box.replaceChildren(el('table', {},
        el('thead', {}, el('tr', {}, ...['الزاوية 1', 'الزاوية 2', 'الزاوية 3', 'المجموع'].map(t => el('th', { scope: 'col' }, t)))),
        el('tbody', {}, ...rows.map(r => el('tr', {}, ...[...r, r[0] + r[1] + r[2]].map(n => el('td', {}, n + '°')))))));
    });
  }
  drawTables();
  const recordBtn = $('#record');
  b1.onChange = () => feedback($('#recordMsg'));
  recordBtn.onclick = () => {
    const a = shownAngles(b1.p);
    if (rows.some(r => r.join() === a.join())) { feedback($('#recordMsg'), 'info', 'هذا المثلث مسجّل. حرّك رأساً، ثم سجّل مثلثاً جديداً.'); return; }
    rows.push(a); lastTriangle = b1.p.map(v => ({ ...v }));
    drawTables();
    feedback($('#recordMsg'), 'ok', rows.length < 3 ? `سُجّل المثلث ${rows.length}. غيّر الشكل وسجّل مثلثاً آخر.` : rows.length < 5 ? 'أحسنت! يمكنك المتابعة، أو تسجيل مثلث آخر.' : 'اكتمل جدولك. اضغط «التالي».');
    recordBtn.disabled = rows.length >= 5;
    nav.refresh();
  };

  /* المحطة 2 */
  choices($('#q2'), ['المجموع يتغير مع كل مثلث', 'المجموع دائماً ⁦180°⁩', 'المجموع دائماً ⁦360°⁩'], i => {
    ok2 = i === 1;
    feedback($('#fb2'), ok2 ? 'ok' : 'try', ok2 ? 'ملاحظة دقيقة! المجموع هو نفسه في كل مثلثاتك.' : 'ارجع إلى جدولك وانظر إلى الأرقام مرة أخرى');
    $('#backToTable').hidden = ok2;
    nav.refresh();
  });
  $('#backToTable').onclick = () => { nav.go(1); $('#tableCard').scrollIntoView({ block: 'center' }); };

  /* المحطة 3 */
  function showOfficial() { feedback($('#fbRule')); $('#official').hidden = false; $('#official').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  $('#ruleDone').onclick = () => {
    if ($('#rule').value.trim()) showOfficial();
    else feedback($('#fbRule'), 'info', 'قل قاعدتك أو اكتبها أولاً، أو اضغط «لا أريد الكتابة، سأختار».');
  };
  $('#ruleChoose').onclick = () => { $('#ruleOptions').hidden = false; feedback($('#fbRule')); };
  choices($('#ruleOptions'), ['إذا جمعت زوايا أي مثلث أحصل على ⁦180°⁩.', 'مهما غيّرت شكل المثلث، يبقى مجموع زواياه ⁦180°⁩.', 'الزوايا الثلاث في المثلث مجموعها ⁦180°⁩ دائماً.'], (i, t) => { $('#rule').value = t; showOfficial(); });
  const same = $('#same');
  same.append(...['نعم', 'تقريباً', 'لا'].map((t, i) => el('button', { type: 'button', 'aria-pressed': 'false', on: { click: e => {
    $$('button', same).forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    ok3 = true;
    feedback($('#fb3'), i === 0 ? 'ok' : 'info', ['رائع! صُغت القاعدة بنفسك.', 'قريب جداً. يمكنك تعديل قاعدتك، أو المتابعة.', 'لا بأس. عدّل قاعدتك إن أردت، ثم تابع.'][i]);
    nav.refresh();
  } } }, t)));

  /* المحطة 4 */
  $('#makeIso').onclick = () => { b4.p = [{ x: 90, y: 245 }, { x: 310, y: 245 }, { x: 200, y: 60 }]; b4.lastApex = -1; b4.draw(); feedback(b4.edge); };
  choices($('#q4'), ['الزاويتان المقابلتان للضلعين المتساويين متساويتان', 'الزاوية الثالثة تصبح ⁦90°⁩', 'لا شيء يتغير'], i => {
    ok4 = i === 0;
    feedback($('#fb4'), ok4 ? 'ok' : 'try', ok4 ? 'أحسنت! هذه هي الخاصية الثانية.' : 'حاول مرة أخرى. اضغط «اجعلني متساوي الساقين»، وقارن بين أرقام الزوايا الثلاث.');
    nav.refresh();
  });

  /* المحطة 5 */
  const HINT = 'اجمع الزاويتين المعلومتين، ثم اطرح من 180';
  const pair = (a, b) => ({ text: `في مثلث زاويتان قياسهما ⁦${a}°⁩ و ⁦${b}°⁩. ما قياس الزاوية الثالثة؟`, ang: [a, b, 180 - a - b], labels: [a + '°', b + '°', '؟'], answer: 180 - a - b, hint: HINT,
    solution: [['الجمع', `${a} + ${b} = ${a + b}`], ['الطرح', `180 − ${a + b} = ${180 - a - b}`], ['الجواب', `${180 - a - b}°`]] });
  const PROBLEMS = [pair(50, 60), pair(90, 35), pair(45, 45), pair(120, 25),
    { text: 'مثلث متساوي الساقين، زاوية رأسه ⁦40°⁩. ما قياس كل زاوية من زاويتي القاعدة؟', say: 'مثلث متساوي الساقين، زاوية رأسه أربعون درجة. ما قياس كل زاوية من زاويتي القاعدة؟', ang: [70, 70, 40], labels: ['؟', '؟', '40°'], answer: 70, iso: true,
      hint: 'اطرح زاوية الرأس من 180، ثم اقسم الباقي على 2', solution: [['الطرح', '180 − 40 = 140'], ['القسمة', '140 ÷ 2 = 70'], ['الجواب', '70°']] }];
  let q = 0, tries = 0;
  const padBox = numpad($('#qPad'), { onConfirm: answer });
  function sketch(pr) {
    const [A, B] = pr.ang.map(d => d * Math.PI / 180), C = Math.PI - A - B;
    const b = Math.sin(B) / Math.sin(C); // القاعدة AB = 1
    let p = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: b * Math.cos(A), y: -b * Math.sin(A) }];
    const xs = p.map(v => v.x), ys = p.map(v => v.y), w = Math.max(...xs) - Math.min(...xs), h = -Math.min(...ys), k = Math.min(340 / w, 200 / h);
    p = p.map(v => ({ x: (v.x - Math.min(...xs)) * k + (400 - w * k) / 2, y: v.y * k + 130 + h * k / 2 }));
    const root = $('#qSvg');
    root.replaceChildren(svg('polygon', { points: p.map(v => v.x + ',' + v.y).join(' '), fill: 'var(--shape)', stroke: 'var(--soft)', 'stroke-width': 5, 'stroke-linejoin': 'round' }));
    if (pr.iso) for (const i of [0, 1]) {
      const x = (p[i].x + p[2].x) / 2, y = (p[i].y + p[2].y) / 2;
      root.append(svg('line', { x1: x - 11, y1: y, x2: x + 11, y2: y, stroke: 'var(--iso-text)', 'stroke-width': 6 }));
    }
    drawAngles(root, p, pr.labels, 18);
  }
  function showProblem() {
    const pr = PROBLEMS[q]; tries = 0;
    $('#qText').textContent = pr.text;
    const listen = $('#qText').nextElementSibling;
    if (pr.say) { listen.dataset.say = pr.say; delete listen.dataset.mp3; } // المسألة الخامسة لها خطوات مختلفة عن step-5.mp3
    $('#qCount').textContent = `المسألة ${q + 1} من 5`;
    sketch(pr); padBox.clear(); padBox.lock(false);
    feedback($('#fb5')); $('#qNext').hidden = true;
  }
  function answer(n) {
    const pr = PROBLEMS[q], fb = $('#fb5'); tries++;
    if (n === pr.answer) { correct++; feedback(fb, 'ok', 'أحسنت! إجابة صحيحة.'); }
    else if (tries === 1) { feedback(fb, 'try', 'حاول مرة أخرى. ' + pr.hint + '.'); padBox.clear(); return; }
    else {
      feedback(fb, 'try', 'لنرَ الحل خطوة خطوة:');
      fb.append(el('ol', { style: 'margin:8px 0 0' }, ...pr.solution.map(([a, b]) => el('li', {}, a + ': ', ltr(b)))));
    }
    padBox.lock(true);
    if (q < 4) $('#qNext').hidden = false;
    else { done5 = true; fb.append(el('div', {}, 'اضغط «التالي» لترى نتيجتك.')); nav.refresh(); }
  }
  $('#qNext').onclick = () => { q++; showProblem(); window.scrollTo(0, 0); };
  showProblem();

  /* النتيجة */
  function result() {
    const text = `حللت ${correct} من 5`, met = correct >= 4;
    $('#score').textContent = $('#pScore').textContent = text;
    feedback($('#scoreMsg'), met ? 'ok' : 'info', met ? 'أحسنت يا محقق! حققت هدف اليوم.' : 'أنت قريب. لنجرب مرة أخرى في الحصة القادمة.');
    $('#pDate').textContent = new Date().toLocaleDateString('ar-OM-u-nu-latn-ca-gregory', { year: 'numeric', month: 'long', day: 'numeric' });
  }
  $('#print').onclick = () => window.print();
  $('#again').onclick = () => location.reload();

  /* وضع العرض */
  const view = $('#presentView'), bar = $('#timebar'), fill = bar.firstElementChild, MINUTES2 = 120000;
  let timer = null;
  function resetTimer() { clearInterval(timer); timer = null; bar.className = 'timebar'; fill.style.width = '0'; }
  $('#present').onclick = () => {
    view.hidden = false;
    const s = $('#presentSvg'), p = lastTriangle;
    s.replaceChildren(svg('polygon', { points: p.map(v => v.x + ',' + v.y).join(' '), fill: 'var(--shape)', stroke: 'var(--soft)', 'stroke-width': 6, 'stroke-linejoin': 'round' }));
    drawAngles(s, p, shownAngles(p).map(a => a + '°'), 14);
    resetTimer(); $('#timerStart').focus();
  };
  $('#timerStart').onclick = () => {
    resetTimer();
    const t0 = Date.now();
    timer = setInterval(() => {
      const f = Math.min(1, (Date.now() - t0) / MINUTES2);
      fill.style.width = f * 100 + '%';
      bar.className = 'timebar' + (f >= 1 ? ' done' : f >= .8 ? ' near' : '');
      if (f >= 1) clearInterval(timer);
    }, 250);
  };
  const close = () => { resetTimer(); view.hidden = true; $('#present').focus(); };
  $('#presentClose').onclick = close;
  document.addEventListener('keydown', e => {
    if (view.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === $('#timerStart') ? $('#presentClose') : $('#timerStart')).focus(); }
  });
})();
