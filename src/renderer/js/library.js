// Collection : tous les jeux, de face, rangés sur des étagères, avec filtres et recherche.
const Library = {
  state: 'all',
  source: null,
  sort: 'recent',
  query: '',
  showHidden: false,
  lastKey: '',

  list() {
    const q = this.query.trim().toLowerCase();
    let list = H.games.filter(g => this.showHidden || !g.hidden);
    if (this.state === 'installed') list = list.filter(g => g.installed);
    if (this.state === 'library') list = list.filter(g => !g.installed);
    if (this.state === 'favorites') list = list.filter(g => g.favorite);
    if (this.source) list = list.filter(g => g.source === this.source);
    if (q) list = list.filter(g => g.title.toLowerCase().includes(q));
    const az = (a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' });
    const times = timeById(0);
    if (this.sort === 'az') list.sort(az);
    else if (this.sort === 'size') list.sort((a, b) => (b.size || 0) - (a.size || 0) || az(a, b));
    else if (this.sort === 'time') list.sort((a, b) => ((times.get(b.id) || 0) + (b.playtime || 0)) - ((times.get(a.id) || 0) + (a.playtime || 0)) || az(a, b));
    else list.sort((a, b) => (isRunning(b.id) - isRunning(a.id)) || (b.installed - a.installed) || (b.lastPlayed || 0) - (a.lastPlayed || 0) || az(a, b));
    return list;
  },

  renderChips() {
    const base = H.games.filter(g => this.showHidden || !g.hidden);
    $$('#chips-state button').forEach(b => b.classList.toggle('on', b.dataset.state === this.state));
    const box = $('#chips-source');
    box.innerHTML = '';
    for (const [key, meta] of Object.entries(SOURCE_META)) {
      const n = base.filter(g => g.source === key).length;
      const st = H.sources[key];
      if (key === 'custom' && !n) continue;
      const b = document.createElement('button');
      b.className = (this.source === key ? 'on ' : '') + (!st || st.status === 'absent' ? 'off' : '');
      b.title = !st || st.status === 'absent' ? `${meta.label} n'est pas installé sur ce PC` : '';
      b.innerHTML = `${meta.label}<span class="n">${n || ''}</span>`;
      b.onclick = () => { this.source = this.source === key ? null : key; this.render(); };
      box.append(b);
    }
    $('#btn-hidden').classList.toggle('on', this.showHidden);
  },

  card(g, cw) {
    const c = document.createElement('div');
    c.className = 'card' + (g.installed ? '' : ' not-installed') + (g.hidden ? ' hidden-game' : '');
    c.tabIndex = 0;
    c.dataset.id = g.id;
    c.title = g.title;
    const col = Pal.known(g);
    if (col) c.style.setProperty('--sc', col);
    else Pal.get(g).then(x => x && c.style.setProperty('--sc', x));
    c.innerHTML = `<div class="mbox"><div class="side"></div><div class="front${g.art?.coverFit === 'portrait' ? ' portrait' : ''}"></div></div>`;
    const front = $('.front', c);
    artImg(front, [...coverSrcs(g), g.art?.hero, g.art?.header], () => {
      const gen = document.createElement('div');
      gen.className = 'cover-gen';
      gen.innerHTML = `<b>${esc(g.title)}</b>`;
      front.append(gen);
      const icon = g.art?.icon ? Promise.resolve(img(g.art.icon)) : api.icon(g.art?.exe || null);
      icon.then(src => { if (src) { const i = new Image(); i.onerror = () => i.remove(); i.src = src; gen.prepend(i); } });
    });
    if (g.favorite) c.insertAdjacentHTML('beforeend', '<span class="fav"><svg class="ic"><use href="#i-star"/></svg></span>');
    if (isRunning(g.id)) c.insertAdjacentHTML('beforeend', '<span class="live-tag">EN PARTIE</span>');
    // Un clic sort le jeu sur l'étagère ; double-clic : jouer
    c.onclick = () => { Home.select(g.id); App.go('home'); };
    c.ondblclick = () => launch(g.id);
    c.onkeydown = (e) => { if (e.key === 'Enter') launch(g.id); };
    c.oncontextmenu = (e) => { e.preventDefault(); openMenu(g, e.clientX, e.clientY); };
    return c;
  },

  tag(g) {
    const t = totalFor(g.id);
    const sub = !g.installed ? 'à installer' : t ? fmtDur(t, true) : g.playtime ? fmtDur(g.playtime, true) + ' sur Steam' : SOURCE_META[g.source].label;
    return `<div class="tag"><b>${esc(g.title)}</b>${esc(sub)}</div>`;
  },

  render() {
    this.renderChips();
    const list = this.list();
    $('#grid').classList.toggle('searching', !!this.query.trim());
    $('#lib-count').textContent = list.length ? String(list.length) : '';
    const wrap = $('#grid');
    const W = wrap.clientWidth - 36;
    const gap = 28;
    const cols = Math.max(2, Math.floor((W + gap) / (150 + gap)));
    const cw = Math.min(190, (W - gap * (cols - 1)) / cols);
    const key = list.map(g => g.id).join() + '|' + cols;
    const animate = key !== this.lastKey;
    this.lastKey = key;
    const racks = [];
    for (let i = 0; i < list.length; i += cols) {
      const chunk = list.slice(i, i + cols);
      const rack = document.createElement('div');
      rack.className = 'rack' + (animate && racks.length < 4 ? ' in' : '');
      rack.style.setProperty('--cw', cw + 'px');
      rack.style.setProperty('--gap', gap + 'px');
      const row = document.createElement('div');
      row.className = 'rack-row';
      row.style.minHeight = cw * 1.5 + 'px';
      chunk.forEach((g, j) => { const c = this.card(g, cw); c.style.setProperty('--d', (racks.length * 60 + j * 35) + 'ms'); row.append(c); });
      rack.append(row);
      rack.insertAdjacentHTML('beforeend', `<div class="rack-plank"></div><div class="rack-tags">${chunk.map(g => this.tag(g)).join('')}</div>`);
      racks.push(rack);
    }
    wrap.replaceChildren(...racks);
    const empty = $('#lib-empty');
    empty.hidden = list.length > 0;
    empty.textContent = H.games.length ? 'Aucun jeu ne correspond.' : 'Recherche de tes jeux…';
  },

  init() {
    $$('#chips-state button').forEach(b => b.onclick = () => { this.state = b.dataset.state; this.render(); });
    $('#sort').onchange = (e) => { this.sort = e.target.value; this.render(); };
    $('#btn-hidden').onclick = () => { this.showHidden = !this.showHidden; this.render(); };
    $('#btn-refresh').onclick = async () => { toast('Scan en cours…', 1500); await refresh(); toast(`${H.games.length} jeux trouvés`); };
  },
};
