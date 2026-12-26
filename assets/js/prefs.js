/* إعدادات العرض: نهاري/ليلي وحجم الخط. يُحمَّل في <head> حتى لا تومض الصفحة.
   الاختياران يبقيان في sessionStorage فقط: ينتقلان بين الصفحات ويختفيان عند إغلاقها، وليس فيهما أي بيانات عن الطالب. */
(() => {
  'use strict';
  const root = document.documentElement;
  const SIZES = [['عادي', 1], ['كبير', 1.2], ['كبير جداً', 1.4]];
  const THEMES = [['نهاري', 'light'], ['ليلي', 'dark']];
  const read = k => { try { return sessionStorage.getItem('view-' + k); } catch { return null; } };
  const save = (k, v) => { try { sessionStorage.setItem('view-' + k, v); } catch { /* يعمل الاختيار في هذه الصفحة فقط */ } };
  const system = matchMedia('(prefers-color-scheme: dark)');
  const state = { theme: read('theme'), size: +read('size') || 1 }; // دون اختيار: نتبع إعداد الجهاز
  const theme = () => state.theme || (system.matches ? 'dark' : 'light');
  function apply() {
    root.dataset.theme = theme();
    root.style.setProperty('--fs', state.size);
    document.dispatchEvent(new Event('viewchange'));
  }
  apply();

  document.addEventListener('DOMContentLoaded', () => {
    const slot = document.querySelector('[data-view]');
    if (!slot) return;
    const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
    const open = make('button', '', 'إعدادات العرض'), panel = make('div', 'card view-panel');
    open.type = 'button'; open.setAttribute('aria-expanded', 'false'); open.setAttribute('aria-controls', 'viewPanel');
    panel.id = 'viewPanel'; panel.hidden = true;
    const draw = [];
    function group(title, items, get, set) {
      const box = make('div', 'row fill');
      box.setAttribute('role', 'group'); box.setAttribute('aria-label', title);
      const buttons = items.map(([label, value]) => {
        const b = make('button', '', label); b.type = 'button';
        b.onclick = () => { set(value); refresh(); };
        box.append(b); return [b, value];
      });
      draw.push(() => buttons.forEach(([b, v]) => b.setAttribute('aria-pressed', String(v === get()))));
      panel.append(make('p', 'view-title', title), box);
    }
    function refresh() { apply(); draw.forEach(f => f()); }
    group('الوضع', THEMES, theme, v => { state.theme = v; save('theme', v); });
    group('حجم الخط', SIZES, () => state.size, v => { state.size = v; save('size', v); });
    open.onclick = () => { panel.hidden = !panel.hidden; open.setAttribute('aria-expanded', String(!panel.hidden)); };
    slot.append(open); slot.closest('header').after(panel);
    system.addEventListener('change', refresh);
    refresh();
  });
})();
