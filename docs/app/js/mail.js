// Courrier : jeux offerts sur Epic, promos de la liste de souhaits Steam, actus des jeux installés.
const Mail = {
  feeds: { epic: null, news: null, deals: null },

  async load() {
    if (this.loading) return;
    this.loading = true;
    const [epic, news, deals] = await Promise.all([
      api.epicFree().catch(() => null),
      api.news().catch(() => null),
      api.wishlist().catch(() => null),
    ]);
    this.feeds = { epic, news, deals };
    this.loading = false;
    this.render();
    if (H.view === 'home') Home.renderTicket();
  },

  // Pastille : il y a un jeu offert ou une promo à voir
  badge() {
    const { epic, deals } = this.feeds;
    const seen = localStorage.getItem('hangar.mailSeen') || '';
    const sig = [(epic || []).filter(e => !e.upcoming).map(e => e.title).join(), (deals?.items || []).map(d => d.title).join()].join('|');
    $('#mail-badge').hidden = !sig.replace('|', '') || sig === seen;
    this.sig = sig;
  },

  render() {
    const { epic, news, deals } = this.feeds;
    const box = $('#epic');
    if (!epic) box.innerHTML = '<div class="panel-note">Impossible de joindre Epic pour l\'instant.</div>';
    else {
      const t = Date.now();
      box.innerHTML = epic.map(e => {
        const left = Math.ceil((Date.parse(e.upcoming ? e.start : e.end) - t) / 86400000);
        const when = e.upcoming ? `À partir du ${new Date(e.start).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}` : left <= 1 ? 'Dernier jour' : `Encore ${left} jours`;
        return `<button class="epic-card${e.upcoming ? ' upcoming' : ''}" data-url="${esc(e.url)}">
          <div class="img" ${e.image ? `style="background-image:url('${esc(e.image)}')"` : ''}>${e.mystery ? '?' : ''}</div>
          <div><div class="t">${esc(e.title)}</div><div class="d">${when}${e.price && !e.upcoming ? ` · <s>${esc(e.price)}</s>` : ''}</div></div>
        </button>`;
      }).join('') || '<div class="panel-note">Pas de jeu offert en ce moment.</div>';
      const cur = epic.filter(e => !e.upcoming).length;
      $('#epic-sub').textContent = cur ? `${cur} à récupérer` : '';
    }
    const nb = $('#news');
    if (!news || !news.length) nb.innerHTML = '<div class="panel-note">Pas d\'actus pour tes jeux Steam en ce moment.</div>';
    else {
      const titleOf = (appid) => H.games.find(g => g.appid === appid)?.title || '';
      const headerOf = (appid) => `https://shared.steamstatic.com/store_item_assets/steam/apps/${appid}/header.jpg`;
      const per = {};
      const picked = news.filter(n => (per[n.appid] = (per[n.appid] || 0) + 1) <= 2).slice(0, 8);
      nb.innerHTML = picked.map(n => `
        <button class="news-item" data-url="${esc(n.url)}">
          <div class="thumb" style="background-image:url('${esc(n.image || headerOf(n.appid))}'), url('${esc(headerOf(n.appid))}')"></div>
          <div><div class="game">${esc(titleOf(n.appid))} · ${fmtAgo(n.date)}</div><div class="nt">${esc(n.title)}</div></div>
        </button>`).join('');
    }
    const db = $('#deals');
    if (!deals) db.innerHTML = '<div class="panel-note">Liste de souhaits Steam introuvable.</div>';
    else if (deals.private) db.innerHTML = '<div class="panel-note">Ta liste de souhaits Steam est privée. Pour voir ses promos ici : Steam → Profil → Modifier le profil → Paramètres de confidentialité → « Détails du jeu » en Public.</div>';
    else if (!deals.items.length) db.innerHTML = '<div class="panel-note">Aucun jeu de ta liste de souhaits n\'est en promo. Ludyssey vérifie plusieurs fois par jour.</div>';
    else db.innerHTML = deals.items.slice(0, 8).map(d => `
      <button class="deal" data-url="${esc(d.url)}"><img src="${esc(d.image)}" alt=""><div><div class="t">${esc(d.title || 'Jeu Steam')}</div><div class="p"><s>${esc(d.initial)}</s> → <b>${esc(d.final)}</b></div></div><span class="pct">-${d.discount}%</span></button>`).join('');
    $$('[data-url]', $('#mail')).forEach(b => b.onclick = () => api.openUrl(b.dataset.url));
    this.badge();
  },

  open() {
    const d = $('#mail');
    d.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('open')));
    localStorage.setItem('hangar.mailSeen', this.sig || '');
    $('#mail-badge').hidden = true;
  },
  close() {
    const d = $('#mail');
    if (d.hidden) return;
    d.classList.remove('open');
    setTimeout(() => { if (!d.classList.contains('open')) d.hidden = true; }, 450);
  },
  isOpen() { return !$('#mail').hidden; },

  init() {
    $('#btn-mail').onclick = () => this.open();
    document.addEventListener('click', (e) => { if (e.target.closest('[data-close-mail]')) this.close(); });
  },
};
