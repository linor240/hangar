// Manette : navigation spatiale entre les éléments, A = valider, B = retour,
// Y = favori, LB/RB = changer de vue, Start = mode canapé (plein écran).
const Pad = {
  prev: {},
  repeatAt: {},

  focusables() {
    const root = !$('#sheet').hidden ? $('#sheet') : Mail.isOpen() ? $('#mail') : !$('#menu').hidden ? $('#menu') : $('#settings').open ? $('#settings') : document.body;
    return $$('button, .card, .poster, .item, .shot, [tabindex="0"], input, select', root).filter(el => {
      if (el.disabled || el.tabIndex < 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden]');
    });
  },

  move(dir) {
    const items = this.focusables();
    const cur = document.activeElement && items.includes(document.activeElement) ? document.activeElement : null;
    if (!cur) { (items.find(e => e.matches('.poster.on, .btn-play, .card')) || items[0])?.focus(); return; }
    const a = cur.getBoundingClientRect();
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestScore = Infinity;
    for (const el of items) {
      if (el === cur) continue;
      const b = el.getBoundingClientRect();
      const bx = b.left + b.width / 2, by = b.top + b.height / 2;
      const dx = bx - ax, dy = by - ay;
      const main = { left: -dx, right: dx, up: -dy, down: dy }[dir];
      if (main <= 4) continue;
      const cross = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
      const score = main + cross * 2.5;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }
  },

  press(btn) {
    const el = document.activeElement;
    switch (btn) {
      case 'a': if (el && el !== document.body) { el.matches('.card, .poster') ? el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) : el.click(); } break;
      case 'b': document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); break;
      case 'x': if (el?.dataset?.id) openSheet(el.dataset.id); break;
      case 'y': { const g = game(el?.dataset?.id || sheetId); if (g) toggleList('favorites', g); break; }
      case 'lb': App.cycle(-1); break;
      case 'rb': App.cycle(1); break;
      case 'start': App.toggleCouch(); break;
    }
  },

  loop() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    if (pads.length) {
      const p = pads[0];
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      const state = {
        a: p.buttons[0]?.pressed, b: p.buttons[1]?.pressed, x: p.buttons[2]?.pressed, y: p.buttons[3]?.pressed,
        lb: p.buttons[4]?.pressed, rb: p.buttons[5]?.pressed, start: p.buttons[9]?.pressed,
        up: p.buttons[12]?.pressed || ay < -0.55, down: p.buttons[13]?.pressed || ay > 0.55,
        left: p.buttons[14]?.pressed || ax < -0.55, right: p.buttons[15]?.pressed || ax > 0.55,
      };
      const t = performance.now();
      for (const [k, v] of Object.entries(state)) {
        const dirKey = ['up', 'down', 'left', 'right'].includes(k);
        if (v && !this.prev[k]) {
          document.body.classList.add('pad');
          dirKey ? this.move(k) : this.press(k);
          this.repeatAt[k] = t + 380;
        } else if (v && dirKey && t > this.repeatAt[k]) {
          this.move(k);
          this.repeatAt[k] = t + 110;
        }
      }
      this.prev = state;
    }
    requestAnimationFrame(() => this.loop());
  },

  init() {
    window.addEventListener('gamepadconnected', () => { toast('Manette connectée — Start pour le mode canapé'); document.body.classList.add('pad'); });
    document.addEventListener('mousemove', () => document.body.classList.remove('pad'));
    this.loop();
  },
};
