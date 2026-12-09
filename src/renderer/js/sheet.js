// Fiche d'un jeu : grand visuel, bouton Jouer, temps de jeu, actions.
let sheetId = null;
let sheetAccentBefore = null;

function openSheet(id) {
  const g = game(id);
  if (!g) return;
  sheetId = id;
  sheetAccentBefore = Home.heroId;
  setAccent(g);
  const s = $('#sheet');
  const bg = [g.art?.hero, g.art?.header, g.art?.cover].filter(Boolean).map(img);
  const el = $('.sheet-img', s);
  el.style.backgroundImage = bg.length ? bg.map(u => `url("${u}")`).join(', ') : `radial-gradient(90% 120% at 70% 10%, ${g.color || SOURCE_META[g.source].color}, transparent 70%)`;
  renderSheet();
  s.hidden = false;
  $('.btn-play', s)?.focus();
}

function renderSheet() {
  const g = game(sheetId);
  if (!g) return closeSheet();
  const live = H.running.find(r => r.id === g.id);
  const sess = allSessions().filter(x => x.id === g.id);
  const total = sess.reduce((a, x) => a + (x.end - x.start), 0);
  const week = timeById(periodStart(7)).get(g.id) || 0;
  const tile = (k, v, s) => `<div class="stat"><div class="k">${k}</div><div class="v" style="font-size:26px">${v}</div><div class="s">${s || '&nbsp;'}</div></div>`;
  $('#sheet-body').innerHTML = `
    <div class="eyebrow${live ? ' live' : ''}">${live ? 'En jeu · ' + fmtDur(now() - live.start) : `<i class="dot" style="background:${SOURCE_META[g.source].color}"></i>${SOURCE_META[g.source].label}`}</div>
    <h1 class="hero-title">${esc(g.title)}</h1>
    <div class="hero-actions">
      <button class="btn-play${live ? ' live' : g.installed ? '' : ' install'}" id="sheet-play"><span class="tri"></span><span class="lbl">${live ? 'En cours' : g.installed ? 'Jouer' : 'Installer'}</span></button>
      <button class="btn-round${g.favorite ? ' on' : ''}" id="sheet-fav" title="Favori">${g.favorite ? '★' : '☆'}</button>
    </div>
    <div class="sheet-cols">
      ${tile('Avec Hangar', total ? fmtDur(total) : '—', sess.length ? `${sess.length} session${sess.length > 1 ? 's' : ''}` : 'pas encore de session')}
      ${tile('Cette semaine', week ? fmtDur(week) : '—')}
      ${tile(g.source === 'steam' ? 'Sur Steam' : 'Dernière partie', g.source === 'steam' ? (g.playtime ? fmtDur(g.playtime, true) : '—') : (g.lastPlayed ? fmtAgo(g.lastPlayed) : '—'), g.source === 'steam' && g.lastPlayed ? 'joué ' + fmtAgo(g.lastPlayed) : '')}
      ${tile('Sur le disque', g.installed ? (fmtSize(g.size) || 'installé') : 'pas installé', g.installPath && g.installed ? esc(g.installPath.split(/[\\/]/).slice(-2).join('\\')) : '')}
    </div>
    <div class="sheet-actions">
      ${g.installPath && g.installed ? '<button class="btn-ghost" data-act="folder">Ouvrir le dossier</button>' : ''}
      ${g.store ? '<button class="btn-ghost" data-act="store">Page du magasin</button>' : ''}
      <button class="btn-ghost" data-act="cover">Changer la jaquette</button>
      ${g.source === 'custom' ? '<button class="btn-ghost" data-act="rename">Renommer</button>' : ''}
      <button class="btn-ghost" data-act="hide">${g.hidden ? 'Ne plus masquer' : 'Masquer'}</button>
      ${g.source === 'custom' ? '<button class="btn-ghost danger" data-act="remove">Retirer de Hangar</button>' : ''}
    </div>`;
  $('#sheet-play').onclick = () => launch(g.id);
  $('#sheet-fav').onclick = () => toggleList('favorites', g);
  const acts = {
    folder: () => api.openFolder(g.id),
    store: () => api.openStore(g.id),
    cover: async () => { const p = await api.setCover(g.id); if (p) { g.art = { ...g.art, cover: p }; H.emit(); } },
    rename: () => renameCustom(g),
    hide: () => { toggleList('hidden', g); closeSheet(); },
    remove: async () => { closeSheet(); await api.removeCustom(g.id); await refresh(); },
  };
  $$('[data-act]', $('#sheet-body')).forEach(b => b.onclick = acts[b.dataset.act]);
}

function closeSheet() {
  $('#sheet').hidden = true;
  sheetId = null;
  const back = game(sheetAccentBefore) || Home.pickFeatured();
  setAccent(back);
}

document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });
H.on(() => { if (sheetId) renderSheet(); });
