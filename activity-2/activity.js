(() => {
  'use strict';
  const { $, $$, el, feedback, stepper, numpad, choices } = App;

  /* نقاط بطاقة البدء المنخفض المعدّل. صيغت من المبادئ العامة للبدء المنخفض: طابقها مع ورقة العمل ومعلم التربية الرياضية. */
  const POINTS = [
    { text: 'القدم الأقوى في الأمام، والقدم الأخرى خلفها بمسافة مريحة.', fix: 'ضع قدمك الأقوى في الأمام، واترك بين القدمين مسافة تشعر معها بالثبات.', pose: 0, at: ['footF', 'footB'] },
    { text: 'اليدان خلف خط البداية، والوزن موزّع عليهما بتوازن.', fix: 'افتح يديك بعرض الكتفين خلف الخط، ووزّع وزنك عليهما قدر ما يريحك.', pose: 0, at: ['handF', 'handB'] },
    { text: 'عند «استعد» يرتفع الحوض أعلى من الكتفين قليلاً.', fix: 'عند «استعد» ارفع حوضك ببطء حتى يصير أعلى من كتفيك قليلاً، ثم توقف.', pose: 1, at: ['hip'] },
    { text: 'يميل الوزن إلى الأمام فوق اليدين، والجسم ثابت قبل الإشارة.', fix: 'حاول أن تميل بوزنك قليلاً إلى الأمام فوق يديك قبل الانطلاق.', pose: 1, at: ['shoulder'] },
    { text: 'عند «انطلق» تدفع القدمان الأرض، ويبقى الجسم مائلاً إلى الأمام.', fix: 'ادفع الأرض بقدميك بقوة، وابقَ مائلاً إلى الأمام في أول خطواتك.', pose: 2, at: ['footF', 'hip'] }
  ];

  /* ---------- النموذج المرسوم ---------- */
  const POSES = [
    { name: 'خذ مكانك', hip: [165, 165], shoulder: [245, 150], head: [275, 136], handF: [256, 226], handB: [244, 226], footF: [195, 228], footB: [115, 228] },
    { name: 'استعد', hip: [172, 122], shoulder: [252, 150], head: [284, 146], handF: [258, 226], handB: [246, 226], footF: [195, 228], footB: [122, 226] },
    { name: 'انطلق', hip: [258, 137], shoulder: [315, 80], head: [336, 54], handF: [366, 62], handB: [264, 98], footF: [195, 228], footB: [286, 196] }
  ];
  const JOINTS = Object.keys(POSES[0]).filter(k => k !== 'name');
  function mid(a, b, l1, l2, sign) { // موضع الركبة أو المرفق
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.hypot(dx, dy), l1 + l2 - .1) || 1;
    const t = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - t * t));
    return [a[0] + dx / d * t + sign * dy / d * h, a[1] + dy / d * t - sign * dx / d * h];
  }
  let modelId = 0;
  function makeModel(controls) {
    const root = el('div', { 'data-model': ++modelId });
    root.innerHTML = '<svg class="model" viewBox="40 10 360 240" role="img"><path d="M40 238H400" stroke="var(--main)" stroke-width="6"/><path d="M268 232V244" stroke="var(--ink)" stroke-width="6"/><g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="15"><path data-p="legB" stroke="var(--limb2)"/><path data-p="armB" stroke="var(--limb2)" stroke-width="12"/><path data-p="body" stroke="var(--limb)" stroke-width="19"/><path data-p="legF" stroke="var(--limb)"/><path data-p="armF" stroke="var(--limb)" stroke-width="12"/></g><circle data-p="head" r="18" fill="var(--limb)"/><g data-p="marks" fill="none" stroke="var(--mark)" stroke-width="5"></g></svg><p class="big" role="status" style="text-align:center;margin:8px 0"></p>';
    const pic = $('svg', root), part = n => $(`[data-p=${n}]`, root), title = $('p', root);
    const HOLD = 900, MOVE = [900, 450], TOTAL = 3 * HOLD + MOVE[0] + MOVE[1];
    let t = 0, speed = 1, raf = 0, last = 0, mark = null;
    const poseTime = i => [0, HOLD + MOVE[0], 2 * HOLD + MOVE[0] + MOVE[1]][i];
    function at(ms) {
      let a = 0, f = 0;
      if (ms >= poseTime(2)) a = 2;
      else if (ms >= poseTime(1)) { a = 1; f = Math.max(0, (ms - poseTime(1) - HOLD) / MOVE[1]); }
      else f = Math.max(0, (ms - HOLD) / MOVE[0]);
      f = f * f * (3 - 2 * f);
      const p = POSES[a], q = POSES[Math.min(2, a + 1)], j = {};
      for (const k of JOINTS) j[k] = p[k].map((v, i) => v + (q[k][i] - v) * f);
      return { j, idx: f > .5 ? a + 1 : a };
    }
    function draw() {
      const { j, idx } = at(t), line = (...ps) => 'M' + ps.map(p => p.map(n => n.toFixed(1)).join(' ')).join('L');
      for (const s of ['F', 'B']) {
        part('leg' + s).setAttribute('d', line(j.hip, mid(j.hip, j['foot' + s], 62, 62, 1), j['foot' + s]));
        part('arm' + s).setAttribute('d', line(j.shoulder, mid(j.shoulder, j['hand' + s], 39, 39, -1), j['hand' + s]));
      }
      part('body').setAttribute('d', line(j.hip, j.shoulder));
      part('head').setAttribute('cx', j.head[0]); part('head').setAttribute('cy', j.head[1]);
      part('marks').innerHTML = mark == null ? '' : POINTS[mark].at.map(k => `<circle cx="${j[k][0]}" cy="${j[k][1]}" r="22"/>`).join('');
      if (title.textContent !== POSES[idx].name) title.textContent = POSES[idx].name;
      pic.setAttribute('aria-label', 'نموذج البدء المنخفض، وضعية: ' + POSES[idx].name);
      $$('[data-pose]', root).forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.pose === idx)));
      return idx;
    }
    function stop() { cancelAnimationFrame(raf); raf = 0; }
    function tick(now) {
      t = Math.min(TOTAL, t + (now - last) * speed); last = now; draw();
      raf = t < TOTAL ? requestAnimationFrame(tick) : 0;
    }
    function play() { stop(); mark = null; if (t >= TOTAL) t = 0; last = performance.now(); raf = requestAnimationFrame(tick); }
    function pose(i, m = null) { stop(); mark = m; t = poseTime(Math.max(0, Math.min(2, i))); draw(); }
    const btn = (text, fn, attrs = {}) => el('button', { type: 'button', ...attrs, on: { click: fn } }, text);
    if (controls === 'full') {
      root.append(el('div', { class: 'row fill' }, btn('تشغيل', play, { class: 'primary' }), btn('إيقاف', stop)), speeds(v => { speed = v; }, 1),
        el('div', { class: 'row fill' }, btn('الوضعية السابقة', () => pose(at(t).idx - 1)), btn('الوضعية التالية', () => pose(at(t).idx + 1))));
    } else root.append(el('div', { class: 'row fill' }, ...POSES.map((p, i) => btn(p.name, () => pose(i), { 'data-pose': i }))));
    draw();
    return { root, pose, stop };
  }
  function speeds(onPick, start) {
    const box = el('div', { class: 'row fill', role: 'group', 'aria-label': 'السرعة' });
    box.append(...[.25, .5, 1].map(v => el('button', { type: 'button', 'aria-label': `السرعة ${v}`, 'aria-pressed': String(v === start), on: { click: e => {
      $$('button', box).forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); onPick(v);
    } } }, el('span', { class: 'ltr' }, v + '×'))));
    return box;
  }

  /* ---------- الفيديو ---------- */
  const FRAME = 1 / 30;
  const seek = (v, t) => { v.pause(); if (v.readyState) v.currentTime = Math.max(0, Math.min(Number.isFinite(v.duration) ? v.duration : t, t)); };
  function load(video, url) { // يعرض أول إطار بدل شاشة سوداء
    video.pause();
    if (!url) { video.removeAttribute('src'); video.load(); return; }
    if (video.src === url) return;
    video.src = url;
    video.addEventListener('loadedmetadata', () => { video.currentTime = .001; }, { once: true });
  }
  const newVideo = () => el('video', { playsinline: true, muted: true, preload: 'auto' });
  const frameButtons = v => [['إطار للخلف', -1], ['إطار للأمام', 1]].map(([t, d]) => el('button', { type: 'button', on: { click: () => seek(v, v.currentTime + d * FRAME) } }, t));
  const playPromise = v => { const p = v.play(); if (p) p.catch(() => {}); };
  function makePlayer(start) {
    const video = newVideo(); let rate = start;
    const toggle = el('button', { type: 'button', class: 'primary', on: { click: () => { if (video.paused) { video.playbackRate = rate; playPromise(video); } else video.pause(); } } }, 'تشغيل');
    const range = el('input', { type: 'range', min: 0, max: 1, step: .001, value: 0, 'aria-label': 'موضع المقطع' });
    const sync = () => { if (Number.isFinite(video.duration)) range.max = video.duration; range.value = video.currentTime; };
    for (const ev of ['timeupdate', 'seeked', 'loadedmetadata', 'durationchange']) video.addEventListener(ev, sync);
    video.addEventListener('play', () => { toggle.textContent = 'إيقاف'; });
    video.addEventListener('pause', () => { toggle.textContent = 'تشغيل'; });
    range.addEventListener('input', () => seek(video, +range.value));
    const root = el('div', {}, video, range, el('div', { class: 'row fill' }, toggle, ...frameButtons(video)), speeds(v => { rate = v; video.playbackRate = v; }, start));
    return { root, video };
  }

  /* ---------- الحالة (في الذاكرة فقط) ---------- */
  const fresh = () => ({ url: null, marks: Array(5).fill(null), fix: null });
  const attempts = [fresh(), fresh()];
  let cur = 1, runUrl = null, timingFrom = 0;
  const score = a => a.marks.filter(Boolean).length;
  const rated = a => a.marks.every(m => m !== null);
  const drop = a => { if (a.url) { URL.revokeObjectURL(a.url); a.url = null; } };

  /* النموذج والنقاط */
  const main = makeModel('full'), side = makeModel('poses'), shotModel = makeModel('poses');
  $('#modelMain').append(main.root); $('#slowModel').append(side.root); $('#shotModel').append(shotModel.root);
  $('#points').append(...POINTS.map((p, i) => el('button', { type: 'button', 'aria-pressed': 'false', on: { click: e => {
    $$('#points button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    main.pose(p.pose, i);
    if (innerWidth < 780) $('#modelMain').scrollIntoView({ block: 'start', behavior: 'smooth' });
  } } }, `${i + 1}. ${p.text}`)));

  /* التصوير */
  function pickFile(input, onUrl, fb) {
    input.addEventListener('change', () => {
      const f = input.files[0]; input.value = '';
      if (!f) return;
      if (f.type && !f.type.startsWith('video/')) { feedback(fb, 'try', 'هذا الملف ليس مقطع فيديو. اختر مقطعاً آخر.'); return; }
      onUrl(URL.createObjectURL(f));
      feedback(fb, 'ok', input.id === 'fileT' ? 'المقطع جاهز. أوقفه عند لحظة الإشارة.' : 'المقطع جاهز. اضغط «التالي».');
      updateWipe();
    });
  }
  const broken = (v, fb) => v.addEventListener('error', () => { if (v.getAttribute('src')) { feedback(fb, 'try', 'لم يستطع هذا الجهاز عرض المقطع. جرّب تصويره من جديد أو مقطعاً آخر.'); v.hidden = true; } });
  [1, 2].forEach(k => {
    const fb = $('#fbFile' + k), v = $('#prev' + k);
    broken(v, fb);
    pickFile($('#file' + k), url => {
      const a = attempts[k === 1 ? 0 : cur]; drop(a);
      a.url = url; a.marks = Array(5).fill(null);
      load(v, url); v.hidden = false; nav.refresh();
    }, fb);
  });

  /* العرض البطيء */
  const slow = makePlayer(.25);
  const noClip = el('p', { class: 'feedback info' }, 'لا يوجد مقطع للمحاولة الأولى. ارجع خطوة لتصويرها، أو راجع النموذج وتابع.');
  slow.root.append(el('button', { type: 'button', style: 'width:100%', on: { click: () => {
    const v = slow.video, c = $('#shot');
    if (v.readyState < 2) return;
    v.pause(); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    $('#shotCard').hidden = false; $('#shotCard').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } } }, 'ثبّت هذه اللحظة'));
  $('#slowPlayer').append(noClip, slow.root);
  $('#swap').onclick = () => $('#slow').classList.toggle('swapped');

  /* البطاقة */
  function rating(box, a) {
    const total = el('div', { class: 'feedback', role: 'status' });
    const show = () => {
      if (!rated(a)) { feedback(total); return; }
      const s = score(a);
      feedback(total, s >= 4 ? 'ok' : 'info', `درجتك ${s}/5. ` + (s === 5 ? 'بداية بطل!' : s === 4 ? 'ممتاز، حققت معيار الهدف' : 'لنختر تصحيحاً واحداً'));
    };
    box.replaceChildren(el('div', { class: 'card' }, ...POINTS.map((p, i) => {
      const row = el('div', { class: 'row fill', role: 'group', 'aria-label': p.text });
      row.append(...[['تحقق ✓', true], ['لم يتحقق بعد', false]].map(([t, val]) => el('button', { type: 'button', 'aria-pressed': String(a.marks[i] === val), on: { click: e => {
        a.marks[i] = val; $$('button', row).forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
        show(); nav.refresh();
      } } }, t)));
      return el('div', { class: 'rate' }, el('p', {}, `${i + 1}. ${p.text}`), row);
    }), total));
    show();
  }

  /* التصحيح */
  function showFix() {
    const from = attempts[cur - 1], a = attempts[cur], open = POINTS.map((p, i) => i).filter(i => !from.marks[i]);
    if (!open.includes(a.fix)) a.fix = null;
    feedback($('#fixText'), 'info', a.fix !== null ? POINTS[a.fix].fix : open.length ? '' : 'تحققت النقاط الخمس كلها. كرّر البداية نفسها في المحاولة التالية.');
    choices($('#fix'), open.map(i => POINTS[i].text), k => { a.fix = open[k]; feedback($('#fixText'), 'info', POINTS[a.fix].fix); nav.refresh(); });
    if (a.fix !== null) $$('#fix button')[open.indexOf(a.fix)].setAttribute('aria-pressed', 'true');
  }

  /* المقارنة */
  let pairV = [], starts = [0, 0], rate = .25;
  function showCompare() {
    starts = [0, 0];
    pairV = [cur - 1, cur].map(i => {
      const v = newVideo(); if (attempts[i].url) load(v, attempts[i].url);
      return { v, i };
    });
    $('#cmp').replaceChildren(...pairV.map(({ v, i }) => el('div', {}, el('h3', {}, `المحاولة ${i + 1}`),
      ...(attempts[i].url ? [v, el('div', { class: 'row' }, ...frameButtons(v))] : [el('p', { class: 'feedback info' }, 'لا يوجد مقطع')]))));
    pairV = pairV.filter(o => attempts[o.i].url).map(o => o.v);
    pairV.forEach(v => { for (const ev of ['play', 'pause', 'ended']) v.addEventListener(ev, label); });
    label();
  }
  const running = () => pairV.some(v => !v.paused && !v.ended);
  const label = () => { $('#cmpPlay').textContent = running() ? 'أوقف معاً' : 'شغّل معاً'; $('#cmpPlay').disabled = $('#cmpBack').disabled = !pairV.length; };
  const rewind = () => pairV.forEach((v, k) => seek(v, starts[k]));
  let fromMark = true; // المواضع الحالية هي نقطة البداية التي ضبطها الطالب
  $('#cmp').addEventListener('click', () => { fromMark = true; });
  $('#cmpPlay').onclick = () => {
    if (running()) { pairV.forEach(v => v.pause()); return; }
    if (pairV.every(v => v.ended)) rewind();
    else if (fromMark) starts = pairV.map(v => v.currentTime);
    fromMark = false;
    pairV.forEach(v => { v.playbackRate = rate; if (!v.ended) playPromise(v); });
  };
  $('#cmpBack').onclick = rewind;
  $('#cmpSpeed').replaceWith(speeds(v => { rate = v; pairV.forEach(x => { x.playbackRate = v; }); }, .25));

  /* الملخص */
  function summary() {
    const done = attempts.filter(rated), s = done.map(score);
    $('#sum').replaceChildren(...s.flatMap((n, i) => [i ? ' – ' : '', el('span', { style: 'white-space:nowrap' }, `المحاولة ${i + 1}: ${n}/5`)]));
    const d = s[s.length - 1] - s[s.length - 2];
    feedback($('#sumMsg'), d > 0 ? 'ok' : 'info', d > 0 ? `تقدمت ${d === 1 ? 'نقطة واحدة' : d === 2 ? 'نقطتين' : d + ' نقاط'} عن محاولتك السابقة.` : d === 0 ? 'حافظت على درجتك. اختر تصحيحاً واحداً وجرّب مرة أخرى.' : 'قريب جداً. خذ راحة قصيرة، ثم حاول مرة أخرى.');
    let run = 0, best = 0;
    for (const n of s) { run = n >= 4 ? run + 1 : 0; best = Math.max(best, run); }
    $('#streak').textContent = best >= 3 ? 'تحقق الهدف: 4 من 5 في ثلاث محاولات متتالية.' : `هدف «4 من 5 في ثلاث محاولات متتالية»: لديك الآن ${run} من 3.`;
  }
  $('#more').onclick = () => { cur++; attempts.push(fresh()); nav.go(5); };

  /* ---------- الخطوات ---------- */
  const TIMING = 10;
  const pauseAll = () => { $$('video').forEach(v => v.pause()); main.stop(); };
  const nav = stepper({
    label: i => i === 0 || i === TIMING ? '' : i === 9 ? 'ملخص الحصة' : `الخطوة ${Math.min(i, 6)} من 6`,
    canNext: i => {
      if (i === 4) return rated(attempts[0]) || 'اختر إجابة لكل نقطة من النقاط الخمس.';
      if (i === 5) return attempts[cur].fix !== null || attempts[cur - 1].marks.every(Boolean) || 'اختر تصحيحاً واحداً أولاً.';
      if (i === 8) return rated(attempts[cur]) || 'اختر إجابة لكل نقطة من النقاط الخمس.';
      return true;
    },
    next: i => i >= 9 ? null : undefined,
    prev: i => i === TIMING ? timingFrom : i === 5 && cur > 1 ? 9 : undefined,
    onShow: i => {
      pauseAll();
      if (i === 9 && !rated(attempts[cur])) { drop(attempts[cur]); attempts.pop(); cur--; updateWipe(); }
      if (i === 2) { load($('#prev1'), attempts[0].url); $('#prev1').hidden = !attempts[0].url; if (!attempts[0].url) feedback($('#fbFile1')); }
      if (i === 3) { load(slow.video, attempts[0].url); slow.root.hidden = !attempts[0].url; noClip.hidden = !!attempts[0].url; $('#shotCard').hidden = true; }
      if (i === 4) rating($('#rate1'), attempts[0]);
      if (i === 5) showFix();
      if (i === 6) {
        const a = attempts[cur];
        $('#h6').textContent = cur === 1 ? 'الخطوة 6: المحاولة الثانية' : `المحاولة ${cur + 1}`;
        $('#focus').textContent = a.fix === null ? 'كرّر البداية نفسها.' : 'تصحيحك: ' + POINTS[a.fix].fix;
        load($('#prev2'), a.url); $('#prev2').hidden = !a.url; if (!a.url) feedback($('#fbFile2'));
      }
      if (i === 7) { fromMark = true; showCompare(); }
      if (i === 8) { $('#h8').textContent = `قيّم المحاولة ${cur + 1}`; rating($('#rate2'), attempts[cur]); }
      if (i === 9) summary();
    }
  });
  $('#start').onclick = () => nav.go(1);
  $$('[data-timing]').forEach(b => { b.onclick = () => { timingFrom = nav.current; nav.go(TIMING); }; });

  /* ---------- أداة التوقيت ---------- */
  const tp = makePlayer(.25), T = { s: null, e: null, base: null };
  $('#timePlayer').append(tp.root);
  broken(tp.video, $('#fbFileT'));
  pickFile($('#fileT'), url => {
    if (runUrl) URL.revokeObjectURL(runUrl);
    runUrl = url; T.s = T.e = null; tp.video.hidden = false; load(tp.video, url); $('#timePlayer').hidden = false; showTime();
  }, $('#fbFileT'));
  const mark = k => { if (!runUrl) { feedback($('#tMsg'), 'info', 'اختر مقطع العدو أولاً.'); return; } tp.video.pause(); T[k] = tp.video.currentTime; showTime(); };
  $('#markS').onclick = () => mark('s'); $('#markE').onclick = () => mark('e');
  numpad($('#tPad'), { decimal: true, max: 5, onConfirm: n => { if (n > 0) { T.base = n; showTime(); } } });
  function showTime() {
    const f = x => x === null ? '–' : x.toFixed(2) + ' ثانية', m = $('#tMsg');
    $('#tS').textContent = f(T.s); $('#tE').textContent = f(T.e); $('#tR').textContent = ''; feedback(m);
    $('#tB').textContent = T.base === null ? '' : `القياس القبلي: ${T.base} ثانية`;
    if (T.s === null || T.e === null) return;
    const time = Math.round((T.e - T.s) * 100) / 100;
    if (time <= 0) { feedback(m, 'info', 'لحظة الوصول يجب أن تكون بعد لحظة الإشارة. حدّدها مرة أخرى.'); return; }
    $('#tR').textContent = `الزمن: ${time.toFixed(2)} ثانية`;
    if (T.base === null) return;
    const pct = (T.base - time) / T.base * 100;
    if (pct >= 5 - 1e-9) feedback(m, 'ok', `نسبة التحسن: ⁦${pct.toFixed(1)}%⁩. حققت هدف التحسن ⁦5%⁩`);
    else if (pct > 0) feedback(m, 'info', `نسبة التحسن: ⁦${pct.toFixed(1)}%⁩. أنت تقترب من هدف ⁦5%⁩.`);
    else feedback(m, 'info', 'لم يتحسن الزمن بعد عن القياس القبلي. لنحاول مرة أخرى.');
  }

  /* ---------- حذف المقاطع ---------- */
  function updateWipe() { $('#wipe').hidden = !attempts.some(a => a.url) && !runUrl; ask(false); }
  function ask(on) { $('#wipeAsk').hidden = on; $('#wipeSure').hidden = !on; }
  $('#wipeAsk').onclick = () => ask(true); $('#wipeNo').onclick = () => ask(false);
  $('#wipeYes').onclick = () => {
    attempts.forEach(drop);
    if (runUrl) { URL.revokeObjectURL(runUrl); runUrl = null; }
    $$('video').forEach(v => load(v, null));
    const c = $('#shot'); c.width = c.height = 0; $('#shotCard').hidden = true;
    $('#timePlayer').hidden = true; T.s = T.e = null; showTime();
    ['#fbFile1', '#fbFile2', '#fbFileT'].forEach(s => feedback($(s)));
    updateWipe(); nav.go(nav.current);
  };
})();
