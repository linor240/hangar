// Carnet : le ticket de la période (temps total, par jeu, records), le graphique par jour, le compteur Steam.
const Stats = {
  period: 7,
  animKey: '',

  render() {
    $$('#chips-period button').forEach(b => b.classList.toggle('on', Number(b.dataset.period) === this.period));
    const box = $('#stats');
    const from = periodStart(this.period);
    const sess = sessionsSince(from);
    const byGame = [...timeById(from)].filter(([id]) => game(id)).sort((a, b) => b[1] - a[1]);
    const total = byGame.reduce((s, [, v]) => s + v, 0);
    const steamTop = visible().filter(g => g.playtime > 0).sort((a, b) => b.playtime - a.playtime).slice(0, 8);
    const animate = this.animKey !== this.period + '|' + H.view;
    this.animKey = this.period + '|' + H.view;
    const label = { 7: '7 derniers jours', 30: '30 derniers jours', 365: '12 derniers mois' }[this.period];
    const range = `${fmtDate(from, { day: 'numeric', month: 'short', year: this.period === 365 ? 'numeric' : undefined })} → ${fmtDate(now())}`;

    const days = perDay(Math.min(this.period, 365));
    const best = days.reduce((a, b) => (b.sec > a.sec ? b : a), { sec: 0 });
    const longest = sess.reduce((a, b) => (b.end - b.start > (a ? a.end - a.start : 0) ? b : a), null);
    const active = days.filter(d => d.sec > 0).length;
    const h = Math.floor(total / 3600), m = Math.round((total % 3600) / 60);

    const receipt = `<div class="receipt${animate ? '' : ' still'}">
      <h3>CARNET DE JEU</h3><div class="when">${esc(label)} · ${esc(range)}</div>
      <div class="big">${h}<small>H</small>${String(m).padStart(2, '0')}</div>
      <div class="sub">${total ? `${active} jour${active > 1 ? 's' : ''} de jeu · ${sess.length} session${sess.length > 1 ? 's' : ''}` : 'Rien sur cette période.'}</div>
      ${byGame.slice(0, 9).map(([id, s]) => `<div class="l" data-id="${esc(id)}"><span>${esc(game(id).title)}</span><span>${fmtDur(s)}</span></div>`).join('')}
      ${total ? `<div class="sep"></div>
        <div class="kv"><span>Jeu n°1</span><span>${esc(game(byGame[0][0]).title)} · ${Math.round(byGame[0][1] / total * 100)} %</span></div>
        <div class="kv"><span>Plus longue partie</span><span>${longest ? fmtDur(longest.end - longest.start) : '—'}</span></div>
        <div class="kv"><span>Meilleure journée</span><span>${best.sec ? fmtDate(best.day, { weekday: 'short', day: 'numeric', month: 'short' }) : '—'}</span></div>
        <div class="kv"><span>Moyenne par partie</span><span>${sess.length ? fmtDur(total / sess.length) : '—'}</span></div>` : ''}
      <div class="thanks">TOUS LAUNCHERS CONFONDUS · HANGAR</div>
    </div>`;

    const right = total ? `<div class="block"><h2>${this.period <= 30 ? 'Par jour' : 'Par mois'}<small>heures de jeu</small></h2><div class="chart${animate ? ' grow' : ''}" id="chart-days"></div></div>`
      : `<div class="stats-empty"><b>Le carnet se remplit tout seul</b>Hangar compte le temps passé sur chaque jeu, qu'il soit lancé depuis Hangar, Steam, Riot ou Epic. Joue une partie et reviens ici.</div>`;
    const steam = steamTop.length ? `<div class="block"><h2>Depuis toujours sur Steam<small>compteur de Steam, avant Hangar</small></h2>
      <div class="toplist">${steamTop.map((g, i) => `<button class="top-row" data-id="${esc(g.id)}">${g.art?.cover ? `<img src="${esc(img(g.art.cover))}" alt="">` : '<div class="ph"></div>'}
        <div style="min-width:0"><div class="t">${esc(g.title)}</div><div class="track"><div class="fill" style="width:${(g.playtime / steamTop[0].playtime) * 100}%;animation-delay:${animate ? i * 50 : 0}ms${animate ? '' : ';animation:none'}"></div></div></div>
        <span class="v">${fmtDur(g.playtime, true)}</span></button>`).join('')}</div></div>` : '';

    box.innerHTML = `<div class="carnet">${receipt}<div class="col-right">${right}${steam}</div></div>`;
    if (!animate) $('.receipt', box).style.animation = 'none';

    if (total) {
      const series = this.period <= 30 ? perDay(this.period) : this.perMonth();
      const wd = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
      barChart($('#chart-days'), series.map(d => ({
        ...d,
        axis: this.period === 7 ? wd[new Date(d.day * 1000).getDay()] : this.period === 30 ? String(new Date(d.day * 1000).getDate()) : fmtDate(d.day, { month: 'short' }),
      })), {
        labelEvery: this.period === 30 ? 3 : 1,
        fmtLabel: (d) => this.period === 365 ? fmtDate(d.day, { month: 'long', year: 'numeric' }) : fmtDate(d.day, { weekday: 'long', day: 'numeric', month: 'short' }),
      });
      $$('#chart-days .bar').forEach((b, i) => b.style.setProperty('--d', i * (this.period === 30 ? 14 : 40) + 'ms'));
    }
    $$('[data-id]', box).forEach(b => b.onclick = () => { if (game(b.dataset.id)) { Home.select(b.dataset.id); App.go('home'); } });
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

  init() {
    $$('#chips-period button').forEach(b => b.onclick = () => { this.period = Number(b.dataset.period); this.render(); });
  },
};
