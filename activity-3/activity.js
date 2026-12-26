(() => {
  'use strict';
  const { $, $$, el, feedback, stepper } = App;
  const DURATION = 30;
  /* r: نصف قطر دائرة الهدف من 100 */
  const LEVELS = [
    { text: 'قف على قدميك، القدمان متجاورتان، وامسك الجهاز بيديك أمام صدرك.', free: 'قف على قدميك، القدمان متجاورتان.', say: 'المستوى الأول: قف على قدميك، وامسك الجهاز أمام صدرك.', r: 60 },
    { text: 'قف قدماً أمام قدم.', say: 'المستوى الثاني: قف قدماً أمام قدم.', r: 50 },
    { text: 'قف على قدم واحدة، ويدك الأخرى قرب الجدار.', free: 'قف على قدم واحدة، ويدك قرب الجدار.', say: 'المستوى الثالث: قف على قدم واحدة، ويدك الأخرى قرب الجدار.', r: 55 }
  ];
  const one = n => n.toFixed(1);

  /* ---------- الحالة (في الذاكرة فقط) ---------- */
  let mode = 'sensor', count = 3, names = ['', '', '', ''], level = 0, attemptsDone = 0;
  let turn, rounds, best, did, result, saved;
  function resetGame() { turn = 0; rounds = []; best = {}; did = [0, 1, 2, 3].map(() => new Set()); result = null; saved = false; }
  resetGame();
  const nameOf = i => names[i].trim() || `لاعب ${i + 1}`;
  /* لاعب ← حَكَم ← مشجّع: كل دور ينتقل من كان مشجعاً إلى اللعب */
  const roleOf = i => Math.min(2, (i + turn) % count);
  const player = () => (count - turn % count) % count;
  const ROLES = ['لاعب', 'حَكَم', 'مشجّع'];
  const roundIndex = () => Math.floor(turn / count);

  function drawRoles(show) {
    const box = $('#roles'); box.hidden = !show;
    box.replaceChildren(...Array.from({ length: count }, (_, i) => el('span', { class: roleOf(i) === 0 ? 'now' : '' }, `${nameOf(i)}: ${ROLES[roleOf(i)]}`)));
  }

  /* ---------- الصوت: نغمة قصيرة هادئة ---------- */
  let audio = null;
  function tone(freq) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      audio.resume();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.12, t + .04); g.gain.linearRampToValueAtTime(0, t + .28);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .3);
    } catch { /* الصوت إضافة وليس شرطاً */ }
  }

  /* ---------- مستشعر الميل ----------
     نحوّل beta وgamma إلى اتجاه «الأعلى» بالنسبة للجهاز، فيعمل القياس سواء كان الجهاز مستوياً أو قائماً أمام الصدر. */
  const LIMIT = 20 * Math.PI / 180; // ميل 20 درجة يوصل الكرة إلى حافة الملعب
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => { const n = Math.hypot(...a) || 1; return a.map(v => v / n); };
  let up = null, zero = null, trail = [], ball = { x: 0, y: 0 }, listening = false;
  function onTilt(e) {
    if (e.beta == null || e.gamma == null) return;
    const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180;
    up = [-Math.cos(b) * Math.sin(g), Math.sin(b), Math.cos(b) * Math.cos(g)];
    if (!zero) calibrate();
    let x = Math.asin(Math.max(-1, Math.min(1, -dot(up, zero.right)))) / LIMIT * 100;
    let y = Math.asin(Math.max(-1, Math.min(1, dot(up, zero.fwd)))) / LIMIT * 100;
    trail.push([x, y]); if (trail.length > 8) trail.shift(); // متوسط متحرك
    x = trail.reduce((s, p) => s + p[0], 0) / trail.length; y = trail.reduce((s, p) => s + p[1], 0) / trail.length;
    const d = Math.hypot(x, y), k = d > 90 ? 90 / d : 1;
    ball = { x: x * k, y: y * k };
    $('#ball').setAttribute('transform', `translate(${ball.x} ${ball.y})`);
  }
  function calibrate() {
    const angle = (((screen.orientation ? screen.orientation.angle : window.orientation) || 0) + 360) % 360;
    const s = { 0: [1, 0, 0], 90: [0, -1, 0], 180: [-1, 0, 0], 270: [0, 1, 0] }[angle] || [1, 0, 0];
    const right = unit(s.map((v, i) => v - dot(s, up) * up[i]));
    zero = { right, fwd: cross(up, right) };
    trail = [];
  }
  function listen(on) {
    if (on === listening) return;
    listening = on;
    window[on ? 'addEventListener' : 'removeEventListener']('deviceorientation', onTilt);
  }
  async function sensorReady() {
    if (!('DeviceOrientationEvent' in window)) return false;
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      try { if (await DeviceOrientationEvent.requestPermission() !== 'granted') return false; } catch { return false; }
    }
    up = null; zero = null; listen(true);
    for (let i = 0; i < 15 && !up; i++) await new Promise(r => setTimeout(r, 100)); // الحاسوب لا يرسل قراءات
    if (!up) listen(false);
    return !!up;
  }

  /* ---------- المحاولة ---------- */
  let phase = 'idle', run = 0, inside = 0, elapsed = 0, steady = false;
  function ui() {
    const ref = mode === 'referee', live = phase === 'live';
    $('#field').style.display = ref || phase === 'count' ? 'none' : '';
    $('#live').hidden = !live; $('#count3').hidden = phase !== 'count';
    const bar = $('.nav'); if (bar) bar.hidden = live || phase === 'count'; // تبقى الأزرار المهمة وحدها أثناء المحاولة
    $('#refBtns').hidden = !(ref && live);
    $('#go').hidden = phase !== 'idle'; $('#level0').hidden = phase !== 'ready';
    $('#stop').hidden = !(live || phase === 'count' || phase === 'ready');
    $('#pose').textContent = ref ? LEVELS[level].free || LEVELS[level].text : LEVELS[level].text;
    const l = $('#pose').nextElementSibling;
    l.dataset.say = ref ? $('#pose').textContent : LEVELS[level].say;
    if (ref) delete l.dataset.mp3; else l.dataset.mp3 = `audio/step-${level + 2}.mp3`;
  }
  const NOTE = { sensor: 'اضغط «ابدأ» وأنت قرب الجدار أو الكرسي.', referee: 'الحَكَم يمسك الجهاز ويضغط «ابدأ» حين يستعد اللاعب. لمس الجدار لا يُعد فقداناً للتوازن.' };
  const note = t => feedback($('#note'), 'info', t);
  function idle(message) {
    run++; phase = 'idle'; listen(false); trail = [];
    $('#ball').setAttribute('transform', 'translate(0 0)');
    $('#goal').setAttribute('r', LEVELS[level].r);
    note(message || NOTE[mode]); ui();
  }
  $('#go').onclick = async () => {
    tone(330); // يهيئ الصوت داخل نقرة المستخدم
    if (mode === 'referee') { countdown(); return; }
    const id = ++run; $('#go').disabled = true;
    const ok = await sensorReady();
    $('#go').disabled = false;
    if (id !== run) { listen(false); return; }
    if (!ok) { mode = 'referee'; syncModes(); idle('هذا الجهاز لا يدعم المستشعر، لننتقل إلى وضع الحَكَم'); return; }
    phase = 'ready'; note('قف بالوضعية وأمسك الجهاز بثبات، ثم اضغط «اضبط الوضع المستوي» وسيبدأ العدّ.'); ui();
  };
  $('#level0').onclick = () => { calibrate(); countdown(); };
  $('#stop').onclick = () => idle('توقفت المحاولة ولم تُحسب. ابدأ حين تكون جاهزاً.');
  async function countdown() {
    const id = ++run; phase = 'count'; feedback($('#note')); ui();
    for (const n of [3, 2, 1]) {
      $('#count3').textContent = n; tone(294);
      await new Promise(r => setTimeout(r, 1000));
      if (id !== run) return;
    }
    phase = 'live'; inside = elapsed = 0; setSteady(null); tone(440); ui();
    let last = performance.now();
    requestAnimationFrame(function frame(now) {
      if (id !== run) return;
      const dt = Math.max(0, now - last) / 1000; last = now;
      if (dt < .5) { // انقطاع طويل يعني أن الشاشة أُخفيت: لا يُحسب
        const step = Math.min(dt, DURATION - elapsed), held = mode === 'referee' ? steady : Math.hypot(ball.x, ball.y) <= LEVELS[level].r;
        elapsed += step; if (held) inside += step;
        $('#goal').setAttribute('fill', held ? 'var(--goal-on)' : 'var(--goal-off)');
      }
      $('#meter').style.width = inside / DURATION * 100 + '%';
      $('#liveText').textContent = `ثباتك: ${one(inside)} ثانية`;
      $('#left').textContent = `مرّ ${Math.floor(elapsed)} من ${DURATION} ثانية`;
      if (elapsed >= DURATION - 1e-6) finish(); else requestAnimationFrame(frame);
    });
  }
  function setSteady(v) { steady = v === true; $('#steady').setAttribute('aria-pressed', String(v === true)); $('#lost').setAttribute('aria-pressed', String(v === false)); }
  $('#steady').onclick = () => setSteady(true); $('#lost').onclick = () => setSteady(false);

  function finish() {
    run++; phase = 'idle'; listen(false); tone(392);
    const p = player(), key = `${p}-${level}-${mode}`, value = Math.round(inside * 10) / 10;
    result = { value, before: best[key], level, mode };
    best[key] = Math.max(value, best[key] ?? 0);
    const r = roundIndex(); rounds[r] = rounds[r] || [];
    rounds[r][p] = result; // إعادة المحاولة في الدور نفسه تحل محل السابقة
    for (let i = 0; i < count; i++) did[i].add(roleOf(i));
    saved = true; attemptsDone++;
    nav.go(4);
    if (attemptsDone % 2 === 0) { $('#rest').hidden = false; $('#ready').focus(); }
  }
  $('#ready').onclick = () => { $('#rest').hidden = true; $('#result').focus?.(); };
  $('#rest').addEventListener('keydown', e => { if (e.key === 'Tab') e.preventDefault(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && phase !== 'idle') idle('توقفت المحاولة لأن الشاشة أُغلقت. ابدأ من جديد حين تكون جاهزاً.'); });

  function showResult() {
    const { value, before } = result;
    $('#result').textContent = `ثبتّ ${one(value)} ثانية من 30`;
    $('#resMeter').style.width = value / DURATION * 100 + '%';
    const diff = before === undefined ? 0 : value - before;
    feedback($('#compare'), diff > .04 ? 'ok' : 'info', before === undefined ? 'هذه أول محاولة لك في هذا المستوى.' :
      diff > .04 ? `أفضل من محاولتك السابقة بـ ${one(diff)} ثانية` : diff > -.04 ? 'مثل محاولتك السابقة تماماً. ثبات جميل!' : `محاولتك السابقة ${one(before)}، لنحاول مرة أخرى`);
  }

  /* ---------- لوحة الفريق ---------- */
  const sum = r => r.reduce((s, x) => s + (x ? x.value : 0), 0);
  function showBoard() {
    const full = rounds.filter(r => r.filter(Boolean).length === count);
    $('#rounds').replaceChildren(...full.map((r, i) => el('p', { class: 'big' }, `الجولة ${i + 1}: ${one(sum(r))} ثانية`)));
    const [a, b] = full.slice(-2), msg = $('#teamMsg');
    if (!b) feedback(msg, 'info', 'أكملتم الجولة الأولى. العبوا جولة ثانية لتروا فرق التحسن.');
    else {
      const d = sum(b) - sum(a), changed = b.some((x, i) => x.level !== a[i].level || x.mode !== a[i].mode);
      feedback(msg, d > .04 ? 'ok' : 'info', (d > .04 ? `تحسّن الفريق بـ ${one(d)} ثانية عن الجولة السابقة.` : d > -.04 ? 'الفريق ثابت على مجموعه السابق.' : `مجموع الجولة السابقة ${one(sum(a))}، لنحاول معاً مرة أخرى.`) + (changed ? ' (تغيّرت المستويات بين الجولتين.)' : ''));
    }
    $('#did').replaceChildren(...Array.from({ length: count }, (_, i) => el('p', {}, `${nameOf(i)}: ` + ROLES.filter((_, k) => did[i].has(k)).join('، '))));
    ask(false);
  }

  /* ---------- الخطوات ---------- */
  let from = 0;
  function advance() { turn++; saved = false; }
  const endOfRound = () => (turn + 1) % count === 0;
  const nav = stepper({
    label: i => ['', 'إعداد الفريق', 'اختيار المستوى', 'المحاولة', 'النتيجة', 'لوحة الفريق'][i],
    canNext: i => i !== 3 || 'أكمل المحاولة أولاً.',
    next: i => i === 4 ? (endOfRound() ? 5 : 2) : i === 5 ? 2 : undefined,
    prev: i => i === 4 || i === 5 || (i === 2 && turn > 0) ? null : undefined,
    onShow: i => {
      if (i === 5) showBoard();
      if (from === 4 && i !== 3 && saved) advance(); // الدور ينتقل بعد شاشة النتيجة، لا عند إعادة المحاولة
      from = i;
      if (i !== 3 && phase !== 'idle') idle();
      drawRoles(i >= 2 && i <= 4);
      if (i === 1) drawTeam();
      if (i === 2) { $('#turnTitle').textContent = `دور ${nameOf(player())}`; drawLevels(); }
      if (i === 3) { $('#playTitle').textContent = `المستوى ${level + 1}: ${nameOf(player())}`; idle(); }
      if (i === 4) showResult();
    }
  });
  $('#start').onclick = () => nav.go(1);
  $('#retry').onclick = () => nav.go(3);

  const syncModes = () => $$('#modes button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  $$('#modes button').forEach(b => { b.onclick = () => { mode = b.dataset.mode; syncModes(); }; });

  function drawTeam() {
    $('#count').replaceChildren(...[2, 3, 4].map(n => el('button', { type: 'button', 'aria-pressed': String(n === count), on: { click: () => { if (n !== count) { count = n; resetGame(); } drawTeam(); } } }, n === 2 ? 'لاعبان' : `${n} لاعبين`)));
    $('#names').replaceChildren(...Array.from({ length: count }, (_, i) => el('p', {}, el('input', { type: 'text', maxlength: 14, autocomplete: 'off', value: names[i], placeholder: `لاعب ${i + 1}`, 'aria-label': `اسم لاعب ${i + 1} (اختياري)`, on: { input: e => { names[i] = e.target.value; } } }))));
  }
  function drawLevels() {
    $('#levels').replaceChildren(...LEVELS.map((l, i) => el('button', { type: 'button', 'aria-pressed': String(i === level), on: { click: () => { level = i; drawLevels(); } } }, `المستوى ${i + 1}: ${mode === 'referee' && l.free || l.text}`)));
  }
  function ask(on) { $('#reset').hidden = on; $('#resetSure').hidden = !on; }
  $('#reset').onclick = () => ask(true); $('#resetNo').onclick = () => ask(false);
  $('#resetYes').onclick = () => { names = ['', '', '', '']; level = 0; attemptsDone = 0; resetGame(); nav.go(1); };
})();
