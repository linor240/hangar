// Accueil : la liste des jeux prêts à jouer à gauche, le jeu sélectionné en grand
// avec ses vrais chiffres, un bandeau des jeux récents, et toute la collection en affiches.
const hash32 = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

const Home = {
  shownId: null,
  shelfKey: '',
  stripKey: '',
  readyKey: '',
  firstTicket: true,
  heroFlip: false,
  scroll: { x: 0, tx: 0, running: false },

  sortKey: localStorage.getItem('hangar.shelfSort') || 'ready',
  SORTS: [['ready', 'Installés'], ['source', 'Launcher'], ['time', 'Temps de jeu'], ['size', 'Taille'], ['az', 'A – Z']],
  rawQ: '',

  hours(g) { return Math.max(totalFor(g.id), g.playtime || 0); },
  pool() { return visible().filter(g => !g.tool); },
  recentSort(a, b) {
    return (isRunning(b.id) - isRunning(a.id)) || (b.lastPlayed || 0) - (a.lastPlayed || 0) || a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' });
  },

  // La collection découpée selon le tri choisi
  groups() {
    const pool = this.pool();
    const az = (a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' });
    const recent = (a, b) => this.recentSort(a, b);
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

  shelfGames() { return { all: this.groups().flatMap(gr => gr.games) }; },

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
    return live || this.pool().filter(g => g.installed).sort((a, b) => this.recentSort(a, b))[0] || this.shelfGames().all[0] || null;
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

  // Petite vignette carrée : icône du jeu, sinon la jaquette recadrée
  thumb(el, g) {
    const cover = g.art?.cover || g.art?.header || g.art?.hero;
    const set = (src) => { const i = new Image(); i.alt = ''; i.decoding = 'async'; i.onerror = () => i.remove(); i.src = src; el.replaceChildren(i); };
    if (cover) { set(img(cover)); return; }
    el.textContent = g.title.trim()[0] || '?';
    const icon = g.art?.icon ? Promise.resolve(img(g.art.icon)) : api.icon(g.art?.exe || null);
    icon.then(src => { if (src) set(src); });
  },

  status(g) {
    const live = H.running.find(r => r.id === g.id);
    if (live) return `<span class="live">En partie · ${fmtDur(now() - live.start)}</span>`;
    if (!g.installed) return 'À installer';
    if (g.lastPlayed) return 'Joué ' + fmtAgo(g.lastPlayed);
    return 'Jamais lancé';
  },

  // ---------- Colonne de gauche : prêts à jouer ----------
  renderReady() {
    const pool = this.pool();
    const list = pool.filter(g => g.installed).sort((a, b) => this.recentSort(a, b));
    // Sous les jeux installés : ceux des bibliothèques où tu as le plus joué
    const more = pool.filter(g => !g.installed).sort((a, b) => this.hours(b) - this.hours(a) || this.recentSort(a, b)).slice(0, 12);
    $('#ready-n').textContent = list.length || '';
    const box = $('#ready');
    const key = list.concat(more).map(g => g.id + (isRunning(g.id) ? '*' : '')).join();
    if (key !== this.readyKey) {
      this.readyKey = key;
      const item = (g, i) => {
        const b = document.createElement('button');
        b.className = 'item' + (g.installed ? '' : ' off');
        b.dataset.id = g.id;
        b.style.setProperty('--d', Math.min(i * 30, 400) + 'ms');
        b.innerHTML = `<span class="th"></span><span class="tx"><b>${esc(g.title)}</b><small></small></span>`;
        this.thumb($('.th', b), g);
        b.onclick = () => this.select(g.id);
        b.ondblclick = () => launch(g.id);
        b.oncontextmenu = (e) => { e.preventDefault(); openMenu(g, e.clientX, e.clientY); };
        return b;
      };
      const kids = list.map(item);
      if (!list.length) kids.push(Object.assign(document.createElement('p'), { className: 'empty-note', textContent: "Aucun jeu installé trouvé pour l'instant." }));
      if (more.length) {
        kids.push(Object.assign(document.createElement('h4'), { className: 'sub-h', textContent: 'Les plus joués, à installer' }));
        kids.push(...more.map((g, i) => item(g, list.length + i)));
      }
      box.replaceChildren(...kids);
    }
    for (const b of $$('.item', box)) {
      const g = game(b.dataset.id);
      b.classList.toggle('on', b.dataset.id === this.shownId);
      const h = this.hours(g);
      $('small', b).innerHTML = g.installed ? this.status(g) : `${esc(SOURCE_META[g.source].label)}${h ? ' · ' + fmtDur(h, true) : ''}`;
    }
  },

  // ---------- Le grand visuel ----------
  async setHeroArt(g) {
    const id = g.id;
    const src = await firstLoading(wideSrcs(g));
    if (this.shownId !== id) return;
    this.heroFlip = !this.heroFlip;
    const on = $(this.heroFlip ? '#hero-a' : '#hero-b'), off = $(this.heroFlip ? '#hero-b' : '#hero-a');
    on.style.backgroundImage = src ? `url("${src}")` : 'none';
    on.classList.toggle('portrait', !src || (g.art?.coverFit === 'portrait' && !g.art?.hero));
    on.classList.remove('on'); void on.offsetWidth;
    on.classList.add('on'); off.classList.remove('on');
  },

  async setLogo(g) {
    const wrap = $('#info-logo'), title = $('#info-title');
    wrap.replaceChildren(); title.hidden = false;
    const src = g.art?.logo ? await firstLoading([g.art.logo]) : null;
    if (!src || this.shownId !== g.id) return;
    const i = new Image(); i.alt = g.title; i.src = src;
    wrap.append(i); title.hidden = true;
  },

  renderStage() {
    const g = this.pickFeatured();
    $('#stage').classList.toggle('empty', !g);
    if (!g) return;
    const changed = this.shownId !== g.id;
    if (changed) {
      this.shownId = g.id;
      this.setHeroArt(g);
      this.setLogo(g);
      Light.set(g);
      const t = $('#info-title');
      const len = g.title.length;
      t.style.setProperty('--ts', (len <= 12 ? 58 : len <= 20 ? 48 : len <= 30 ? 40 : 34) + 'px');
      t.textContent = g.title;
    }

    const live = H.running.find(r => r.id === g.id);
    const label = SOURCE_META[g.source].label;
    $('#info-kicker').innerHTML = [
      `<span>${esc(label)}</span>`,
      live ? `<span class="live">En partie · ${fmtDur(now() - live.start)}</span>` : `<span>${g.installed ? 'Installé' : 'Pas sur ce PC'}</span>`,
      g.favorite ? '<span>Favori</span>' : '',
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

    // Les chiffres du jeu, tous réels
    const week = timeById(weekStart()).get(g.id) || 0;
    const total = totalFor(g.id);
    const facts = [
      ['Cette semaine', week ? fmtDur(week) : '—'],
      ['Au total', total ? fmtDur(total) : g.playtime ? fmtDur(g.playtime, true) : '—'],
      ['Dernière partie', g.lastPlayed ? fmtAgo(g.lastPlayed) : 'jamais'],
      ['Sur le disque', g.installed ? (g.size ? fmtSize(g.size) : 'mesure…') : '—'],
    ];
    const clips = Clips.forGame(g.id).length;
    if (clips) facts.push(['Clips', `${clips} vidéo${clips > 1 ? 's' : ''}`]);
    $('#info-spec').innerHTML = facts.map(([k, v]) => `<div${k === 'Clips' ? ' class="link" title="Voir les clips de ce jeu"' : ''}><small>${k}</small><b>${esc(v)}</b></div>`).join('');
    const cl = $('#info-spec .link');
    if (cl) cl.onclick = () => Clips.open(g.id);

    if (changed) {
      ['#info-kicker', '#info-logo', '#info-title', '#info-blurb', '.actions', '#info-spec'].forEach((s, i) => {
        const el = $(s, $('#stage'));
        el.classList.remove('reveal'); void el.offsetWidth;
        el.style.setProperty('--d', `${80 + i * 55}ms`);
        el.classList.add('reveal');
      });
    }
  },

  blurb(g, live) {
    const label = SOURCE_META[g.source].label;
    const total = totalFor(g.id);
    if (live) return `Partie en cours depuis ${fmtDur(now() - live.start)}. Ludyssey compte le temps pour toi.`;
    if (!g.installed) return `Dans ta bibliothèque ${esc(label)}, pas installé sur ce PC.${g.playtime ? ` ${fmtDur(g.playtime, true)} au compteur.` : ''} « Installer » ouvre ${esc(label)}.`;
    if (total) return `Lancé depuis ${esc(label)}. Ludyssey compte ${fmtDur(total)} de jeu, quel que soit le launcher.`;
    if (g.playtime) return `${fmtDur(g.playtime, true)} au compteur de Steam. Pas encore lancé depuis Ludyssey.`;
    return `Installé via ${esc(label)}. Jamais lancé depuis Ludyssey.`;
  },

  play(g) {
    if (isRunning(g.id)) return launch(g.id);
    if (g.installed) {
      const p = $('#info-play');
      p.classList.remove('launching'); void p.offsetWidth; p.classList.add('launching');
      setTimeout(() => p.classList.remove('launching'), 2600);
    }
    launch(g.id);
  },

  // ---------- Bandeau des récents, à droite du visuel ----------
  renderStrip() {
    const list = this.pool().filter(g => g.lastPlayed || isRunning(g.id)).sort((a, b) => this.recentSort(a, b)).slice(0, 10);
    const fill = list.length >= 4 ? list : list.concat(this.pool().filter(g => g.installed && !list.includes(g)).slice(0, 6 - list.length));
    const key = fill.map(g => g.id).join();
    const box = $('#strip');
    if (key !== this.stripKey) {
      this.stripKey = key;
      box.replaceChildren(...fill.map((g, i) => {
        const b = document.createElement('button');
        b.className = 'shot';
        b.dataset.id = g.id;
        b.title = g.title;
        b.style.setProperty('--d', 120 + i * 50 + 'ms');
        b.innerHTML = `<span class="im"></span><span class="nm">${esc(g.title)}</span>`;
        artImg($('.im', b), [g.art?.header, g.art?.hero, g.art?.cover], () => { $('.im', b).classList.add('gen'); });
        b.onclick = () => this.select(g.id);
        b.ondblclick = () => launch(g.id);
        b.oncontextmenu = (e) => { e.preventDefault(); openMenu(g, e.clientX, e.clientY); };
        return b;
      }));
    }
    for (const b of $$('.shot', box)) {
      b.classList.toggle('on', b.dataset.id === this.shownId);
      b.classList.toggle('is-live', isRunning(b.dataset.id));
    }
  },

  // ---------- La collection en affiches ----------
  sub(g) {
    const k = this.sortKey;
    if (k === 'size') return g.installed ? (g.size ? fmtSize(g.size) : 'Taille inconnue') : 'Pas installé';
    if (k === 'time') { const h = this.hours(g); return h ? fmtDur(h, true) : 'Jamais lancé'; }
    if (k === 'source') return g.installed ? 'Installé' : 'À installer';
    return SOURCE_META[g.source].label;
  },

  poster(g, i) {
    const el = document.createElement('div');
    el.className = 'poster' + (g.installed ? '' : ' off');
    el.tabIndex = 0;
    el.dataset.id = g.id;
    el.title = g.title;
    const paint = (col) => { if (!col) return; const b = bookColor(col); el.style.setProperty('--gc', b.glow); el.style.setProperty('--sc', col); };
    const c = Pal.known(g);
    if (c) paint(c); else Pal.get(g).then(paint);
    el.innerHTML = `<div class="cv${g.art?.coverFit === 'portrait' ? ' portrait' : ''}"></div><b>${esc(g.title)}</b><small>${esc(this.sub(g))}</small>`;
    const cv = $('.cv', el);
    // Pas de jaquette verticale : on recadre la grande image du jeu (celle de sa fiche), titre par-dessus
    const gen = () => { cv.classList.add('gen'); cv.insertAdjacentHTML('beforeend', `<span>${esc(g.title)}</span>`); };
    artImg(cv, coverSrcs(g), () => {
      const wide = [g.art?.hero, g.art?.header].filter(Boolean);
      if (!wide.length) return gen();
      cv.classList.add('wide');
      gen();
      artImg(cv, wide, () => cv.classList.remove('wide'));
    });
    if (g.favorite) cv.insertAdjacentHTML('beforeend', '<i class="fav"><svg class="ic"><use href="#i-star"/></svg></i>');
    el.onclick = () => this.select(g.id);
    el.ondblclick = () => launch(g.id);
    el.onkeydown = (e) => { if (e.key === 'Enter') { e.stopPropagation(); this.select(g.id); launch(g.id); } };
    el.onfocus = () => { if (document.body.classList.contains('pad')) this.select(g.id); };
    el.oncontextmenu = (e) => { e.preventDefault(); openMenu(g, e.clientX, e.clientY); };
    el.style.setProperty('--d', Math.min(i * 28, 500) + 'ms');
    return el;
  },

  renderShelf(resort = false) {
    const groups = this.groups();
    const key = this.sortKey + ':' + groups.map(gr => gr.label + '=' + gr.games.map(g => g.id + (g.size ? 's' : '')).join()).join('|');
    const row = $('#shelf');
    const sc = $('#shelf-scroll');
    $('#row-n').textContent = groups.reduce((n, gr) => n + gr.games.length, 0) || '';
    if (key !== this.shelfKey) {
      this.shelfKey = key;
      // FLIP : chaque affiche glisse de son ancienne place vers la nouvelle
      const before = new Map();
      if (resort) for (const el of $$('.poster', row)) before.set(el.dataset.id, el.getBoundingClientRect().left);
      let i = 0;
      const kids = groups.map(gr => {
        const grp = document.createElement('section');
        grp.className = 'grp';
        grp.innerHTML = `<h4>${esc(gr.label)}<span>${gr.games.length}</span></h4><div class="grp-list"></div>`;
        $('.grp-list', grp).append(...gr.games.map(g => this.poster(g, i++)));
        return grp;
      });
      const add = document.createElement('button');
      add.className = 'add-slot';
      add.innerHTML = '<svg class="ic"><use href="#i-plus"/></svg><span>Ajouter un jeu</span>';
      add.onclick = () => $('#btn-add').click();
      row.replaceChildren(...kids, add);
      if (resort) {
        sc.scrollLeft = 0; this.scroll.x = this.scroll.tx = 0;
        let n = 0;
        for (const el of $$('.poster, .grp h4', row)) {
          const r = el.getBoundingClientRect();
          if (r.left > innerWidth + 100) continue;
          const x0 = before.get(el.dataset.id);
          if (x0 != null) {
            const dx = Math.max(-1400, Math.min(1400, x0 - r.left));
            el.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 700, delay: Math.min(n++ * 14, 280), easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
          } else {
            el.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 550, delay: 120 + Math.min(n++ * 14, 280), easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
          }
        }
      } else row.classList.add('enter');
      if (this.rawQ) this.search(this.rawQ, false);
    }
    for (const el of $$('.poster', row)) {
      const on = el.dataset.id === this.shownId;
      el.classList.toggle('on', on);
      el.classList.toggle('is-live', isRunning(el.dataset.id));
      if (on && !resort && !this.rawQ && this.lastRevealed !== el.dataset.id) { this.lastRevealed = el.dataset.id; this.reveal(el); }
    }
  },

  // ---------- Recherche : les jeux trouvés s'allument, les autres s'effacent ----------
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
    $('#view-home').classList.toggle('searching', !!q);
    this.hits = [];
    for (const el of $$('.poster', row)) {
      const hit = !!q && this.match(game(el.dataset.id), q);
      el.classList.toggle('hit', hit);
      if (hit) this.hits.push(el);
    }
    for (const grp of $$('.grp', row)) grp.classList.toggle('hit', !!$('.poster.hit', grp));
    for (const el of $$('#ready .item, #strip .shot')) el.classList.toggle('hit', !!q && this.match(game(el.dataset.id), q));
    if (scroll && this.hits[0]) this.scrollTo(this.hits[0].offsetLeft - 40);
    $('#search').closest('.search').classList.toggle('none', !!q && !this.hits.length);
  },
  // Entrée : sélectionne le premier jeu trouvé ; une deuxième fois, le lance
  enterSearch() {
    const el = this.hits?.[0];
    if (!el) return;
    if (this.shownId === el.dataset.id) return this.play(game(el.dataset.id));
    this.select(el.dataset.id);
  },
  reveal(el) {
    const sc = $('#shelf-scroll');
    const pad = 60;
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

  // ---------- Cette semaine (bas de la colonne de gauche) ----------
  renderTicket() {
    const t = $('#ticket');
    const from = weekStart();
    const by = [...timeById(from)].filter(([id]) => game(id)).sort((a, b) => b[1] - a[1]);
    const total = by.reduce((s, [, v]) => s + v, 0);
    const days = perDay(7, from), today = startOfDay(now());
    const max = Math.max(...days.map(d => d.sec), 1);
    const epic = (Mail.feeds.epic || []).find(e => !e.upcoming);
    const left = epic ? Math.ceil((Date.parse(epic.end) - Date.now()) / 86400000) : 0;
    const wd = (ts) => fmtDate(ts, { weekday: 'narrow' });
    t.innerHTML = `<h3>Cette semaine</h3>
      <div class="tot">${total ? fmtDur(total) : '0 min'}</div>
      <div class="bars">${days.map(d => `<span class="${d.day === today ? 'today' : d.day > today ? 'later' : ''}" title="${esc(fmtDate(d.day, { weekday: 'long' }))} · ${fmtDur(d.sec)}"><i style="height:${Math.max(3, d.sec / max * 100)}%"></i><em>${esc(wd(d.day))}</em></span>`).join('')}</div>
      ${total ? by.slice(0, 3).map(([id, s]) => `<div class="l" data-id="${esc(id)}"><span>${esc(game(id).title)}</span><span>${fmtDur(s)}</span></div>`).join('')
        : '<div class="empty-note">Se remplit tout seul quand tu joues.</div>'}
      ${epic ? `<button class="free" data-url="${esc(epic.url)}"><small>Gratuit sur Epic · ${left <= 1 ? 'dernier jour' : `encore ${left} j`}</small><b>${esc(epic.title)}</b></button>` : ''}`;
    $$('.l', t).forEach(l => l.onclick = () => this.select(l.dataset.id));
    const free = $('.free', t);
    if (free) free.onclick = () => api.openUrl(free.dataset.url);
  },

  init() {
    const sc = $('#shelf-scroll');
    // Molette verticale → défilement horizontal, avec inertie
    sc.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      e.preventDefault();
      this.scrollTo((this.scroll.running ? this.scroll.tx : sc.scrollLeft) + e.deltaY * 1.4);
    }, { passive: false });
    $('#row-prev').onclick = () => this.scrollTo((this.scroll.running ? this.scroll.tx : sc.scrollLeft) - sc.clientWidth * .8);
    $('#row-next').onclick = () => this.scrollTo((this.scroll.running ? this.scroll.tx : sc.scrollLeft) + sc.clientWidth * .8);
    this.renderSort();
  },

  // Taille des jeux installés que le launcher ne donne pas : Ludyssey mesure le dossier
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
    this.renderReady();
    this.renderStrip();
    this.renderShelf();
    this.renderTicket();
  },
};
