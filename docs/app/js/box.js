// La boîte du jeu sorti de l'étagère : vraie 3D (face, tranche, dessus, dos),
// inclinaison qui suit la souris, reflet qui glisse, animations de sortie et de rangement.
const BASE_RY = 22, BASE_RX = 3;
const EXPO = 'cubic-bezier(.16, 1, .3, 1)';

const Box = {
  el: null,
  id: null,
  tilt: { x: 0, y: 0, tx: 0, ty: 0, running: false },

  build(g) {
    const box = document.createElement('div');
    box.className = 'box';
    box.dataset.id = g.id;
    const color = Pal.known(g) || '#4a3e33';
    const label = SOURCE_META[g.source].label;
    box.innerHTML = `<div class="face back"></div><div class="face top-face"></div>
      <div class="face spine-face" style="background:${spineBg(color)}"></div>
      <div class="face front"></div>`;
    const front = box.querySelector('.front');
    if (g.art?.coverFit === 'portrait') {
      front.classList.add('portrait');
      front.style.setProperty('--pc', color);
      front.insertAdjacentHTML('beforeend', `<div class="band"><b>${esc(g.title)}</b><small>${esc(label)}<br>PC</small></div>`);
      artImg(front, coverSrcs(g));
    } else {
      artImg(front, coverSrcs(g), () => this.generated(front, g, color));
    }
    if (!Pal.known(g)) Pal.get(g).then(c => { if (!c) return; box.querySelector('.spine-face').style.background = spineBg(c); front.style.setProperty('--pc', c); });
    return box;
  },

  generated(front, g, color) {
    front.classList.add('gen');
    front.style.setProperty('--pc', color);
    front.insertAdjacentHTML('beforeend', `<b>${esc(g.title)}</b><small>${esc(SOURCE_META[g.source].label)}</small>`);
    const icon = g.art?.icon ? Promise.resolve(img(g.art.icon)) : api.icon(g.art?.exe || null);
    icon.then(src => { if (src) { const i = new Image(); i.className = 'icon'; i.onerror = () => i.remove(); i.src = src; front.prepend(i); } });
  },

  base() { return `rotateY(${BASE_RY + this.tilt.x}deg) rotateX(${BASE_RX + this.tilt.y}deg)`; },

  // Sort la boîte d'un jeu. dir : +1 si le jeu est à droite du précédent sur l'étagère, -1 sinon.
  async show(g, dir = 1) {
    const ped = $('#pedestal');
    if (this.id === g.id && this.el) { this.el.classList.toggle('live', isRunning(g.id)); return; }
    this.id = g.id;
    const old = this.el;
    const box = this.build(g);
    box.classList.toggle('live', isRunning(g.id));
    this.el = box;
    // On attend la jaquette (un court instant) pour ne pas faire entrer une boîte vide
    await Promise.race([firstLoading(coverSrcs(g)), new Promise(r => setTimeout(r, 350))]);
    if (this.el !== box) return;
    if (old) {
      // L'ancienne boîte pivote sur sa tranche et retourne vers l'étagère
      old.style.position = 'absolute';
      old.animate([
        { transform: old.style.transform || this.base(), opacity: 1 },
        { transform: `translate3d(${-dir * 60}px, 90px, -120px) rotateY(${BASE_RY + 70 * dir}deg) rotateX(8deg)`, opacity: 0 },
      ], { duration: 380, easing: 'cubic-bezier(.55, 0, .8, .2)', fill: 'forwards' }).finished.then(() => old.remove());
    }
    ped.append(box);
    const from = `translate3d(${dir * 70}px, 120px, -160px) rotateY(${BASE_RY - 80 * dir}deg) rotateX(10deg)`;
    box.animate([
      { transform: from, opacity: 0, offset: 0 },
      { opacity: 1, offset: .25 },
      { transform: this.base(), opacity: 1 },
    ], { duration: 1050, delay: old ? 170 : 60, easing: EXPO, fill: 'backwards' });
    const sh = $('.box-shadow', ped);
    sh.animate([{ opacity: .2, transform: 'translateX(-46%) scale(.6)' }, { opacity: 1, transform: 'translateX(-46%) scale(1)' }], { duration: 900, delay: old ? 200 : 80, easing: EXPO, fill: 'backwards' });
  },

  // Petit « coup de projecteur » quand on lance le jeu
  launch() {
    if (!this.el) return;
    this.el.animate([
      { transform: this.base() },
      { transform: 'rotateY(0deg) rotateX(0deg) translateY(-18px) scale(1.05)', offset: .4 },
      { transform: 'rotateY(0deg) rotateX(0deg) translateY(-18px) scale(1.05)', offset: .6 },
      { transform: this.base() },
    ], { duration: 1500, easing: 'cubic-bezier(.45, 0, .2, 1)' });
  },

  // Inclinaison douce qui suit la souris, interpolée à chaque image
  initTilt() {
    const stage = $('#stage');
    stage.addEventListener('mousemove', (e) => {
      const r = stage.getBoundingClientRect();
      const mx = (e.clientX - r.left) / r.width - .5, my = (e.clientY - r.top) / r.height - .5;
      this.tilt.tx = mx * 16;
      this.tilt.ty = -my * 7;
      this.spin();
    });
    stage.addEventListener('mouseleave', () => { this.tilt.tx = 0; this.tilt.ty = 0; this.spin(); });
  },
  spin() {
    if (this.tilt.running) return;
    this.tilt.running = true;
    const step = () => {
      const t = this.tilt;
      t.x += (t.tx - t.x) * .07;
      t.y += (t.ty - t.y) * .07;
      if (this.el && !this.el.getAnimations().length) {
        this.el.style.transform = this.base();
        this.el.style.setProperty('--sx', `${32 + t.x * 2.6}%`);
      }
      if (Math.abs(t.tx - t.x) + Math.abs(t.ty - t.y) > .02) requestAnimationFrame(step);
      else t.running = false;
    };
    requestAnimationFrame(step);
  },
};
