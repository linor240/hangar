// Ouverture de Ludyssey, en motion design : une carte du ciel se dessine, une comète
// voyage d'étoile en étoile (une étoile par jeu, à sa couleur), puis trace le L du logo.
// Le logo se pose, « Ludyssey » s'écrit, et la suite est gérée par Intro (vol du logo vers le rail).
const Motion = {
  W: 760, H: 480,
  MARK: { x: 332, y: 152, s: 96 },          // place du logo dans la scène (coordonnées de la scène)
  ease: (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  out: (t) => 1 - Math.pow(1 - t, 3),

  // Le trajet : une route sinueuse qui finit sur le haut du L
  WAY: [[40, 444], [128, 392], [86, 300], [168, 214], [104, 116], [222, 44], [336, 92], [470, 36], [604, 84], [690, 196], [612, 306], [508, 260], [452, 150], [368, 176]],
  STARS: [0, 2, 4, 5, 7, 9, 10, 12],

  colors() {
    const own = Object.values(typeof Pal !== 'undefined' ? Pal.cache : {}).filter(c => /^#|^rgb/.test(c));
    const base = ['#8f99ff', '#ff6b8b', '#5ee39a', '#ffb35c', '#5cc8ff', '#c78bff', '#ffd166', '#ff8a5c'];
    return this.STARS.map((_, i) => own[i * 3 % Math.max(own.length, 1)] || base[i % base.length]);
  },

  // Courbe lisse (Catmull-Rom → Bézier) passant par tous les points
  smooth(p) {
    let d = `M${p[0][0]} ${p[0][1]}`;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
      d += ` C${b[0] + (c[0] - a[0]) / 6} ${b[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - b[0]) / 6} ${c[1] - (e[1] - b[1]) / 6} ${c[0]} ${c[1]}`;
    }
    return d;
  },

  build(boot) {
    const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const dust = Array.from({ length: 90 }, () => `<circle cx="${(rnd() * 100).toFixed(2)}%" cy="${(rnd() * 100).toFixed(2)}%" r="${(rnd() * 1.1 + .35).toFixed(2)}" style="--tw:${(2 + rnd() * 3).toFixed(2)}s;--td:${(rnd() * 3).toFixed(2)}s;--o:${(.15 + rnd() * .45).toFixed(2)}"/>`).join('');
    const ring = (r, cls, extra = '') => `<circle class="${cls}" r="${r}" ${extra}/>`;
    const ticks = Array.from({ length: 72 }, (_, i) => { const a = i * 5 * Math.PI / 180, r1 = 300, r2 = i % 6 ? 306 : 314; return `<line x1="${(Math.cos(a) * r1).toFixed(1)}" y1="${(Math.sin(a) * r1).toFixed(1)}" x2="${(Math.cos(a) * r2).toFixed(1)}" y2="${(Math.sin(a) * r2).toFixed(1)}"/>`; }).join('');
    const col = this.colors();
    const m = this.MARK;
    boot.innerHTML = `
      <svg class="m-sky" aria-hidden="true"><g class="m-dust">${dust}</g></svg>
      <div class="m-stage">
        <svg class="m-chart" viewBox="-400 -400 800 800" aria-hidden="true">
          <g class="m-rings">${ring(140, 'r1')}${ring(230, 'r2')}${ring(360, 'r3')}<g class="m-ticks">${ticks}</g></g>
          <path class="m-meridian" d="M-380 0H380M0 -380V380"/>
        </svg>
        <svg class="m-route" viewBox="0 0 ${this.W} ${this.H}" aria-hidden="true">
          <defs><filter id="m-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
          <path class="m-path" id="m-path" d="${this.smooth(this.WAY)}"/>
          <path class="m-trail" id="m-trail" d="${this.smooth(this.WAY)}" filter="url(#m-glow)"/>
          ${this.STARS.map((w, i) => `<g class="m-star" style="--sc:${col[i]};--d:${150 + i * 45}ms" transform="translate(${this.WAY[w][0]} ${this.WAY[w][1]})"><circle class="halo" r="14"/><circle class="core" r="3.2"/></g>`).join('')}
          <rect class="m-frame" id="m-frame" x="${m.x + 1}" y="${m.y + 1}" width="${m.s - 2}" height="${m.s - 2}" rx="26"/>
          <path class="m-L" id="m-L" d="M${m.x + 36} ${m.y + 24}V${m.y + 70}H${m.x + 66}"/>
          <circle class="m-comet" id="m-comet" r="4.5" filter="url(#m-glow)"/>
        </svg>
        <div class="boot-mark" id="boot-mark"><svg viewBox="0 0 96 96"><use href="#logo"/></svg></div>
        <div class="m-word" id="m-word">${[...'Ludyssey'].map((c, i) => `<span style="--d:${i * 55}ms">${c}</span>`).join('')}</div>
        <div class="m-tag">Ton odyssée de joueur</div>
        <div class="m-load"></div>
      </div>`;
  },

  // Joue l'animation ; se résout quand le logo et le nom sont posés (ou tout de suite si on passe)
  play(boot) {
    this.build(boot);
    const path = $('#m-path', boot), trail = $('#m-trail', boot), L = $('#m-L', boot), comet = $('#m-comet', boot), frame = $('#m-frame', boot);
    const total = path.getTotalLength(), lenL = L.getTotalLength(), lenF = frame.getTotalLength();
    const TRAIL = 120;
    path.style.strokeDasharray = `${total} ${total}`;
    path.style.strokeDashoffset = total;
    trail.style.strokeDasharray = `${TRAIL} ${total + TRAIL}`;
    L.style.strokeDasharray = `${lenL} ${lenL}`;
    L.style.strokeDashoffset = lenL;
    frame.style.strokeDasharray = `${lenF} ${lenF}`;
    frame.style.strokeDashoffset = lenF;
    // Où chaque étoile se trouve le long du trajet
    const stars = $$('.m-star', boot);
    const at = this.STARS.map(w => {
      let best = 0, bd = 1e9;
      for (let l = 0; l <= total; l += 4) { const p = path.getPointAtLength(l); const d = (p.x - this.WAY[w][0]) ** 2 + (p.y - this.WAY[w][1]) ** 2; if (d < bd) { bd = d; best = l; } }
      return best;
    });
    boot.classList.add('play');
    const T = { route: [300, 1750], L: [1750, 2080], frame: [1980, 2300], mark: 2250, word: 2380, end: 3150 };
    const t0 = performance.now();
    let skip = false;
    const done = new Promise(res => {
      const k = (a, b, t) => Math.max(0, Math.min(1, (t - a) / (b - a)));
      const frameFn = (now) => {
        const t = skip ? T.end : now - t0;
        const r = this.ease(k(...T.route, t));
        const pos = r * total;
        path.style.strokeDashoffset = total - pos;
        trail.style.strokeDashoffset = -(pos - TRAIL);
        trail.style.opacity = 1 - k(T.route[1] - 100, T.route[1] + 220, t);
        let cp = path.getPointAtLength(pos);
        stars.forEach((s, i) => s.classList.toggle('lit', pos >= at[i] - 2));
        const l = this.ease(k(...T.L, t));
        if (t >= T.L[0]) { L.style.strokeDashoffset = lenL * (1 - l); cp = L.getPointAtLength(lenL * l); }
        comet.setAttribute('cx', cp.x); comet.setAttribute('cy', cp.y);
        comet.style.opacity = t < T.route[0] ? 0 : t > T.L[1] ? Math.max(0, 1 - (t - T.L[1]) / 200) : 1;
        frame.style.strokeDashoffset = lenF * (1 - this.out(k(...T.frame, t)));
        boot.classList.toggle('marked', t >= T.mark);
        boot.classList.toggle('worded', t >= T.word);
        if (t >= T.end) return res();
        requestAnimationFrame(frameFn);
      };
      requestAnimationFrame(frameFn);
    });
    // Un clic ou une touche passe l'animation
    const pass = () => { skip = true; };
    addEventListener('keydown', pass, { once: true });
    boot.addEventListener('pointerdown', pass, { once: true });
    return done.then(() => { removeEventListener('keydown', pass); boot.classList.add('waiting'); });
  },
};
