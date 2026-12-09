// Clips : les vidéos enregistrées par NVIDIA, la Xbox Game Bar, AMD, Medal, Outplayed…
// retrouvées sur le disque et rangées par jeu.
const Clips = {
  data: { clips: [], sources: [] },
  filter: null,
  loaded: false,
  lastKey: '',

  async load(fresh = false) {
    try { this.data = await api.clips(fresh); } catch { this.data = { clips: [], sources: [] }; }
    this.loaded = true;
    this.lastKey = '';
    if (H.view === 'clips') this.render();
    if (H.view === 'home') Home.renderStage();
  },

  forGame(id) { return this.data.clips.filter(c => c.game === id); },
  label(c) { return (c.game && game(c.game)?.title) || c.label || 'Jeu non reconnu'; },
  groupKey(c) { return c.game || 'label:' + (c.label || '?'); },

  open(gameId) { this.filter = gameId || null; this.lastKey = ''; App.go('clips'); },

  // Vignettes chargées seulement quand elles arrivent à l'écran
  io: null,
  observe(el) {
    if (!this.io) this.io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        this.io.unobserve(e.target);
        this.thumb(e.target);
      }
    }, { rootMargin: '300px' });
    this.io.observe(el);
  },

  shown: new Map(),   // chemin du clip → image déjà prête (évite de redemander en changeant d'onglet)
  async thumb(el) {
    const p = el.dataset.path;
    let src = this.shown.get(p) || await api.clipThumb(p).then(f => f && img(f)).catch(() => null);
    if (!src) src = await this.capture(p);
    if (!src) { el.classList.add('noprev'); return; }
    this.shown.set(p, src);
    const i = new Image(); i.className = 'art'; i.decoding = 'async'; i.src = src;
    el.querySelector('.im').append(i);
  },

  // Une image tirée de la vidéo elle-même, une vidéo à la fois, puis gardée sur le disque
  queue: Promise.resolve(),
  capture(p) {
    const job = this.queue.then(() => new Promise((resolve) => {
      const v = document.createElement('video');
      v.muted = true; v.preload = 'metadata'; v.crossOrigin = 'anonymous';
      let done = false;
      const end = (r) => { if (done) return; done = true; clearTimeout(t); v.removeAttribute('src'); v.load(); resolve(r); };
      const t = setTimeout(() => end(null), 8000);
      v.onloadedmetadata = () => { v.currentTime = Math.max(0, Math.min(v.duration * 0.7, v.duration - 0.5)) || 1; };
      v.onseeked = async () => {
        try {
          const W = 480, Hh = Math.round(W * (v.videoHeight / v.videoWidth || 9 / 16));
          const c = document.createElement('canvas'); c.width = W; c.height = Hh;
          c.getContext('2d').drawImage(v, 0, 0, W, Hh);
          const data = c.toDataURL('image/jpeg', 0.78);
          const f = await api.clipThumbSave(p, data).catch(() => null);
          end(f ? img(f) : data);
        } catch { end(null); }
      };
      v.onerror = () => end(null);
      v.src = img(p);
    }));
    this.queue = job.catch(() => {});
    return job;
  },

  tile(c, showGame = true) {
    const b = document.createElement('button');
    b.className = 'clip';
    b.dataset.path = c.path;
    b.title = c.name;
    const when = fmtDate(c.mtime, { day: 'numeric', month: 'short' }) + ' · ' + new Date(c.mtime * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    b.innerHTML = `<span class="im"><svg class="ic pl"><use href="#i-play"/></svg><em>${esc(c.app)}</em></span>
      <span class="ct">${showGame ? `<b>${esc(this.label(c))}</b>` : ''}<small>${esc(when)} · ${esc(fmtSize(c.size))}</small></span>`;
    b.onclick = () => api.clipOpen(c.path);
    b.oncontextmenu = (e) => {
      e.preventDefault();
      menuAt([
        ['Regarder', () => api.clipOpen(c.path)],
        ['Afficher dans le dossier', () => api.clipReveal(c.path)],
        c.game && game(c.game) ? ['Voir le jeu', () => { Home.select(c.game); App.go('home'); }] : null,
      ].filter(Boolean), e.clientX, e.clientY);
    };
    this.observe(b);
    return b;
  },

  // Regroupe par période : aujourd'hui, cette semaine, puis par mois
  periods(list) {
    const today = startOfDay(now()), week = today - 6 * DAY;
    const out = new Map();
    for (const c of list) {
      const k = c.mtime >= today ? 'Aujourd\'hui' : c.mtime >= week ? 'Cette semaine'
        : new Date(c.mtime * 1000).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }).replace(/^./, m => m.toUpperCase());
      if (!out.has(k)) out.set(k, []);
      out.get(k).push(c);
    }
    return [...out];
  },

  render() {
    if (!this.loaded) { this.load(); $('#clips').innerHTML = '<div class="empty">Recherche de tes clips…</div>'; return; }
    const all = this.data.clips;
    // Onglets par jeu, les plus fournis d'abord
    const counts = new Map();
    for (const c of all) { const k = this.groupKey(c); counts.set(k, (counts.get(k) || { n: 0, c }) ); counts.get(k).n++; }
    const tabs = [...counts].sort((a, b) => b[1].n - a[1].n).slice(0, 8);
    if (this.filter && !counts.has(this.filter)) this.filter = null;
    $('#clips-games').innerHTML = `<button data-k="" class="${this.filter ? '' : 'on'}">Tous<span class="n">${all.length || ''}</span></button>` +
      tabs.map(([k, v]) => `<button data-k="${esc(k)}" class="${this.filter === k ? 'on' : ''}">${esc(this.label(v.c))}<span class="n">${v.n}</span></button>`).join('');
    $$('#clips-games button').forEach(b => b.onclick = () => { this.filter = b.dataset.k || null; this.render(); });
    $('#clips-games').hidden = !all.length;

    const list = this.filter ? all.filter(c => this.groupKey(c) === this.filter) : all;
    $('#clips-count').textContent = list.length ? String(list.length) : '';
    const key = this.filter + '|' + list.length + '|' + (list[0]?.path || '');
    if (key === this.lastKey) return;
    this.lastKey = key;
    const box = $('#clips');
    if (!all.length) {
      box.innerHTML = `<div class="clips-empty"><b>Aucun clip trouvé</b>
        <p>Ludyssey regarde dans les dossiers de la Xbox Game Bar, de NVIDIA, d'AMD, de Medal et d'Outplayed. Si tu ranges tes clips ailleurs, ajoute le dossier : ils seront classés par jeu automatiquement.</p>
        <button class="btn-play" id="clips-add">Ajouter un dossier de clips</button></div>`;
      $('#clips-add').onclick = () => this.addDir();
      return;
    }
    const src = this.data.sources.map(s => `${esc(s.app)} · ${s.count}`).join('<i></i>');
    const parts = [`<p class="clips-src">Trouvés dans : ${src}. Clic pour regarder, clic droit pour ouvrir le dossier.</p>`];
    box.innerHTML = parts.join('');
    let i = 0;
    for (const [label, items] of this.periods(list)) {
      const sec = document.createElement('section');
      sec.className = 'clip-sec';
      sec.innerHTML = `<h3>${esc(label)}<span>${items.length}</span></h3><div class="clip-grid"></div>`;
      const grid = $('.clip-grid', sec);
      for (const c of items) { const t = this.tile(c, !this.filter); if (i < 24) { t.classList.add('in'); t.style.setProperty('--d', i * 25 + 'ms'); } i++; grid.append(t); }
      box.append(sec);
    }
  },

  async addDir() {
    const d = await api.addClipDir();
    if (!d) return;
    toast('Dossier ajouté, recherche des clips…');
    await this.load(true);
  },

  init() {
    $('#btn-clipdir').onclick = () => this.addDir();
    $('#btn-clips-refresh').onclick = async () => { toast('Recherche des clips…', 1500); await this.load(true); toast(`${this.data.clips.length} clips trouvés`); };
  },
};
