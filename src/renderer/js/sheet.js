// Fiche d'un jeu : tiroir qui glisse depuis la droite, avec visuel, chiffres et actions.
let sheetId = null;

function openSheet(id) {
  const g = game(id);
  if (!g) return;
  sheetId = id;
  const s = $('#sheet');
  const el = $('.sheet-img', s);
  el.style.backgroundImage = '';
  el.style.backgroundColor = Pal.known(g) || '#2a231c';
  firstLoading(wideSrcs(g)).then(src => { if (sheetId === id && src) el.style.backgroundImage = `url("${src}")`; });
  renderSheet();
  const wasOpen = !s.hidden && s.classList.contains('open');
  s.hidden = false;
  if (!wasOpen) requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('open')));
  setTimeout(() => $('#sheet-play')?.focus({ preventScroll: true }), 50);
}

function renderSheet() {
  const g = game(sheetId);
  if (!g) return closeSheet();
  const live = H.running.find(r => r.id === g.id);
  const sess = allSessions().filter(x => x.id === g.id);
  const total = sess.reduce((a, x) => a + (x.end - x.start), 0);
  const week = timeById(periodStart(7)).get(g.id) || 0;
  const longest = sess.reduce((a, x) => Math.max(a, x.end - x.start), 0);
  const label = SOURCE_META[g.source].label;
  const fact = (k, v, sub) => `<div><span>${k}</span><b>${v}${sub ? `<small>${sub}</small>` : ''}</b></div>`;
  const ico = (n) => `<svg class="ic"><use href="#i-${n}"/></svg>`;
  $('#sheet-body').innerHTML = `
    <div class="kicker"><span>${esc(label)}</span><span>${g.installed ? 'Installé' : 'À installer'}</span>${live ? `<span class="live">En partie · ${fmtDur(now() - live.start)}</span>` : ''}</div>
    <h1 class="title">${esc(g.title)}</h1>
    <div class="actions">
      <button class="btn-play${live ? ' live' : g.installed ? '' : ' install'}" id="sheet-play">${ico('play')}<span class="lbl">${live ? 'En cours' : g.installed ? 'Jouer' : 'Installer'}</span></button>
      <button class="btn-icon${g.favorite ? ' on' : ''}" id="sheet-fav" title="Favori">${ico('star')}</button>
    </div>
    <div class="facts">
      ${fact('Avec Ludyssey', total ? fmtDur(total) : '—', sess.length ? `${sess.length} session${sess.length > 1 ? 's' : ''}${longest ? ` · record ${fmtDur(longest)}` : ''}` : 'pas encore de session')}
      ${fact('Cette semaine', week ? fmtDur(week) : '—')}
      ${g.source === 'steam' ? fact('Compteur Steam', g.playtime ? fmtDur(g.playtime, true) : '—') : ''}
      ${fact('Dernière partie', g.lastPlayed ? fmtAgo(g.lastPlayed) : '—')}
      ${fact('Sur le disque', g.installed ? (fmtSize(g.size) || 'installé') : 'pas installé', g.installPath && g.installed ? esc(g.installPath) : '')}
    </div>
    <div class="sheet-clips" id="sheet-clips"></div>
    <div class="sheet-actions">
      ${g.installPath && g.installed ? `<button class="btn-text" data-act="folder">${ico('folder')}Ouvrir le dossier</button>` : ''}
      ${g.store ? `<button class="btn-text" data-act="store">${ico('out')}Page du magasin</button>` : ''}
      <button class="btn-text" data-act="cover">${ico('image')}Changer la jaquette</button>
      ${g.source === 'custom' ? `<button class="btn-text" data-act="rename">${ico('pen')}Renommer</button>` : ''}
      <button class="btn-text" data-act="hide">${ico('eye')}${g.hidden ? 'Ne plus masquer' : 'Masquer'}</button>
      ${g.source === 'custom' ? `<button class="btn-text danger" data-act="remove">${ico('trash')}Retirer de Ludyssey</button>` : ''}
    </div>`;
  const t = $('#sheet-body .title');
  t.style.setProperty('--ts', (g.title.length > 22 ? 40 : g.title.length > 14 ? 48 : 58) + 'px');
  const cl = Clips.forGame(g.id);
  if (cl.length) {
    const box = $('#sheet-clips');
    box.innerHTML = `<h3>Clips<span>${cl.length}</span><button class="more">Tout voir</button></h3><div class="clip-grid"></div>`;
    cl.slice(0, 4).forEach(c => $('.clip-grid', box).append(Clips.tile(c, false)));
    $('.more', box).onclick = () => { closeSheet(); Clips.open(g.id); };
  }
  $('#sheet-play').onclick = () => launch(g.id);
  $('#sheet-fav').onclick = () => toggleList('favorites', g);
  const acts = {
    folder: () => api.openFolder(g.id),
    store: () => api.openStore(g.id),
    cover: async () => { const p = await api.setCover(g.id); if (p) { g.art = { ...g.art, cover: p }; Home.shelfKey = Home.stripKey = Home.readyKey = ''; H.emit(); } },
    rename: () => renameCustom(g),
    hide: () => { toggleList('hidden', g); closeSheet(); },
    remove: async () => { closeSheet(); await api.removeCustom(g.id); await refresh(); },
  };
  $$('[data-act]', $('#sheet-body')).forEach(b => b.onclick = acts[b.dataset.act]);
}

function closeSheet() {
  const s = $('#sheet');
  sheetId = null;
  s.classList.remove('open');
  setTimeout(() => { if (!s.classList.contains('open')) s.hidden = true; }, 450);
}

document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });
H.on(() => { if (sheetId) renderSheet(); });
