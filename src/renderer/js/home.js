// L'étagère : la boîte du jeu sorti, ses infos, le ticket de la semaine,
// et toute la collection rangée par la tranche en bas de l'écran.
const hash32 = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

const Home = {
  shownId: null,
  shelfKey: '',
  firstShelf: true,
  firstTicket: true,
  scroll: { x: 0, tx: 0, running: false },

  shelfGames() {
    const pool = visible().filter(g => !g.tool);
    const az = (a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' });
    const installed = pool.filter(g => g.installed).sort((a, b) => (isRunning(b.id) - isRunning(a.id)) || (b.lastPlayed || 0) - (a.lastPlayed || 0) || az(a, b));
    const library = pool.filter(g => !g.installed).sort((a, b) => (b.favorite - a.favorite) || (b.lastPlayed || 0) - (a.lastPlayed || 0) || az(a, b));
    return { installed, library, all: installed.concat(library) };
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
  spine(g, i, blister) {
    const h = hash32(g.id);
    const el = document.createElement('div');
    el.className = 'spine' + (blister ? ' blister' : '');
    el.tabIndex = 0;
    el.dataset.id = g.id;
    el.title = g.title;
    const w = 50 + (h % 5) * 4;
    const hp = [86, 90, 82, 94, 88][(h >>> 3) % 5];
    el.style.setProperty('--w', w + 'px');
    el.style.setProperty('--h', hp + '%');
    const c = Pal.known(g);
    if (c) el.style.background = spineBg(c);
    else Pal.get(g).then(x => x && (el.style.background = spineBg(x)));
    el.innerHTML = `<div class="art"></div><div class="name">${esc(g.title.replace(/[®™©]/g, ''))}</div><div class="src">${esc(SOURCE_META[g.source].label.split(' ')[0].toUpperCase())}</div>`;
    const art = g.art?.coverFit === 'portrait' ? [g.art?.hero, g.art?.cover] : [g.art?.cover, g.art?.hero, g.art?.header];
    firstLoading(art).then(src => { if (src) { const a = $('.art', el); a.style.backgroundImage = `url("${src}")`; a.classList.add('ok'); } });
    el.onclick = () => this.select(g.id);
    el.ondblclick = () => launch(g.id);
    el.onkeydown = (e) => { if (e.key === 'Enter') { e.stopPropagation(); this.select(g.id); launch(g.id); } };
    el.onfocus = () => { if (document.body.classList.contains('pad')) this.select(g.id); };
    el.oncontextmenu = (e) => { e.preventDefault(); openMenu(g, e.clientX, e.clientY); };
    if (this.firstShelf) { el.classList.add('drop'); el.style.setProperty('--d', Math.min(i * 22, 700) + 'ms'); el.addEventListener('animationend', () => el.classList.remove('drop'), { once: true }); }
    return el;
  },

  // Taille du titre sur la tranche : il doit tenir dans la hauteur disponible
  fitSpines() {
    const H0 = $('#shelf-scroll').clientHeight;
    for (const el of $$('.spine', $('#shelf'))) {
      const name = $('.name', el);
      const avail = H0 * parseFloat(el.style.getPropertyValue('--h')) / 100 * .76 - 40;
      const n = name.textContent.length;
      const w = parseFloat(el.style.getPropertyValue('--w'));
      let fs = Math.max(9, Math.min(w * .36, avail / (n * .6 + .6)));
      el.style.setProperty('--fs', fs.toFixed(1) + 'px');
      // Mesure réelle : on réduit tant que le nom déborde de la tranche
      for (let i = 0; i < 8 && fs > 9 && name.scrollHeight > name.clientHeight + 1; i++) {
        fs = Math.max(9, fs * Math.min(.94, name.clientHeight / name.scrollHeight));
        el.style.setProperty('--fs', fs.toFixed(1) + 'px');
      }
    }
  },

  renderShelf() {
    const { installed, library } = this.shelfGames();
    const key = installed.map(g => g.id).join() + '|' + library.map(g => g.id).join();
    const row = $('#shelf');
    if (key !== this.shelfKey) {
      this.shelfKey = key;
      const kids = installed.map((g, i) => this.spine(g, i, false));
      const end = document.createElement('div'); end.className = 'bookend';
      const lib = library.map((g, i) => this.spine(g, i + installed.length, true));
      const add = document.createElement('button');
      add.className = 'add-slot';
      add.innerHTML = '<svg class="ic"><use href="#i-plus"/></svg><span>Ajouter un jeu</span>';
      add.onclick = () => $('#btn-add').click();
      row.replaceChildren(...kids, ...(lib.length ? [end, ...lib] : []), add);
      this.firstShelf = false;
      this.fitSpines();
      // Plaques gravées sur la planche, au début de chaque rangée
      const plates = [];
      if (kids.length) plates.push([kids[0], `Installés · ${kids.length}`]);
      if (lib.length) plates.push([lib[0], `Dans tes bibliothèques · ${lib.length}`]);
      $('#plates').innerHTML = plates.map(([el, t]) => `<span class="plate" style="left:${el.offsetLeft}px">${esc(t)}</span>`).join('');
    }
    for (const el of $$('.spine', row)) {
      const on = el.dataset.id === this.shownId;
      el.classList.toggle('out', on);
      const live = isRunning(el.dataset.id);
      const led = $('.led', el);
      if (live && !led) el.insertAdjacentHTML('beforeend', '<i class="led"></i>');
      if (!live && led) led.remove();
      if (on) this.reveal(el);
    }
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
    sc.addEventListener('scroll', () => { $('#plates').style.transform = `translateX(${-sc.scrollLeft}px)`; });
  },

  render() {
    this.renderStage();
    this.renderShelf();
    this.renderTicket();
  },
};
