const $ = (s) => document.querySelector(s);
const SOURCE_META = {
  steam: { label: 'Steam', color: 'var(--steam)' },
  epic: { label: 'Epic Games', color: 'var(--epic)' },
  riot: { label: 'Riot Games', color: 'var(--riot)' },
  xbox: { label: 'Xbox', color: 'var(--xbox)' },
  custom: { label: 'Ajoutés', color: 'var(--custom)' },
};

const state = {
  games: [],
  sources: {},
  settings: {},
  view: 'all',
  source: null,
  query: '',
  sort: 'recent',
  showHidden: false,
  selected: null,
};

const img = (p) => !p ? null : /^(https?:|data:)/.test(p) ? p : 'hangar://file/' + encodeURIComponent(p);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function fmtSize(b) {
  if (!b) return '';
  const gb = b / 1024 ** 3;
  return gb >= 1 ? gb.toFixed(1).replace('.', ',') + ' Go' : Math.round(b / 1024 ** 2) + ' Mo';
}
function fmtAgo(ts) {
  if (!ts) return '';
  const d = Math.floor((Date.now() / 1000 - ts) / 86400);
  if (d <= 0) return "Joué aujourd'hui";
  if (d === 1) return 'Joué hier';
  if (d < 30) return `Joué il y a ${d} jours`;
  return 'Joué le ' + new Date(ts * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}
function fmtPlaytime(sec) {
  if (!sec) return '';
  const h = sec / 3600;
  return h >= 1 ? `${Math.round(h)} h de jeu` : `${Math.round(sec / 60)} min de jeu`;
}

function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), ms);
}

// ---------- Filtrage ----------
function visibleGames() {
  const q = state.query.trim().toLowerCase();
  let list = state.games.filter(g => state.showHidden || !g.hidden);
  if (state.view === 'installed') list = list.filter(g => g.installed);
  if (state.view === 'library') list = list.filter(g => !g.installed);
  if (state.view === 'favorites') list = list.filter(g => g.favorite);
  if (state.source) list = list.filter(g => g.source === state.source);
  if (q) list = list.filter(g => g.title.toLowerCase().includes(q));
  const az = (a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' });
  if (state.sort === 'az') list.sort(az);
  else if (state.sort === 'size') list.sort((a, b) => (b.size || 0) - (a.size || 0) || az(a, b));
  else list.sort((a, b) => (b.installed - a.installed) || (b.lastPlayed || 0) - (a.lastPlayed || 0) || az(a, b));
  return list;
}

// ---------- Jaquettes ----------
function coverNode(g) {
  const wrap = document.createElement('div');
  wrap.className = 'cover';
  const fallback = () => {
    wrap.querySelector('img.art')?.remove();
    const gen = document.createElement('div');
    gen.className = 'gen';
    gen.style.setProperty('--c', g.color || SOURCE_META[g.source].color);
    gen.innerHTML = `<span>${esc(g.title)}</span>`;
    wrap.prepend(gen);
    if (g.art?.header) {
      // Pas de jaquette verticale : on pose la bannière horizontale du jeu sur un fond flouté
      const h = new Image();
      h.className = 'banner';
      h.onload = () => {
        gen.classList.add('with-banner');
        gen.style.backgroundImage = `url("${h.src}")`;
        gen.replaceChildren(h);
      };
      h.src = img(g.art.header);
      return;
    }
    const iconSrc = g.art?.icon ? Promise.resolve(img(g.art.icon)) : window.hangar.icon(g.art?.exe || null);
    iconSrc.then(src => { if (src) { const i = new Image(); i.src = src; i.onerror = () => i.remove(); gen.prepend(i); } });
  };
  if (g.art?.cover) {
    const i = document.createElement('img');
    i.className = 'art';
    i.loading = 'lazy';
    i.src = img(g.art.cover);
    i.onerror = fallback;
    wrap.append(i);
  } else fallback();
  return wrap;
}

// ---------- Rendu ----------
function renderSidebar() {
  const base = state.games.filter(g => state.showHidden || !g.hidden);
  const counts = {
    all: base.length,
    installed: base.filter(g => g.installed).length,
    library: base.filter(g => !g.installed).length,
    favorites: base.filter(g => g.favorite).length,
  };
  document.querySelectorAll('#views button').forEach(b => {
    b.classList.toggle('active', b.dataset.view === state.view);
    b.querySelector('.count').textContent = counts[b.dataset.view] || '';
  });

  const nav = $('#sources');
  nav.innerHTML = '';
  for (const [key, meta] of Object.entries(SOURCE_META)) {
    const st = state.sources[key];
    const n = base.filter(g => g.source === key).length;
    if (key === 'custom' && !n) continue;
    const b = document.createElement('button');
    b.className = (state.source === key ? 'active ' : '') + (!st || st.status === 'absent' ? 'off' : '');
    b.title = !st || st.status === 'absent' ? `${meta.label} n'est pas installé sur ce PC` : st.status === 'error' ? st.error : '';
    b.innerHTML = `<span class="dot" style="background:${meta.color}"></span>${meta.label}<span class="count">${n || ''}</span>`;
    b.onclick = () => { state.source = state.source === key ? null : key; render(); };
    nav.append(b);
  }
  $('#btn-hidden').classList.toggle('on', state.showHidden);
  $('#btn-hidden').textContent = state.showHidden ? 'Cacher les jeux masqués' : 'Afficher les jeux masqués';
}

function renderHero() {
  const g = state.games.find(x => x.id === state.selected);
  const hero = $('#hero');
  hero.classList.toggle('empty', !g);
  if (!g) return;
  const bg = g.art?.hero || g.art?.header || g.art?.cover;
  $('.hero-bg').style.backgroundImage = bg ? `url("${img(bg)}")` : `radial-gradient(80% 120% at 70% 20%, ${g.color || SOURCE_META[g.source].color}55, transparent 70%)`;
  const src = $('#hero-source');
  src.textContent = SOURCE_META[g.source].label;
  src.style.color = SOURCE_META[g.source].color;
  $('#hero-info').textContent = [g.installed ? 'Installé' : 'Pas installé', fmtSize(g.size), fmtPlaytime(g.playtime), fmtAgo(g.lastPlayed)].filter(Boolean).join('  ·  ');
  const title = $('#hero-title');
  title.textContent = g.title;
  if (g.art?.logo) {
    const l = new Image();
    l.alt = g.title;
    l.onload = () => { if (state.selected === g.id) title.replaceChildren(l); };
    l.src = img(g.art.logo);
  }
  const play = $('#hero-play');
  play.textContent = g.installed ? '▶  Jouer' : '⤓  Installer';
  play.classList.toggle('install', !g.installed);
  const fav = $('#hero-fav');
  fav.textContent = g.favorite ? '★' : '☆';
  fav.classList.toggle('on', g.favorite);
}

function renderGrid() {
  const list = visibleGames();
  const grid = $('#grid');
  grid.replaceChildren(...list.map(g => {
    const c = document.createElement('div');
    c.className = 'card' + (g.installed ? '' : ' not-installed') + (g.hidden ? ' hidden-game' : '') + (g.id === state.selected ? ' selected' : '');
    c.tabIndex = 0;
    c.dataset.id = g.id;
    const cover = coverNode(g);
    if (g.favorite) cover.insertAdjacentHTML('beforeend', '<span class="fav">★</span>');
    cover.insertAdjacentHTML('beforeend', `<div class="hover-play">${g.installed ? '▶ Jouer' : '⤓ Installer'}</div>`);
    c.append(cover);
    c.insertAdjacentHTML('beforeend', `<div class="name" title="${esc(g.title)}">${esc(g.title)}</div>
      <div class="sub"><span class="dot" style="background:${SOURCE_META[g.source].color}"></span>${SOURCE_META[g.source].label}${g.installed ? '' : ' · à installer'}</div>`);
    c.onclick = () => select(g.id);
    c.ondblclick = () => launch(g.id);
    c.onkeydown = (e) => { if (e.key === 'Enter') launch(g.id); };
    c.oncontextmenu = (e) => { e.preventDefault(); select(g.id); openMenu(g, e.clientX, e.clientY); };
    return c;
  }));
  const empty = $('#empty');
  empty.hidden = list.length > 0;
  empty.textContent = state.games.length ? 'Aucun jeu ne correspond.' : 'Recherche des jeux…';
}

function render() { renderSidebar(); renderHero(); renderGrid(); }

function select(id) {
  state.selected = id;
  renderHero();
  document.querySelectorAll('.card').forEach(c => c.classList.toggle('selected', c.dataset.id === id));
}

// ---------- Actions ----------
async function launch(id) {
  const g = state.games.find(x => x.id === id);
  if (!g) return;
  try {
    const r = await window.hangar.launch(id);
    toast(r.installing ? `Ouverture de ${SOURCE_META[g.source].label} pour installer ${g.title}…` : `Lancement de ${g.title}…`);
    if (!r.installing) { g.lastPlayed = Math.floor(Date.now() / 1000); renderHero(); }
  } catch (e) {
    toast('Impossible de lancer : ' + (e.message || e).replace(/^Error invoking remote method '\w+': (Error: )?/, ''), 4000);
  }
}

async function toggle(list, g) {
  const on = await window.hangar.toggle(list, g.id);
  if (list === 'favorites') g.favorite = on;
  else { g.hidden = on; toast(on ? `${g.title} est masqué` : `${g.title} est de nouveau visible`); }
  render();
}

function closeMenu() { $('#menu').hidden = true; }

function openMenu(g, x, y) {
  const m = $('#menu');
  const items = [
    [g.installed ? '▶  Jouer' : '⤓  Installer', () => launch(g.id)],
    [g.favorite ? '★  Retirer des favoris' : '☆  Ajouter aux favoris', () => toggle('favorites', g)],
    '-',
    ['Changer la jaquette…', async () => { const p = await window.hangar.setCover(g.id); if (p) { g.art = { ...g.art, cover: p }; render(); } }],
    ['Remettre la jaquette d\'origine', async () => { await window.hangar.setCover(g.id, true); await refresh(); }],
    g.installPath && g.installed ? ['Ouvrir le dossier du jeu', () => window.hangar.openFolder(g.id)] : null,
    g.store ? ['Voir sur le magasin', () => window.hangar.openStore(g.id)] : null,
    '-',
    g.source === 'custom' ? ['Renommer…', () => renameCustom(g)] : null,
    [g.hidden ? 'Ne plus masquer' : 'Masquer ce jeu', () => toggle('hidden', g)],
    g.source === 'custom' ? ['Retirer de Hangar', async () => { await window.hangar.removeCustom(g.id); await refresh(); }, 'danger'] : null,
  ].filter(Boolean);
  m.innerHTML = '';
  for (const it of items) {
    if (it === '-') { m.append(document.createElement('hr')); continue; }
    const b = document.createElement('button');
    b.textContent = it[0];
    if (it[2]) b.className = it[2];
    b.onclick = () => { closeMenu(); it[1](); };
    m.append(b);
  }
  m.hidden = false;
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth - r.width - 8) + 'px';
  m.style.top = Math.min(y, innerHeight - r.height - 8) + 'px';
}

function renameCustom(g) {
  const d = document.createElement('dialog');
  d.innerHTML = `<form method="dialog"><h2>Renommer</h2><label><input type="text" value="${esc(g.title)}"></label>
    <menu><button value="cancel" class="ghost">Annuler</button><button value="ok" class="play">OK</button></menu></form>`;
  document.body.append(d);
  d.showModal();
  const input = d.querySelector('input');
  input.select();
  d.onclose = async () => {
    if (d.returnValue === 'ok' && input.value.trim()) {
      await window.hangar.renameCustom(g.id, input.value);
      await refresh();
    }
    d.remove();
  };
}

async function refresh() {
  const r = await window.hangar.scan();
  state.games = r.games;
  state.sources = r.sources;
  state.settings = r.settings;
  if (!state.selected || !state.games.some(g => g.id === state.selected)) {
    const first = [...state.games].filter(g => g.installed && !g.hidden).sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0))[0];
    state.selected = first?.id || null;
  }
  render();
}

// ---------- Événements ----------
document.querySelectorAll('#views button').forEach(b => b.onclick = () => { state.view = b.dataset.view; render(); });
$('#search').oninput = (e) => { state.query = e.target.value; renderGrid(); };
$('#sort').onchange = (e) => { state.sort = e.target.value; renderGrid(); };
$('#btn-refresh').onclick = async () => { toast('Scan en cours…', 1200); await refresh(); toast(`${state.games.length} jeux trouvés`); };
$('#btn-hidden').onclick = () => { state.showHidden = !state.showHidden; render(); };
$('#btn-add').onclick = async () => {
  const ids = await window.hangar.addCustom();
  if (ids.length) { await refresh(); select(ids[0]); toast(ids.length > 1 ? `${ids.length} jeux ajoutés` : 'Jeu ajouté — clic droit pour le renommer ou changer sa jaquette', 4000); }
};
$('#hero-play').onclick = () => state.selected && launch(state.selected);
$('#hero-fav').onclick = () => { const g = state.games.find(x => x.id === state.selected); if (g) toggle('favorites', g); };
$('#hero-more').onclick = (e) => { const g = state.games.find(x => x.id === state.selected); if (g) { e.stopPropagation(); const r = e.target.getBoundingClientRect(); openMenu(g, r.left, r.bottom + 6); } };

$('#btn-settings').onclick = () => {
  $('#set-steamkey').value = state.settings.steamApiKey || '';
  $('#set-minimize').checked = !!state.settings.minimizeOnLaunch;
  $('#set-sources').innerHTML = Object.entries(state.sources).filter(([k]) => k !== 'custom').map(([, s]) =>
    `<div>${esc(s.name)} : ${s.status === 'ok' ? 'détecté' + (s.user ? ` (compte ${esc(s.user)})` : '') : s.status === 'absent' ? 'pas installé' : 'erreur — ' + esc(s.error)}</div>`).join('');
  $('#settings').showModal();
};
$('#settings').onclose = async () => {
  if ($('#settings').returnValue !== 'ok') return;
  const before = state.settings.steamApiKey;
  await window.hangar.saveSettings({ steamApiKey: $('#set-steamkey').value, minimizeOnLaunch: $('#set-minimize').checked });
  state.settings.minimizeOnLaunch = $('#set-minimize').checked;
  if ($('#set-steamkey').value.trim() !== before) { toast('Clé Steam enregistrée, rescan…'); await refresh(); }
};

document.addEventListener('click', (e) => { if (!$('#menu').contains(e.target)) closeMenu(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeMenu(); if (document.activeElement === $('#search')) { $('#search').value = ''; state.query = ''; renderGrid(); $('#search').blur(); } }
  if ((e.ctrlKey && e.key.toLowerCase() === 'f') || (e.key === '/' && document.activeElement.tagName !== 'INPUT')) { e.preventDefault(); $('#search').focus(); }
  if (e.key === 'F5') { e.preventDefault(); $('#btn-refresh').click(); }
});
window.addEventListener('blur', closeMenu);

// ---------- Mises à jour : un seul bouton qui fait la bonne chose selon l'état ----------
const upd = { state: 'idle', current: '', version: '' };

function renderUpdate() {
  const b = $('#btn-update');
  const label = {
    idle: 'Vérifier les mises à jour',
    checking: 'Recherche…',
    available: `⤓ Mettre à jour vers ${upd.version}`,
    downloading: `Téléchargement… ${upd.percent || 0} %`,
    ready: '↻ Redémarrer et installer',
    uptodate: '✓ Hangar est à jour',
    error: 'Échec — réessayer',
    dev: 'Mode développement',
  }[upd.state];
  b.className = 'update-btn ' + upd.state;
  b.querySelector('.u-label').textContent = label;
  b.querySelector('.u-version').textContent = upd.state === 'error' ? upd.error : `Version ${upd.current}`;
  b.querySelector('.u-bar').style.width = upd.state === 'downloading' ? `${upd.percent || 0}%` : '0';
  b.disabled = ['checking', 'downloading', 'dev'].includes(upd.state);
  b.title = upd.state === 'error' ? upd.error : '';
}

async function checkUpdate(silent) {
  upd.state = 'checking';
  renderUpdate();
  Object.assign(upd, await window.hangar.checkUpdate());
  if (silent && upd.state === 'error') upd.state = 'idle'; // pas d'alarme au démarrage si hors ligne
  renderUpdate();
  if (!silent && upd.state === 'uptodate') setTimeout(() => { if (upd.state === 'uptodate') { upd.state = 'idle'; renderUpdate(); } }, 5000);
}

$('#btn-update').onclick = async () => {
  if (upd.state === 'available') {
    upd.state = 'downloading'; upd.percent = 0; renderUpdate();
    try { await window.hangar.downloadUpdate(); } catch (e) { upd.state = 'error'; upd.error = String(e.message || e); renderUpdate(); }
  } else if (upd.state === 'ready') {
    toast('Installation de la mise à jour, Hangar va redémarrer…');
    window.hangar.installUpdate();
  } else checkUpdate(false);
};
window.hangar.onUpdateStatus((s) => { Object.assign(upd, s); renderUpdate(); });
window.hangar.version().then(v => { upd.current = v; renderUpdate(); checkUpdate(true); });
refresh();
