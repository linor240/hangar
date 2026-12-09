// Récap : temps de jeu unifié (tous launchers), par jour, par jeu, records.
const Stats = {
  period: 7,

  render() {
    $$('#chips-period button').forEach(b => b.classList.toggle('on', Number(b.dataset.period) === this.period));
    const box = $('#stats');
    const from = periodStart(this.period);
    const sess = sessionsSince(from);
    const byGame = [...timeById(from)].sort((a, b) => b[1] - a[1]);
    const total = byGame.reduce((s, [, v]) => s + v, 0);
    const steamTop = visible().filter(g => g.playtime > 0).sort((a, b) => b.playtime - a.playtime).slice(0, 6);

    if (!total) {
      box.innerHTML = `<div class="panel stats-empty">
          <div class="big">Ton récap se remplit tout seul</div>
          <div class="muted">Hangar compte le temps passé sur chaque jeu, qu'il soit lancé depuis Hangar, Steam, Riot ou Epic.<br>Joue une partie et reviens ici.</div>
        </div>${steamTop.length ? this.steamBlock(steamTop) : ''}`;
      this.bind(box);
      return;
    }

    // Jour record et plus longue session
    const days = this.period <= 30 ? perDay(this.period) : this.perMonth();
    const best = perDay(Math.min(this.period, 365)).reduce((a, b) => (b.sec > a.sec ? b : a), { sec: 0 });
    const longest = sess.reduce((a, b) => (b.end - b.start > (a ? a.end - a.start : 0) ? b : a), null);
    const activeDays = perDay(Math.min(this.period, 365)).filter(d => d.sec > 0).length;
    const top = game(byGame[0][0]);
    const label = { 7: 'cette semaine', 30: 'ces 30 jours', 365: 'ces 12 mois' }[this.period];

    box.innerHTML = `
      <div class="tiles">
        <div class="stat"><div class="k">Temps de jeu</div><div class="v">${fmtDur(total)}</div><div class="s">${label} · ${activeDays} jour${activeDays > 1 ? 's' : ''} actif${activeDays > 1 ? 's' : ''}</div></div>
        <div class="stat"><div class="k">Jeu n°1</div><div class="v" style="font-size:26px;line-height:1.5">${esc(top?.title || '—')}</div><div class="s">${fmtDur(byGame[0][1])} · ${Math.round(byGame[0][1] / total * 100)} % de ton temps</div></div>
        <div class="stat"><div class="k">Sessions</div><div class="v">${sess.length}</div><div class="s">${sess.length ? 'en moyenne ' + fmtDur(total / sess.length) : ''}</div></div>
        <div class="stat"><div class="k">Record</div><div class="v">${longest ? fmtDur(longest.end - longest.start) : '—'}</div><div class="s">${longest ? `d'affilée sur ${esc(game(longest.id)?.title || '?')}` : ''}${best.sec ? ` · meilleure journée : ${fmtDate(best.day, { weekday: 'long', day: 'numeric', month: 'short' })}` : ''}</div></div>
      </div>
      <div class="stats-grid">
        <div class="panel"><div class="section-head"><h2>${this.period <= 30 ? 'Par jour' : 'Par mois'}</h2></div><div class="chart" id="chart-days"></div></div>
        <div class="panel"><div class="section-head"><h2>Tes jeux</h2></div><div class="toplist">${byGame.slice(0, 7).map(([id, sec]) => {
          const g = game(id);
          return `<button class="top-row" data-id="${esc(id)}">${g?.art?.cover ? `<img src="${esc(img(g.art.cover))}" alt="">` : '<div class="ph"></div>'}
            <div style="min-width:0"><div class="t">${esc(g?.title || 'Jeu supprimé')}</div><div class="track"><div class="fill" style="width:${(sec / byGame[0][1]) * 100}%"></div></div></div>
            <span class="v">${fmtDur(sec)}</span></button>`;
        }).join('')}</div></div>
      </div>
      ${steamTop.length ? this.steamBlock(steamTop) : ''}`;

    const wd = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
    barChart($('#chart-days'), days.map(d => ({
      ...d,
      axis: this.period === 7 ? wd[new Date(d.day * 1000).getDay()] : this.period === 30 ? String(new Date(d.day * 1000).getDate()) : fmtDate(d.day, { month: 'short' }),
    })), {
      labelEvery: this.period === 30 ? 3 : 1,
      fmtLabel: (d) => this.period === 365 ? fmtDate(d.day, { month: 'long', year: 'numeric' }) : fmtDate(d.day, { weekday: 'long', day: 'numeric', month: 'short' }),
    });
    this.bind(box);
  },

  bind(box) {
    $$('.top-row', box).forEach(b => b.onclick = () => game(b.dataset.id) && openSheet(b.dataset.id));
    $$('.top-row img', box).forEach(i => i.onerror = () => i.replaceWith(Object.assign(document.createElement('div'), { className: 'ph' })));
  },

  perMonth() {
    const days = perDay(365);
    const months = [];
    for (const d of days) {
      const dt = new Date(d.day * 1000);
      const key = dt.getFullYear() * 12 + dt.getMonth();
      let m = months[months.length - 1];
      if (!m || m.key !== key) { m = { key, day: d.day, sec: 0 }; months.push(m); }
      m.sec += d.sec;
    }
    return months.slice(-12);
  },

  steamBlock(list) {
    const max = list[0].playtime;
    return `<div class="panel" style="margin-top:20px"><div class="section-head"><h2>Depuis toujours sur Steam</h2><span class="muted small">compteur de Steam, avant Hangar</span></div>
      <div class="toplist">${list.map(g => `<button class="top-row" data-id="${esc(g.id)}">${g.art?.cover ? `<img src="${esc(img(g.art.cover))}" alt="">` : '<div class="ph"></div>'}
        <div style="min-width:0"><div class="t">${esc(g.title)}</div><div class="track"><div class="fill" style="width:${(g.playtime / max) * 100}%;opacity:.55"></div></div></div>
        <span class="v">${fmtDur(g.playtime, true)}</span></button>`).join('')}</div></div>`;
  },

  init() {
    $$('#chips-period button').forEach(b => b.onclick = () => { this.period = Number(b.dataset.period); this.render(); });
  },
};
