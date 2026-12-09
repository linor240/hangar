// Accueil : héros du jeu à reprendre, étagère « Continuer », semaine, Epic gratuit, actus, promos.
const Home = {
  feeds: { epic: null, news: null, deals: null },

  pickFeatured() {
    const live = H.running.map(r => game(r.id)).find(Boolean);
    if (live) return live;
    const chosen = game(H.featured);
    if (chosen && !chosen.hidden) return chosen;
    const pool = visible().filter(g => !g.tool);
    return pool.filter(g => g.installed).sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0))[0]
      || pool.find(g => g.favorite) || pool[0] || null;
  },

  shelfGames() {
    const pool = visible().filter(g => !g.tool);
    const installed = pool.filter(g => g.installed).sort((a, b) => (isRunning(b.id) - isRunning(a.id)) || (b.lastPlayed || 0) - (a.lastPlayed || 0));
    // Puis les favoris et les jeux joués récemment mais désinstallés
    const others = pool.filter(g => !g.installed && (g.favorite || g.lastPlayed))
      .sort((a, b) => (b.favorite - a.favorite) || (b.lastPlayed || 0) - (a.lastPlayed || 0));
    return installed.concat(others).slice(0, 12);
  },

  renderHero() {
    const g = this.pickFeatured();
    const hero = $('#hero');
    hero.style.display = g ? '' : 'none';
    if (!g) return;
    if (this.heroId !== g.id) {
      this.heroId = g.id;
      setAccent(g);
      const el = $('.hero-img', hero);
      el.classList.add('fade');
      const bg = [g.art?.hero, g.art?.header, g.art?.cover].filter(Boolean).map(img);
      const probe = new Image();
      const apply = (src) => { el.style.backgroundImage = src ? `url("${src}")` : `radial-gradient(90% 120% at 75% 20%, ${g.color || SOURCE_META[g.source].color}, transparent 70%)`; el.classList.remove('fade'); };
      const next = () => { const s = bg.shift(); if (!s) return apply(null); probe.onload = () => apply(s); probe.onerror = next; probe.src = s; };
      next();
      const title = $('#hero-title');
      title.textContent = g.title;
      if (g.art?.logo) {
        const l = new Image();
        l.alt = g.title;
        l.onload = () => { if (this.heroId === g.id) title.replaceChildren(l); };
        l.src = img(g.art.logo);
      }
    }
    const live = H.running.find(r => r.id === g.id);
    const eb = $('#hero-eyebrow');
    eb.className = 'eyebrow' + (live ? ' live' : '');
    eb.textContent = live ? `En jeu · ${fmtDur(now() - live.start)}` : !g.installed ? 'Dans ta bibliothèque' : g.lastPlayed ? 'Reprendre' : 'Prêt à jouer';
    const total = totalFor(g.id);
    $('#hero-meta').innerHTML = [
      `<span><i class="dot" style="background:${SOURCE_META[g.source].color}"></i>${SOURCE_META[g.source].label}</span>`,
      total ? `<span><b>${fmtDur(total)}</b> avec Hangar</span>` : g.playtime ? `<span><b>${fmtDur(g.playtime, true)}</b> sur Steam</span>` : '',
      g.lastPlayed && !live ? `<span>Joué ${fmtAgo(g.lastPlayed)}</span>` : '',
      g.size ? `<span>${fmtSize(g.size)}</span>` : '',
    ].filter(Boolean).join('');
    const play = $('#hero-play');
    play.className = 'btn-play' + (live ? ' live' : g.installed ? '' : ' install');
    $('.lbl', play).textContent = live ? 'En cours' : g.installed ? 'Jouer' : 'Installer';
    play.onclick = () => launch(g.id);
    const fav = $('#hero-fav');
    fav.textContent = g.favorite ? '★' : '☆';
    fav.classList.toggle('on', g.favorite);
    fav.onclick = () => toggleList('favorites', g);
    $('#hero-info').onclick = () => openSheet(g.id);
  },

  renderShelf() {
    const list = this.shelfGames();
    const cur = this.pickFeatured()?.id;
    $('#shelf').replaceChildren(...list.map(g => {
      const t = document.createElement('div');
      t.className = 'tile' + (g.id === cur ? ' current' : '') + (isRunning(g.id) ? ' live' : '');
      t.tabIndex = 0;
      t.dataset.id = g.id;
      artImg(t, [g.art?.header, g.art?.hero, g.art?.cover], g, true);
      const total = totalFor(g.id);
      t.insertAdjacentHTML('beforeend', `<div class="tile-meta"><b>${esc(g.title)}</b><span>${total ? fmtDur(total, true) : g.lastPlayed ? fmtAgo(g.lastPlayed) : ''}</span></div>`);
      t.onclick = () => { H.featured = g.id; this.render(); $('#main').scrollTo({ top: 0 }); };
      t.ondblclick = () => launch(g.id);
      t.onkeydown = (e) => { if (e.key === 'Enter') launch(g.id); };
      t.oncontextmenu = (e) => { e.preventDefault(); openMenu(g, e.clientX, e.clientY); };
      return t;
    }));
  },

  renderWeek() {
    const days = perDay(7);
    const total = days.reduce((s, d) => s + d.sec, 0);
    const top = [...timeById(periodStart(7))].sort((a, b) => b[1] - a[1])[0];
    const box = $('#week');
    if (!total) {
      box.innerHTML = `<div class="week-total">0<small>h</small></div>
        <div class="week-sub">Hangar compte ton temps de jeu sur <b>tous</b> tes launchers. Lance une partie : ta semaine se remplit toute seule.</div>
        <div class="chart mini-chart"></div>`;
    } else {
      const h = Math.floor(total / 3600), m = Math.round((total % 3600) / 60);
      box.innerHTML = `<div class="week-total">${h}<small>h</small> ${String(m).padStart(2, '0')}<small>min</small></div>
        <div class="week-sub">${top && game(top[0]) ? `Jeu n°1 : <b>${esc(game(top[0]).title)}</b> · ${fmtDur(top[1])}` : ''}</div>
        <div class="chart mini-chart"></div>`;
    }
    const wd = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
    barChart($('.mini-chart', box), days.map(d => ({ ...d, axis: wd[new Date(d.day * 1000).getDay()] })), {
      height: 90, fmtLabel: (d) => fmtDate(d.day, { weekday: 'long', day: 'numeric', month: 'short' }),
    });
  },

  async loadFeeds() {
    if (this.loading) return;
    this.loading = true;
    const [epic, news, deals] = await Promise.all([
      api.epicFree().catch(() => null),
      api.news().catch(() => null),
      api.wishlist().catch(() => null),
    ]);
    this.feeds = { epic, news, deals };
    this.loading = false;
    this.renderFeeds();
  },

  renderFeeds() {
    const { epic, news, deals } = this.feeds;
    // Epic
    const box = $('#epic');
    if (!epic) box.innerHTML = '<div class="panel-note">Impossible de joindre Epic pour l\'instant.</div>';
    else {
      const t = Date.now();
      box.innerHTML = epic.map(e => {
        const left = Math.ceil((Date.parse(e.upcoming ? e.start : e.end) - t) / 86400000);
        const when = e.upcoming ? `À partir du ${new Date(e.start).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}` : left <= 1 ? 'Dernier jour !' : `Encore ${left} jours`;
        return `<button class="epic-card${e.upcoming ? ' upcoming' : ''}${e.mystery ? ' mystery' : ''}" data-url="${esc(e.url)}">
          <span class="tag">${e.upcoming ? 'Bientôt' : 'Gratuit'}</span>
          <div class="img" ${e.image ? `style="background-image:url('${esc(e.image)}')"` : ''}>${e.mystery ? '?' : ''}</div>
          <div class="body"><div class="t">${esc(e.title)}</div><div class="d">${when}${e.price && !e.upcoming ? ` · <s>${esc(e.price)}</s>` : ''}</div></div>
        </button>`;
      }).join('') || '<div class="panel-note">Pas de jeu gratuit en ce moment.</div>';
      const cur = epic.filter(e => !e.upcoming).length;
      $('#epic-sub').textContent = cur ? `${cur} à récupérer maintenant` : '';
    }
    // Actus
    const nb = $('#news');
    if (!news || !news.length) nb.innerHTML = '<div class="panel-note">Pas d\'actus pour tes jeux Steam en ce moment.</div>';
    else {
      const titleOf = (appid) => H.games.find(g => g.appid === appid)?.title || '';
      const headerOf = (appid) => `https://shared.steamstatic.com/store_item_assets/steam/apps/${appid}/header.jpg`;
      const per = {};
      const picked = news.filter(n => (per[n.appid] = (per[n.appid] || 0) + 1) <= 2).slice(0, 6);
      nb.innerHTML = picked.map(n => `
        <button class="news-item" data-url="${esc(n.url)}">
          <div class="thumb" style="background-image:url('${esc(n.image || headerOf(n.appid))}'), url('${esc(headerOf(n.appid))}')"></div>
          <div><div class="game">${esc(titleOf(n.appid))} · ${fmtAgo(n.date)}</div><div class="title">${esc(n.title)}</div><div class="ex">${esc(n.excerpt)}</div></div>
        </button>`).join('');
    }
    // Promos
    const db = $('#deals');
    if (!deals) db.innerHTML = '<div class="panel-note">Liste de souhaits Steam introuvable.</div>';
    else if (deals.private) db.innerHTML = '<div class="panel-note">Ta liste de souhaits Steam est privée. Pour voir ses promos ici : Steam → Profil → Modifier le profil → Paramètres de confidentialité → « Détails du jeu » en Public.</div>';
    else if (!deals.items.length) db.innerHTML = '<div class="panel-note">Aucun jeu de ta liste de souhaits n\'est en promo pour l\'instant. Hangar vérifie plusieurs fois par jour.</div>';
    else db.innerHTML = deals.items.slice(0, 6).map(d => `
      <button class="deal" data-url="${esc(d.url)}"><img src="${esc(d.image)}" alt=""><div><div class="t">${esc(d.title || 'Jeu Steam')}</div><div class="p"><s>${esc(d.initial)}</s> → <b>${esc(d.final)}</b></div></div><span class="pct">-${d.discount}%</span></button>`).join('');
    $$('[data-url]', $('#view-home')).forEach(b => b.onclick = () => api.openUrl(b.dataset.url));
  },

  render() {
    this.renderHero();
    this.renderShelf();
    this.renderWeek();
  },
};
