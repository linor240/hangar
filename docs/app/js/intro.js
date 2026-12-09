// Ouverture : animation Motion (carte du ciel, comète, logo, nom) pendant le scan, puis le logo
// rejoint sa place dans le rail et l'interface se met en place. Au tout premier lancement : bienvenue en trois étapes.
const wait = (ms) => new Promise(r => setTimeout(r, ms));

const Intro = {
  async boot(ready) {
    const reduce = localStorage.getItem('hangar.reduceMotion') === '1';
    document.body.classList.toggle('reduce-motion', reduce);
    const boot = $('#boot');
    const anim = reduce ? (Motion.build(boot), boot.classList.add('play', 'marked', 'worded'), Promise.resolve()) : Motion.play(boot);
    // On attend le premier scan (12 s au plus) : l'écran de bienvenue a besoin des vrais chiffres
    await Promise.race([Promise.all([ready, anim]), wait(12000)]);
    const mark = $('#boot-mark'), brand = $('.brand');
    const a = mark.getBoundingClientRect(), b = brand.getBoundingClientRect();
    const welcome = (H.settings && !H.settings.welcomed) || new URLSearchParams(location.hash.slice(1)).has('welcome');
    if (!reduce && !welcome) {
      mark.animate([{ transform: 'none' },
        { transform: `translate(${b.left + b.width / 2 - (a.left + a.width / 2)}px, ${b.top + b.height / 2 - (a.top + a.height / 2)}px) scale(${b.width / a.width})` }],
      { duration: 800, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards' });
    }
    boot.classList.add('out', welcome ? 'to-welcome' : 'to-app');
    await wait(reduce ? 0 : welcome ? 450 : 480);
    if (welcome) return this.welcome(() => this.reveal(boot));
    this.reveal(boot);
  },

  reveal(boot) {
    document.body.classList.add('booted');
    document.body.classList.remove('booting');
    setTimeout(() => boot?.remove(), 700);
    setTimeout(() => { document.body.classList.remove('booted'); App.navInd(); }, 1600);
  },

  // ---------- Premier lancement ----------
  step: 0,
  async welcome(done) {
    const w = $('#welcome');
    w.hidden = false;
    this.done = done;
    this.choice = { autostart: true, gameMode: false };
    requestAnimationFrame(() => w.classList.add('open'));
    this.show(0);
  },

  show(n) {
    this.step = n;
    const card = $('#wel-card');
    const dots = `<div class="wel-dots">${[0, 1, 2].map(i => `<i class="${i === n ? 'on' : i < n ? 'done' : ''}"></i>`).join('')}</div>`;
    const pages = [() => this.pageScan(), () => this.pageClips(), () => this.pageSetup()];
    card.classList.remove('turn'); void card.offsetWidth; card.classList.add('turn');
    card.innerHTML = pages[n]() + dots;
    $$('[data-next]', card).forEach(b => b.onclick = () => this.show(n + 1));
    $('#wel-go')?.addEventListener('click', () => this.finish());
    $('#wel-adddir')?.addEventListener('click', async () => { await Clips.addDir(); this.show(1); });
    $$('.wel-toggle input', card).forEach(i => i.onchange = () => { this.choice[i.name] = i.checked; });
    if (n === 0) this.animateScan();
    if (n === 1) $$('.wel-clips .clip', card).forEach(t => Clips.observe(t));
  },

  pageScan() {
    const src = Object.entries(H.sources || {}).filter(([k]) => k !== 'custom');
    const n = (k) => H.games.filter(g => g.source === k && !g.hidden).length;
    const lines = src.map(([k, s], i) => `<li style="--d:${300 + i * 260}ms" class="${s.status === 'ok' ? 'ok' : 'no'}">
        <span class="ck">${s.status === 'ok' ? '<svg class="ic"><use href="#i-check"/></svg>' : ''}</span>
        <b>${esc(s.name || SOURCE_META[k]?.label || k)}</b>
        <em>${s.status === 'ok' ? (n(k) ? `${n(k)} jeu${n(k) > 1 ? 'x' : ''}` : 'aucun jeu') : 'pas installé'}</em></li>`).join('');
    const games = visible().filter(g => !g.tool);
    const hours = Math.round(games.reduce((s, g) => s + Math.max(totalFor(g.id), g.playtime || 0), 0) / 3600);
    this.scanTotals = { games: games.length, hours, delay: 300 + src.length * 260 };
    return `<div class="wel-mark"><svg viewBox="0 0 96 96"><use href="#logo"/></svg></div>
      <h1>Bienvenue dans Ludyssey</h1>
      <p class="lead">Tous tes jeux, de tous tes launchers, au même endroit. Ludyssey vient de regarder ce qui est installé sur ce PC.</p>
      <ul class="wel-scan">${lines}</ul>
      <div class="wel-total" style="--d:${this.scanTotals.delay}ms"><b data-count="${games.length}">0</b> jeux trouvés<i></i><b data-count="${hours}">0</b> h de jeu au compteur</div>
      <div class="wel-actions"><button class="btn-play" data-next>Continuer</button></div>`;
  },
  // Les chiffres défilent jusqu'au vrai total
  animateScan() {
    setTimeout(() => {
      for (const b of $$('.wel-total b[data-count]')) {
        const to = Number(b.dataset.count), t0 = performance.now();
        const tick = (t) => { const k = Math.min(1, (t - t0) / 900); b.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))).toLocaleString('fr-FR'); if (k < 1) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      }
    }, this.scanTotals.delay + 150);
  },

  pageClips() {
    const c = Clips.data.clips;
    const byGame = new Set(c.map(x => Clips.groupKey(x))).size;
    const head = c.length
      ? `<h1>${c.length} clips retrouvés</h1><p class="lead">Rangés par jeu, sur ${byGame} jeu${byGame > 1 ? 'x' : ''}. Ludyssey les a trouvés dans : ${Clips.data.sources.map(s => esc(s.app)).join(', ')}. Ils sont dans l'onglet Clips et dans la fiche de chaque jeu.</p>`
      : `<h1>Tes clips, rangés par jeu</h1><p class="lead">Ludyssey cherche les vidéos de la Xbox Game Bar, de NVIDIA, d'AMD, de Medal et d'Outplayed. Il n'en a pas trouvé : si tu ranges tes clips ailleurs, indique le dossier.</p>`;
    const wrap = document.createElement('div');
    wrap.className = 'wel-clips';
    c.slice(0, 3).forEach(x => wrap.append(Clips.tile(x)));
    return `${head}${c.length ? wrap.outerHTML : ''}
      <div class="wel-actions"><button class="btn-text" id="wel-adddir">Ajouter un dossier</button><button class="btn-play" data-next>Continuer</button></div>`;
  },

  pageSetup() {
    const hk = (H.settings?.hotkey || '').replace('Space', 'Espace');
    const t = (name, title, sub) => `<label class="wel-toggle"><input type="checkbox" name="${name}" ${this.choice[name] ? 'checked' : ''}><span><b>${title}</b><small>${sub}</small></span></label>`;
    return `<h1>Deux réglages, et c'est parti</h1>
      <p class="lead">Tu pourras tout changer plus tard dans les réglages.</p>
      ${t('autostart', 'Démarrer Ludyssey avec Windows', 'Discret, dans la barre des tâches. C\'est ce qui permet de compter ton temps de jeu même quand tu lances un jeu depuis Steam.')}
      ${t('gameMode', 'Mode jeu', 'Pendant une partie : plan d\'alimentation performances, et les applis de ton choix fermées. Tout revient comme avant après.')}
      ${hk ? `<p class="wel-tip"><kbd>${esc(hk)}</kbd> ouvre le lancement rapide depuis n'importe où dans Windows.</p>` : ''}
      <div class="wel-actions"><button class="btn-play" id="wel-go">C'est parti</button></div>`;
  },

  async finish() {
    const c = this.choice;
    try {
      const r = await api.saveSettings({ welcomed: true, autostart: c.autostart, gameMode: { ...(H.settings.gameMode || {}), enabled: c.gameMode } });
      H.settings = r.settings;
    } catch {}
    const w = $('#welcome');
    w.classList.remove('open');
    w.classList.add('closing');
    this.done?.();
    setTimeout(() => { w.hidden = true; w.classList.remove('closing'); }, 700);
  },
};
