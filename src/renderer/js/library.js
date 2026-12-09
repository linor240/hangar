// Bibliothèque : grille de jaquettes, filtres en pastilles, recherche.
const Library = {
  state: 'all',
  source: null,
  sort: 'recent',
  query: '',
  showHidden: false,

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
      b.innerHTML = `<i class="dot" style="background:${meta.color}"></i>${meta.label}<span class="n">${n || ''}</span>`;
      b.onclick = () => { this.source = this.source === key ? null : key; this.render(); };
      box.append(b);
    }
    $('#btn-hidden').classList.toggle('on', this.showHidden);
  },

  render() {
    this.renderChips();
    const list = this.list();
    $('#lib-count').textContent = list.length ? `· ${list.length}` : '';
    $('#grid').replaceChildren(...list.map(g => {
      const c = document.createElement('div');
      c.className = 'card' + (g.installed ? '' : ' not-installed') + (g.hidden ? ' hidden-game' : '');
      c.tabIndex = 0;
      c.dataset.id = g.id;
      c.title = g.title;
      const cover = coverNode(g);
      if (g.favorite) cover.insertAdjacentHTML('beforeend', '<span class="fav">★</span>');
      if (isRunning(g.id)) cover.insertAdjacentHTML('beforeend', '<span class="live-tag">EN JEU</span>');
      const fab = document.createElement('button');
      fab.className = 'play-fab';
      fab.tabIndex = -1;
      fab.title = g.installed ? 'Jouer' : 'Installer';
      fab.onclick = (e) => { e.stopPropagation(); launch(g.id); };
      cover.append(fab);
      c.append(cover);
      const t = totalFor(g.id);
      c.insertAdjacentHTML('beforeend', `<div class="name">${esc(g.title)}</div>
        <div class="sub"><i class="dot" style="background:${SOURCE_META[g.source].color}"></i>${SOURCE_META[g.source].label}${g.installed ? (t ? ' · ' + fmtDur(t, true) : '') : ' · à installer'}</div>`);
      c.onclick = () => openSheet(g.id);
      c.onkeydown = (e) => { if (e.key === 'Enter') launch(g.id); };
      c.oncontextmenu = (e) => { e.preventDefault(); openMenu(g, e.clientX, e.clientY); };
      return c;
    }));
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
