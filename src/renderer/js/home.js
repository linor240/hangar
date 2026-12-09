// L'étagère : la boîte du jeu sorti, ses infos, le ticket de la semaine,
// et toute la collection rangée par la tranche en bas de l'écran.
const hash32 = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

const Home = {
  shownId: null,
  shelfKey: '',
  firstShelf: true,
  firstTicket: true,
  scroll: { x: 0, tx: 0, running: false },

  sortKey: localStorage.getItem('hangar.shelfSort') || 'ready',
  SORTS: [['ready', 'Prêts à jouer'], ['source', 'Launcher'], ['time', 'Temps de jeu'], ['size', 'Taille'], ['az', 'A – Z']],
  rawQ: '',

  hours(g) { return Math.max(totalFor(g.id), g.playtime || 0); },

  // Les rayons : la collection découpée selon le tri choisi
  groups() {
    const pool = visible().filter(g => !g.tool);
    const az = (a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' });
    const recent = (a, b) => (isRunning(b.id) - isRunning(a.id)) || (b.lastPlayed || 0) - (a.lastPlayed || 0) || az(a, b);
    const bucket = (list, rules, by) => rules.map(([label, test]) => ({ label, games: list.filter(test).sort(by) }));
    const k = this.sortKey;
    let out;
    if (k === 'source') {
      out = Object.keys(SOURCE_META).map(s => ({ label: SOURCE_META[s].label,
        games: pool.filter(g => g.source === s).sort((a, b) => (b.installed - a.installed) || this.hours(b) - this.hours(a) || az(a, b)) }));
    } else if (k === 'time') {
      const H1 = 3600, t = (g) => this.hours(g);
      out = bucket(pool, [
        ['Plus de 100 h', g => t(g) >= 100 * H1], ['10 à 100 h', g => t(g) >= 10 * H1 && t(g) < 100 * H1],
        ['1 à 10 h', g => t(g) >= H1 && t(g) < 10 * H1], ['Moins d\'une heure', g => t(g) > 0 && t(g) < H1], ['Jamais lancé', g => !t(g)],
      ], (a, b) => t(b) - t(a) || az(a, b));
    } else if (k === 'size') {
      const G = 1024 ** 3;
      out = bucket(pool, [
        ['50 Go et plus', g => g.installed && g.size >= 50 * G], ['10 à 50 Go', g => g.installed && g.size >= 10 * G && g.size < 50 * G],
        ['Moins de 10 Go', g => g.installed && g.size > 0 && g.size < 10 * G], ['Taille inconnue', g => g.installed && !g.size], ['Pas installés', g => !g.installed],
      ], (a, b) => (b.size || 0) - (a.size || 0) || az(a, b));
    } else if (k === 'az') {
      const first = (g) => { const ch = norm(g.title).replace(/^(the|le|la|les)\s+/, '')[0] || '#'; return /[a-z]/.test(ch) ? ch.toUpperCase() : '0–9'; };
      const map = new Map();
      for (const g of pool.slice().sort(az)) { const l = first(g); if (!map.has(l)) map.set(l, []); map.get(l).push(g); }
      out = [...map].sort((a, b) => (a[0] === '0–9') - (b[0] === '0–9') || a[0].localeCompare(b[0])).map(([label, games]) => ({ label, games }));
    } else {
      out = [{ label: 'Installés', games: pool.filter(g => g.installed).sort(recent) },
        { label: 'Dans tes bibliothèques', games: pool.filter(g => !g.installed).sort((a, b) => (b.favorite - a.favorite) || recent(a, b)) }];
    }
    return out.filter(gr => gr.games.length);
  },

  shelfGames() {
    const all = this.groups().flatMap(gr => gr.games);
    return { all };
  },

  setSort(k) {
    if (k === this.sortKey) return;
    this.sortKey = k;
    localStorage.setItem('hangar.shelfSort', k);
    this.renderSort();
    this.renderShelf(true);
  },
  renderSort() {
    $('#shelf-sort').innerHTML = this.SORTS.map(([k, l]) => `<button data-sort="${k}" class="${k === this.sortKey ? 'on' : ''}">${l}</button>`).join('');
    $$('#shelf-sort button').forEach(b => b.onclick = () => this.setSort(b.dataset.sort));
  },
  pickFeatured() {
    const live = H.running.map(r => game(r.id)).find(g => g && !g.hidden);
    if (live && !this.userPicked) return live;
    const chosen = game(H.featured);
    if (chosen && !chosen.hidden) return chosen;
    return live || this.shelfGames().all[0] || null;
  },

  select(id, user = true) {
    if (!game(id)) return;
    this.userPicked = user;
    H.featured = id;
    this.render();
  },

  step(d) {
    const all = this.shelfGames().all;
    const i = all.findIndex(g => g.id === this.shownId);
    const next = all[Math.max(0, Math.min(all.length - 1, i + d))];
    if (next) this.select(next.id);
  },

  // ---------- La scène ----------
  renderStage() {
    const g = this.pickFeatured();
    $('#stage').style.visibility = g ? 'visible' : 'hidden';
    if (!g) return;
    const changed = this.shownId !== g.id;
    if (changed) {
      const all = this.shelfGames().all;
      const dir = Math.sign(all.findIndex(x => x.id === g.id) - all.findIndex(x => x.id === this.shownId)) || 1;
      this.shownId = g.id;
      Box.show(g, dir);
      Light.set(g);
      this.renderTitle(g);
    } else Box.show(g);

    const live = H.running.find(r => r.id === g.id);
    const label = SOURCE_META[g.source].label;
    $('#info-kicker').innerHTML = [
      `<span>${esc(label)}</span>`,
      `<span>${g.installed ? 'Installé' : 'À installer'}</span>`,
      live ? `<span class="live">En partie · ${fmtDur(now() - live.start)}</span>` : '',
    ].filter(Boolean).join('');
    $('#info-blurb').innerHTML = this.blurb(g, live);
    const play = $('#info-play');
    play.className = 'btn-play' + (live ? ' live' : g.installed ? '' : ' install');
    $('.lbl', play).textContent = live ? 'En cours' : g.installed ? 'Jouer' : 'Installer';
    play.onclick = () => this.play(g);
    $('#info-sheet').onclick = () => openSheet(g.id);
    const fav = $('#info-fav');
    fav.classList.toggle('on', !!g.favorite);
    fav.title = g.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris';
    fav.onclick = () => { fav.classList.remove('pop'); void fav.offsetWidth; fav.classList.add('pop'); toggleList('favorites', g); };
    $('#info-spec').innerHTML = [
      g.size ? fmtSize(g.size) : '',
      g.installPath && g.installed ? 'Disque ' + g.installPath.slice(0, 1).toUpperCase() : '',
      g.lastPlayed ? 'Dernière partie ' + fmtAgo(g.lastPlayed) : '',
    ].filter(Boolean).map(s => `<span>${esc(s)}</span>`).join('');

    if (changed) {
      // Les infos arrivent en cascade, juste après la boîte
      ['#info-kicker', '#info-blurb', '.actions', '#info-spec'].forEach((s, i) => {
        const el = $(s, $('#info'));
        el.classList.remove('reveal'); void el.offsetWidth;
        el.style.setProperty('--d', `${200 + i * 70}ms`);
        el.classList.add('reveal');
      });
    }
  },

  blurb(g, live) {
    const label = SOURCE_META[g.source].label;
    const total = totalFor(g.id);
    const week = timeById(periodStart(7)).get(g.id) || 0;
    if (live) return `En partie depuis <b>${fmtDur(now() - live.start)}</b>. Hangar compte pour toi, joue tranquille.`;
    if (!g.installed) {
      return `Dans ta bibliothèque ${esc(label)}, pas sur ce PC.${g.playtime ? ` <b>${fmtDur(g.playtime, true)}</b> au compteur.` : ''} Hangar ouvre ${esc(label)} pour l'installer.`;
    }
    if (week) return `Cette semaine : <b>${fmtDur(week)}</b>. Au total <b>${fmtDur(total)}</b> depuis que Hangar compte, dernière partie ${fmtAgo(g.lastPlayed)}.`;
    if (total) return `<b>${fmtDur(total)}</b> depuis que Hangar compte. Dernière partie ${fmtAgo(g.lastPlayed)}.`;
    if (g.playtime) return `<b>${fmtDur(g.playtime, true)}</b> au compteur de Steam. Pas encore lancé depuis Hangar.`;
    return 'Installé, prêt à partir. Jamais lancé depuis Hangar : c\'est le moment.';
  },

  // Titre en grandes capitales, découpé en lignes qui montent derrière un masque
  renderTitle(g, animate = true) {
    const t = $('#info-title');
    const len = g.title.length;
    const k = Math.min(1, Math.max(.62, (innerWidth - 640) / 800));
    const base = len <= 9 ? 92 : len <= 13 ? 80 : len <= 18 ? 68 : len <= 26 ? 56 : 46;
    t.style.setProperty('--ts', Math.round(base * k) + 'px');
    t.innerHTML = g.title.split(/\s+/).map(w => `<span class="w">${esc(w)} </span>`).join('');
    const id = g.id;
    const split = () => {
      if (this.shownId !== id) return;
      const lines = [];
      let top = null;
      for (const w of $$('.w', t)) {
        if (w.offsetTop !== top) { lines.push([]); top = w.offsetTop; }
        lines[lines.length - 1].push(w.textContent);
      }
      t.innerHTML = lines.map((l, i) => `<span class="ln"><span${animate ? ` class="rise" style="--d:${120 + i * 80}ms"` : ''}>${esc(l.join('').trim())}</span></span>`).join('');
    };
    document.fonts.ready.then(split);
  },

  play(g) {
    if (isRunning(g.id)) return launch(g.id);
    if (g.installed) {
      Box.launch();
      const p = $('#info-play');
      p.classList.remove('launching'); void p.offsetWidth; p.classList.add('launching');
      setTimeout(() => p.classList.remove('launching'), 2600);
    }
    launch(g.id);
  },

  // ---------- L'étagère ----------
  spine(g, i) {
    const el = document.createElement('div');
    el.className = 'spine' + (g.installed ? '' : ' blister');
    el.tabIndex = 0;
    el.dataset.id = g.id;
    el.title = g.title;
    // En mode « Taille », l'épaisseur du livre suit la place qu'il prend sur le disque
    const gb = (g.size || 0) / 1024 ** 3;
    const w = this.sortKey === 'size' && gb ? Math.round(40 + Math.min(44, Math.sqrt(gb) * 5)) : 54;
    el.style.setProperty('--w', w + 'px');
    const paint = (col) => { if (!col) return; const b = bookColor(col); el.style.setProperty('--bc', b.bg); el.style.setProperty('--gc', b.glow); el.classList.toggle('ink-dark', b.dark); };
    const c = Pal.known(g);
    if (c) paint(c); else Pal.get(g).then(paint);
    el.innerHTML = `<i class="band t"></i><div class="name">${esc(g.title.replace(/[®™©]/g, ''))}</div><i class="band b"></i>${g.installed ? '' : '<svg class="ic dl"><use href="#i-down"/></svg>'}`;
    el.onclick = () => this.select(g.id);
    el.ondblclick = () => launch(g.id);
    el.onkeydown = (e) => { if (e.key === 'Enter') { e.stopPropagation(); this.select(g.id); launch(g.id); } };
    el.onfocus = () => { if (document.body.classList.contains('pad')) this.select(g.id); };
    el.oncontextmenu = (e) => { e.preventDefault(); openMenu(g, e.clientX, e.clientY); };
    if (this.firstShelf) { el.classList.add('drop'); el.style.setProperty('--d', Math.min(i * 22, 700) + 'ms'); el.addEventListener('animationend', () => el.classList.remove('drop'), { once: true }); }
    return el;
  },

  divider(gr, i) {
    const d = document.createElement('div');
    d.className = 'divider' + (gr.label.length <= 3 ? ' short' : '');
    d.innerHTML = `<b>${esc(gr.label)}</b><small>${gr.games.length}</small>`;
    if (this.firstShelf) { d.classList.add('drop'); d.style.setProperty('--d', Math.min(i * 22, 700) + 'ms'); }
    return d;
  },

  // Même taille de titre pour tous les livres ; on ne réduit que si ça déborde vraiment
  fitSpines() {
    for (const el of $$('.spine', $('#shelf'))) {
      const name = $('.name', el);
      let fs = 15;
      el.style.setProperty('--fs', fs + 'px');
      for (let i = 0; i < 7 && (name.scrollHeight > name.clientHeight + 1 || name.scrollWidth > name.clientWidth + 1); i++) {
        fs -= 1;
        el.style.setProperty('--fs', fs + 'px');
      }
    }
  },

  renderShelf(resort = false) {
    const groups = this.groups();
    const key = this.sortKey + ':' + groups.map(gr => gr.label + '=' + gr.games.map(g => g.id).join()).join('|');
    const row = $('#shelf');
    const sc = $('#shelf-scroll');
    if (key !== this.shelfKey) {
      this.shelfKey = key;
      // FLIP : on retient où était chaque livre pour le faire glisser à sa nouvelle place
      const before = new Map();
      if (resort) for (const el of $$('.spine', row)) before.set(el.dataset.id, el.getBoundingClientRect().left);
      const kids = [];
      let i = 0;
      for (const gr of groups) {
        kids.push(this.divider(gr, i));
        for (const g of gr.games) kids.push(this.spine(g, ++i));
      }
      const add = document.createElement('button');
      add.className = 'add-slot';
      add.innerHTML = '<svg class="ic"><use href="#i-plus"/></svg><span>Ajouter un jeu</span>';
      add.onclick = () => $('#btn-add').click();
      row.replaceChildren(...kids, add);
      this.firstShelf = false;
      this.fitSpines();
      if (resort) {
        sc.scrollLeft = 0; this.scroll.x = this.scroll.tx = 0;
        let n = 0;
        for (const el of row.children) {
          const id = el.dataset.id;
          const x0 = id && before.get(id);
          const r = el.getBoundingClientRect();
          if (x0 != null && x0 !== false && r.left < innerWidth + 200) {
            const dx = Math.max(-1600, Math.min(1600, x0 - r.left));
            el.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 750, delay: Math.min(n++ * 12, 300), easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
          } else if (r.left < innerWidth + 200) {
            el.animate([{ opacity: 0, transform: 'translateY(-30px)' }, { opacity: 1, transform: 'none' }], { duration: 650, delay: 200 + Math.min(n++ * 12, 300), easing: 'cubic-bezier(.34,1.45,.64,1)', fill: 'backwards' });
          }
        }
      }
      if (this.rawQ) this.search(this.rawQ, false);
    }
    for (const el of $$('.spine', row)) {
      const on = el.dataset.id === this.shownId;
      el.classList.toggle('out', on);
      const live = isRunning(el.dataset.id);
      const led = $('.led', el);
      if (live && !led) el.insertAdjacentHTML('beforeend', '<i class="led"></i>');
      if (!live && led) led.remove();
      if (on && !resort && !this.rawQ) this.reveal(el);
    }
  },

  // ---------- Recherche : les livres trouvés s'allument ----------
  match(g, q) {
    const t = norm(g.title);
    if (t.includes(q)) return true;
    const initials = t.split(/[^a-z0-9]+/).filter(Boolean).map(w => /^\d+$/.test(w) ? w : w[0]).join('');
    return initials.startsWith(q.replace(/\s+/g, ''));
  },
  search(raw, scroll = true) {
    this.rawQ = raw;
    const q = norm(raw).trim();
    const row = $('#shelf');
    row.classList.toggle('searching', !!q);
    this.hits = [];
    for (const el of $$('.spine', row)) {
      const hit = !!q && this.match(game(el.dataset.id), q);
      el.classList.toggle('hit', hit);
      if (hit) this.hits.push(el);
    }
    for (const d of $$('.divider', row)) {
      let n = d.nextElementSibling, any = false;
      while (n && n.classList.contains('spine')) { if (n.classList.contains('hit')) { any = true; break; } n = n.nextElementSibling; }
      d.classList.toggle('hit', any);
    }
    if (scroll && this.hits[0]) this.scrollTo(this.hits[0].offsetLeft - $('#shelf-scroll').clientWidth * .3);
    $('#search').closest('.search').classList.toggle('none', !!q && !this.hits.length);
  },
  // Entrée : sort le premier livre trouvé ; une deuxième fois, le lance
  enterSearch() {
    const el = this.hits?.[0];
    if (!el) return;
    if (this.shownId === el.dataset.id) return this.play(game(el.dataset.id));
    this.select(el.dataset.id);
  },
  // Fait défiler l'étagère pour garder la tranche sortie bien visible
  reveal(el) {
    const sc = $('#shelf-scroll');
    const pad = 120;
    const l = el.offsetLeft, r = l + el.offsetWidth;
    if (l - pad < sc.scrollLeft) this.scrollTo(l - pad);
    else if (r + pad > sc.scrollLeft + sc.clientWidth) this.scrollTo(r + pad - sc.clientWidth);
  },
  scrollTo(x) {
    const sc = $('#shelf-scroll');
    const s = this.scroll;
    s.tx = Math.max(0, Math.min(sc.scrollWidth - sc.clientWidth, x));
    if (s.running) return;
    s.running = true;
    s.x = sc.scrollLeft;
    const step = () => {
      s.x += (s.tx - s.x) * .14;
      if (Math.abs(s.tx - s.x) < .5) s.x = s.tx;
      sc.scrollLeft = s.x;
      if (s.x !== s.tx) requestAnimationFrame(step); else s.running = false;
    };
    requestAnimationFrame(step);
  },

  // ---------- Ticket de la semaine ----------
  renderTicket() {
    const t = $('#ticket');
    const from = periodStart(7);
    const by = [...timeById(from)].filter(([id]) => game(id)).sort((a, b) => b[1] - a[1]);
    const total = by.reduce((s, [, v]) => s + v, 0);
    const days = perDay(7);
    const max = Math.max(...days.map(d => d.sec), 1);
    const range = `${fmtDate(from)} → ${fmtDate(now())}`;
    const epic = (Mail.feeds.epic || []).find(e => !e.upcoming);
    const left = epic ? Math.ceil((Date.parse(epic.end) - Date.now()) / 86400000) : 0;
    const hm = (s) => { const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return `${h} h ${String(m).padStart(2, '0')}`; };
    t.innerHTML = `<h3>Ta semaine</h3><div class="when">${esc(range)}</div>
      ${total ? by.slice(0, 5).map(([id, s]) => `<div class="l" data-id="${esc(id)}"><span>${esc(game(id).title)}</span><span>${fmtDur(s)}</span></div>`).join('')
        : '<div class="empty-note">Rien encore. Le ticket se remplit tout seul quand tu joues, quel que soit le launcher.</div>'}
      <div class="tot"><span>TOTAL</span><span>${hm(total)}</span></div>
      <div class="bars">${days.map(d => `<i style="height:${Math.max(2, d.sec / max * 26)}px" title="${esc(fmtDate(d.day, { weekday: 'long' }))} · ${fmtDur(d.sec)}"></i>`).join('')}</div>
      ${epic ? `<button class="free" data-url="${esc(epic.url)}"><small>Offert sur Epic · ${left <= 1 ? 'dernier jour' : `encore ${left} jours`}</small><b>${esc(epic.title)}</b>${epic.price ? `<s>${esc(epic.price)}</s> → 0 €` : ''}</button>` : ''}`;
    $$('.l', t).forEach(l => l.onclick = () => this.select(l.dataset.id));
    const free = $('.free', t);
    if (free) free.onclick = () => api.openUrl(free.dataset.url);
    if (this.firstTicket && H.games.length) { this.firstTicket = false; t.classList.add('print'); }
  },

  init() {
    Box.initTilt();
    const sc = $('#shelf-scroll');
    // Molette verticale → défilement horizontal, avec inertie
    sc.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      e.preventDefault();
      this.scrollTo((this.scroll.running ? this.scroll.tx : sc.scrollLeft) + e.deltaY * 1.4);
    }, { passive: false });
    this.renderSort();
  },

  // Taille des jeux installés que le launcher ne donne pas : Hangar mesure le dossier
  sizes: {},
  measureSizes() {
    for (const g of H.games) {
      if (!g.installed || g.size) continue;
      if (this.sizes[g.id]) { g.size = this.sizes[g.id]; continue; }
      if (this.sizes[g.id] === 0) continue;
      this.sizes[g.id] = 0;
      api.measure(g.id).then(s => { if (s) { this.sizes[g.id] = s; g.size = s; this.render(); } });
    }
  },

  render() {
    this.measureSizes();
    this.renderStage();
    this.renderShelf();
    this.renderTicket();
  },
};
