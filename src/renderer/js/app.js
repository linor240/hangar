// Démarrage, navigation, raccourcis clavier, mises à jour, état « en jeu ».
const VIEWS = ['home', 'library', 'clips', 'stats', 'storage'];

const App = {
  go(view) {
    if (!VIEWS.includes(view)) return;
    if (H.view !== view) { Stats.animKey = ''; Library.lastKey = ''; }
    H.view = view;
    document.body.classList.remove(...VIEWS.map(v => 'view-' + v));
    document.body.classList.add('view-' + view);
    $$('.nav [data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    this.navInd();
    $$('.view').forEach(v => { v.classList.toggle('active', v.id === 'view-' + view); if (v.id !== 'view-home') v.scrollTop = 0; });
    this.render();
  },

  // Repère qui glisse le long du rail jusqu'à l'onglet actif
  navInd() {
    const b = $('.nav button.active'), ind = $('#nav-ind');
    if (!b || !ind) return;
    ind.style.height = b.offsetHeight + 'px';
    ind.style.transform = `translateY(${b.offsetTop}px)`;
  },

  cycle(d) { this.go(VIEWS[(VIEWS.indexOf(H.view) + d + VIEWS.length) % VIEWS.length]); },

  render() {
    if (H.view === 'home') Home.render();
    if (H.view === 'library') Library.render();
    if (H.view === 'stats') Stats.render();
    if (H.view === 'clips') Clips.render();
    if (H.view === 'storage') Storage.render();
    this.renderRunning();
  },

  renderRunning() {
    const pill = $('#running-pill');
    const r = H.running[0];
    const g = r && game(r.id);
    pill.hidden = !g;
    if (g) pill.textContent = `${g.title} · ${fmtDur(now() - r.start)}`;
  },

  hotkeyHint() {
    const k = H.settings.hotkey;
    $('#hotkey-hint').textContent = k ? k.replace('Space', 'Espace') : 'Ctrl+F';
    $('#hotkey-hint').title = k ? 'Lancement rapide, depuis n\'importe où dans Windows' : '';
  },

  async toggleCouch() {
    const full = await api.fullscreen();
    document.body.classList.toggle('couch', !!full);
  },

  // ---------- Mises à jour (bouton du rail) ----------
  upd: { state: 'idle', current: '' },
  renderUpdate() {
    const u = this.upd;
    const b = $('#btn-update');
    b.className = 'update ' + u.state;
    $('.u-label', b).textContent = { available: 'Mettre à jour', downloading: `${u.percent || 0} %`, ready: 'Redémarrer' }[u.state] || '';
    b.title = {
      available: `Ludyssey ${u.version} est disponible — clique pour télécharger`,
      ready: `Ludyssey ${u.version} est prêt — clique pour redémarrer`,
      error: u.error,
      uptodate: `Ludyssey ${u.current} est à jour`,
    }[u.state] || `Ludyssey ${u.current} — vérifier les mises à jour`;
  },
  async checkUpdate(silent) {
    this.upd.state = 'checking'; this.renderUpdate();
    Object.assign(this.upd, await api.checkUpdate());
    if (silent && this.upd.state === 'error') this.upd.state = 'idle';
    if (silent && this.upd.state === 'uptodate') this.upd.state = 'idle';
    this.renderUpdate();
    if (this.upd.state === 'available' && silent) toast(`Ludyssey ${this.upd.version} est disponible — bouton « Mettre à jour » en bas à gauche`, 5000);
  },

  init() {
    Library.init();
    Stats.init();
    Settings.init();
    Pad.init();
    Home.init();
    Mail.init();
    Clips.init();

    $$('.nav [data-view]').forEach(b => b.onclick = () => this.go(b.dataset.view));
    $('#btn-couch').onclick = () => this.toggleCouch();
    $('#btn-add').onclick = async () => {
      const ids = await api.addCustom();
      if (ids.length) { await refresh(); this.go('library'); openSheet(ids[0]); toast(ids.length > 1 ? `${ids.length} jeux ajoutés` : 'Jeu ajouté', 3000); }
    };
    $('#btn-update').onclick = async () => {
      const u = this.upd;
      if (u.state === 'available') {
        u.state = 'downloading'; u.percent = 0; this.renderUpdate();
        try { await api.downloadUpdate(); } catch (e) { u.state = 'error'; u.error = String(e.message || e); this.renderUpdate(); }
      } else if (u.state === 'ready') { toast('Installation, Ludyssey redémarre…'); api.installUpdate(); }
      else if (!['checking', 'downloading', 'dev'].includes(u.state)) this.checkUpdate(false);
    };
    api.onUpdateStatus((s) => { Object.assign(this.upd, s); this.renderUpdate(); });

    const search = $('#search');
    // Sur l'accueil, la recherche allume les jeux trouvés ; ailleurs elle filtre la bibliothèque
    search.oninput = () => {
      Library.query = search.value;
      Home.search(search.value);
      if (H.view === 'home') return;
      if (search.value && H.view !== 'library') this.go('library');
      else Library.render();
    };
    search.onkeydown = (e) => {
      if (e.key === 'Enter' && H.view === 'home') { Home.enterSearch(); return; }
      if (e.key === 'Enter') { const first = Library.list()[0]; if (first) launch(first.id); }
      if (e.key === 'ArrowDown') { e.preventDefault(); if (H.view !== 'library') this.go('library'); $('#grid .card')?.focus(); }
    };

    document.addEventListener('click', (e) => { if (!$('#menu').contains(e.target)) closeMenu(); });
    window.addEventListener('blur', closeMenu);
    window.addEventListener('resize', () => { clearTimeout(this.rt); this.rt = setTimeout(() => { this.render(); }, 150); });
    document.addEventListener('keydown', (e) => {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
      if (e.key === 'Escape') {
        if (!$('#menu').hidden) return closeMenu();
        if (!$('#sheet').hidden) return closeSheet();
        if (Mail.isOpen()) return Mail.close();
        if (document.activeElement === search && search.value) { search.value = ''; search.oninput(); return; }
        search.blur();
      }
      if ((e.ctrlKey && e.key.toLowerCase() === 'f') || (e.ctrlKey && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) { e.preventDefault(); search.focus(); search.select(); }
      if (e.key === 'F5') { e.preventDefault(); $('#btn-refresh').click(); }
      if (e.key === 'F11') { e.preventDefault(); this.toggleCouch(); }
      if (!typing && !e.ctrlKey && !e.altKey && ['1', '2', '3', '4', '5'].includes(e.key)) this.go(VIEWS[Number(e.key) - 1]);
      // Sur l'accueil : flèches pour changer de jeu, Entrée pour jouer
      const free = !typing && $('#sheet').hidden && !Mail.isOpen() && $('#menu').hidden && !$('#settings').open;
      if (free && H.view === 'home' && !document.body.classList.contains('pad')) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); Home.step(e.key === 'ArrowRight' ? 1 : -1); }
        if (e.key === 'Enter' && (document.activeElement === document.body || document.activeElement?.classList.contains('poster'))) { const g = game(Home.shownId); if (g) Home.play(g); }
      }
    });

    api.onRunning((list) => { H.running = list; H.emit(); });
    api.onStatsChanged(async () => { const st = await api.stats(); H.sessions = st.sessions; H.running = st.running; H.emit(); });
    api.onToast((m) => toast(m, 4000));
    api.onFullscreen((f) => document.body.classList.toggle('couch', f));
    H.on(() => { this.render(); this.hotkeyHint(); });

    // Le temps « en jeu » avance tout seul
    setInterval(() => { if (H.running.length) H.emit(); }, 30000);

    api.version().then(v => { this.upd.current = v; this.renderUpdate(); this.checkUpdate(true); });

    // Pour les captures de test : #view=stats, #sheet=<id>
    const hash = new URLSearchParams(location.hash.slice(1));
    // Le dernier scan (gardé en cache) s'affiche tout de suite ; le vrai scan suit en arrière-plan
    const ready = refresh(false);
    Intro.boot(ready);
    ready.then(() => {
      if (H.games.length) setTimeout(() => refresh(true).then(() => Clips.load(true)), 400);
      Clips.load();
      if (hash.get('view')) this.go(hash.get('view'));
      if (hash.get('sheet')) openSheet(hash.get('sheet'));
      if (hash.get('period')) { Stats.period = Number(hash.get('period')); Stats.render(); }
      if (hash.get('couch')) { document.body.classList.add('couch', 'pad'); setTimeout(() => $('#shelf .poster.on')?.focus(), 400); }
      if (hash.get('game')) Home.select(hash.get('game'));
      if (hash.get('mail')) setTimeout(() => Mail.open(), 1500);
      if (hash.get('settings')) { Settings.open(); Settings.tab(hash.get('settings')); }
      Mail.load();
      if (hash.get('scroll')) setTimeout(() => { $('#main').style.scrollBehavior = 'auto'; $('#main').scrollTop = Number(hash.get('scroll')); }, 2500);
    });
    // Les flux de l'accueil se rafraîchissent toutes les heures
    setInterval(() => Mail.load(), 3600 * 1000);
  },
};

document.body.classList.add('view-home');
App.init();
document.fonts.ready.then(() => App.navInd());
