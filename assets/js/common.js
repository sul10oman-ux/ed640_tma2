/* دوال مشتركة: الصوت، والتنقل بين الخطوات، ولوحة الأرقام. لا تخزين ولا إرسال لأي بيانات. */
const App = (() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  function el(tag, attrs = {}, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'on') for (const [ev, fn] of Object.entries(v)) node.addEventListener(ev, fn);
      else if (k === 'class') node.className = v;
      else if (v === true) node.setAttribute(k, '');
      else if (v !== false && v != null) node.setAttribute(k, v);
    }
    node.append(...kids.filter(k => k != null));
    return node;
  }

  function feedback(node, kind, text) {
    node.className = 'feedback ' + (kind || '');
    node.textContent = text || '';
    if (text) node.scrollIntoView({ block: 'nearest' }); // لا تختفي الرسالة خلف شريط التنقل
  }

  /* ---------- الصوت ----------
     بعد توليد ملفات MP3 ووضعها في مجلد audio/ لكل نشاط، أضف data-audio="mp3" إلى <body>.
     دونها يُستخدم صوت عربي مثبّت على الجهاز فقط: الأصوات غير المحلية ترسل النص إلى خادم خارجي فلا نستخدمها. */
  const synth = window.speechSynthesis;
  const hasMp3 = () => document.body.dataset.audio === 'mp3';
  let voice = null, player = null;

  function findVoice() {
    if (synth) voice = synth.getVoices().find(v => /^ar\b/i.test(v.lang.replace('_', '-')) && v.localService) || null;
    document.documentElement.classList.toggle('has-voice', hasMp3() || !!voice);
  }
  function stopSpeaking() {
    if (player) { player.pause(); player = null; }
    if (synth) synth.cancel();
  }
  function speakWithVoice(text) {
    if (!voice) return;
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice; u.lang = voice.lang; u.rate = 0.9;
    synth.speak(u);
  }
  function speak(text, mp3Url) {
    stopSpeaking();
    if (mp3Url && hasMp3()) {
      player = new Audio(mp3Url);
      player.play().catch(e => { if (e.name !== 'AbortError') speakWithVoice(text); });
    } else speakWithVoice(text);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('.listen');
    if (b) speak(b.dataset.say, b.dataset.mp3);
  });
  if (synth && synth.addEventListener) synth.addEventListener('voiceschanged', findVoice);
  document.addEventListener('DOMContentLoaded', findVoice);

  /* ---------- التنقل بين الخطوات ----------
     canNext(i): true أو نص يشرح ما ينقص. next(i)/prev(i): رقم الخطوة المقصودة أو null لإخفاء الزر. */
  function stepper({ canNext = () => true, next, prev, onShow = () => {}, label, noNav = [0] }) {
    const steps = $$('.step'), total = steps.length - 1;
    const bar = $('.progress'), barLabel = $('.progress-label');
    const hint = el('p', { role: 'status' });
    const bPrev = el('button', { type: 'button', on: { click: () => go(target(prev, -1)) } }, 'السابق');
    const bNext = el('button', { type: 'button', class: 'primary', on: { click: () => {
      const ok = canNext(cur);
      if (ok === true) go(target(next, 1)); else hint.textContent = ok;
    } } }, 'التالي');
    const nav = el('nav', { class: 'nav', 'aria-label': 'التنقل بين الخطوات' }, hint, el('div', {}, bPrev, bNext));
    document.body.append(nav);
    let cur = 0;
    function target(fn, d) {
      const custom = fn && fn(cur);
      if (custom !== undefined) return custom;
      const t = cur + d;
      return t >= 0 && t <= total ? t : null;
    }
    function refresh() {
      const ok = canNext(cur) === true;
      bNext.setAttribute('aria-disabled', String(!ok));
      if (ok) hint.textContent = '';
      bPrev.hidden = target(prev, -1) === null;
      bNext.hidden = target(next, 1) === null;
    }
    function go(i, focus = true) {
      if (i === null) return;
      stopSpeaking();
      cur = i;
      steps.forEach((s, k) => { s.hidden = k !== i; });
      const bare = noNav.includes(i);
      nav.hidden = bare;
      document.body.classList.toggle('has-nav', !bare);
      const text = label ? label(i) : `${i} من ${total}`;
      bar.hidden = barLabel.hidden = !text || i === 0;
      bar.firstElementChild.style.width = (i / total * 100) + '%';
      barLabel.textContent = text || '';
      hint.textContent = '';
      onShow(i);
      refresh();
      window.scrollTo(0, 0);
      if (focus) { const h = $('h1,h2', steps[i]); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
    }
    go(0, false);
    return { go, refresh, get current() { return cur; } };
  }

  /* ---------- لوحة الأرقام ---------- */
  function numpad(container, { onConfirm, decimal = false, max = 3 }) {
    let value = '';
    const out = el('output', { 'aria-label': 'الرقم المكتوب' });
    const draw = () => { out.textContent = value || '\u00a0'; };
    const add = ch => {
      if (value.length >= max || (ch === '.' && (value.includes('.') || !value))) return;
      value += ch; draw();
    };
    const key = (t, fn, cls = '') => el('button', { type: 'button', class: cls, on: { click: fn } }, t);
    const keys = el('div', { class: 'keys' }, ...'123456789'.split('').map(d => key(d, () => add(d))));
    keys.append(key('مسح', () => { value = ''; draw(); }, 'word'), key('0', () => add('0')),
      key('تأكيد', () => { if (value) onConfirm(Number(value)); }, 'word primary'));
    if (decimal) { const dot = key('.', () => add('.')); dot.setAttribute('aria-label', 'فاصلة عشرية'); dot.style.gridColumn = '1 / -1'; keys.append(dot); }
    container.classList.add('numpad');
    container.replaceChildren(out, keys);
    draw();
    return { clear() { value = ''; draw(); }, lock(on) { $$('button', keys).forEach(b => { b.disabled = on; }); } };
  }

  /* اختيارات كبيرة بالنقر */
  function choices(container, items, onPick) {
    container.classList.add('choices');
    container.replaceChildren(...items.map((t, i) => el('button', { type: 'button', 'aria-pressed': 'false', on: { click: e => {
      $$('button', container).forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      onPick(i, t);
    } } }, t)));
  }

  /* العمل دون إنترنت بعد أول تحميل */
  const swUrl = new URL('../../sw.js', document.currentScript.src);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register(swUrl).catch(() => {}));
  }

  return { $, $$, el, feedback, speak, stopSpeaking, stepper, numpad, choices };
})();
const speak = App.speak;
