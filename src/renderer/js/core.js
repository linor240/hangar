// Noyau partagé : état, utilitaires, jaquettes, couleur d'accent, statistiques, graphiques.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const api = window.hangar;

const SOURCE_META = {
  steam: { label: 'Steam', color: 'var(--steam)' },
  epic: { label: 'Epic Games', color: 'var(--epic)' },
  riot: { label: 'Riot Games', color: 'var(--riot)' },
  xbox: { label: 'Xbox', color: 'var(--xbox)' },
  custom: { label: 'Ajoutés', color: 'var(--custom)' },
};

const H = {
  games: [],
  sources: {},
  settings: {},
  running: [],
  sessions: [],
  view: 'home',
  featured: null,
  listeners: [],
  on(fn) { this.listeners.push(fn); },
  emit() { for (const fn of this.listeners) fn(); },
};

const img = (p) => !p ? null : /^(https?:|data:)/.test(p) ? p : 'hangar://file/' + encodeURIComponent(p);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const now = () => Math.floor(Date.now() / 1000);
const DAY = 86400;

function fmtSize(b) {
  if (!b) return '';
  const gb = b / 1024 ** 3;
  return gb >= 1 ? gb.toFixed(1).replace('.', ',') + ' Go' : Math.round(b / 1024 ** 2) + ' Mo';
}
function fmtDur(sec, short) {
  sec = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  if (h >= 100) return `${h} h`;
  if (h) return m && !short ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
  return `${m} min`;
}
function fmtAgo(ts) {
  if (!ts) return '';
  const d = Math.floor((Date.now() / 1000 - ts) / DAY);
  if (d <= 0) return "aujourd'hui";
  if (d === 1) return 'hier';
  if (d < 30) return `il y a ${d} jours`;
  return 'le ' + new Date(ts * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}
function fmtDate(ts, opts = { day: 'numeric', month: 'short' }) {
  return new Date(ts * 1000).toLocaleDateString('fr-FR', opts);
}
function startOfDay(ts) { const d = new Date(ts * 1000); d.setHours(0, 0, 0, 0); return Math.floor(d / 1000); }

function toast(msg, ms = 2800) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.hidden = false;
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), ms);
}

const game = (id) => H.games.find(g => g.id === id);
const isRunning = (id) => H.running.some(r => r.id === id);
const visible = () => H.games.filter(g => !g.hidden);
const banner = (g) => g.art?.header || g.art?.hero || g.art?.cover;

// ---------- Jaquettes ----------
function genCover(wrap, g, wide) {
  wrap.querySelector('img.art')?.remove();
  const gen = document.createElement('div');
  gen.className = 'gen' + (wide ? ' wide' : '');
  gen.style.setProperty('--c', g.color || SOURCE_META[g.source].color);
  gen.innerHTML = `<span>${esc(g.title)}</span>`;
  wrap.prepend(gen);
  const icon = g.art?.icon ? Promise.resolve(img(g.art.icon)) : api.icon(g.art?.exe || null);
  icon.then(src => { if (src) { const i = new Image(); i.src = src; i.onerror = () => i.remove(); gen.prepend(i); } });
}

function artImg(wrap, srcs, g, wide) {
  const list = srcs.filter(Boolean);
  const tryNext = () => {
    const s = list.shift();
    if (!s) return genCover(wrap, g, wide);
    let i = wrap.querySelector('img.art');
    if (!i) { i = document.createElement('img'); i.className = 'art'; i.loading = 'lazy'; i.alt = ''; wrap.prepend(i); }
    i.onerror = tryNext;
    i.src = img(s);
  };
  tryNext();
}

function coverNode(g) {
  const wrap = document.createElement('div');
  wrap.className = 'cover' + (g.art?.coverFit === 'portrait' ? ' portrait' : '');
  if (g.art?.coverFit === 'portrait') wrap.style.setProperty('--c', g.color || '#3a3f55');
  artImg(wrap, [g.art?.cover], g, false);
  return wrap;
}

// ---------- Couleur d'accent qui suit le jeu ----------
const DEFAULT_ACCENT = 'rgb(124, 92, 255)';
async function setAccent(g) {
  const root = document.documentElement;
  const amb = $('.ambient-img');
  const art = g && (g.art?.cover || g.art?.hero || g.art?.header);
  if (amb) amb.style.backgroundImage = art ? `url("${img(art)}")` : 'none';
  let c = g?.color && /^#|^rgb/.test(g.color) ? g.color : null;
  if (art && !c) c = await api.palette(art);
  if (!c && g?.art?.header) c = await api.palette(g.art.header);
  root.style.setProperty('--accent', c || DEFAULT_ACCENT);
  // Texte noir sur les accents très clairs
  const m = /rgb\((\d+),\s*(\d+),\s*(\d+)/.exec(c || '');
  const lum = m ? (0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3]) : 0;
  root.style.setProperty('--accent-ink', lum > 170 ? '#0b0d12' : '#fff');
}

// ---------- Statistiques ----------
function allSessions() {
  const t = now();
  return H.sessions.concat(H.running.map(r => ({ id: r.id, start: r.start, end: t, live: true })));
}
function sessionsSince(from) {
  return allSessions().filter(s => s.end > from).map(s => ({ ...s, start: Math.max(s.start, from) }));
}
function timeById(from = 0) {
  const m = new Map();
  for (const s of sessionsSince(from)) m.set(s.id, (m.get(s.id) || 0) + (s.end - s.start));
  return m;
}
// Minutes par jour, en découpant les sessions à minuit
function perDay(days) {
  const today = startOfDay(now());
  const first = today - (days - 1) * DAY;
  const out = Array.from({ length: days }, (_, i) => ({ day: first + i * DAY, sec: 0 }));
  for (const s of sessionsSince(first)) {
    let a = s.start;
    while (a < s.end) {
      const d = startOfDay(a);
      const b = Math.min(s.end, d + DAY);
      const idx = Math.round((d - first) / DAY);
      if (out[idx]) out[idx].sec += b - a;
      a = b;
    }
  }
  return out;
}
const totalFor = (id) => timeById(0).get(id) || 0;
// Début d'une période de N jours calendaires (aujourd'hui compris)
const periodStart = (days) => startOfDay(now()) - (days - 1) * DAY;

// ---------- Graphique en barres (une seule série) ----------
function barChart(container, data, { labelEvery = 1, fmtLabel, height } = {}) {
  const w = container.clientWidth || 600;
  const h = height || container.clientHeight || 220;
  const padL = 34, padB = 24, padT = 8;
  const max = Math.max(...data.map(d => d.sec), 1800);
  // Échelle en heures « rondes »
  const stepH = max > 6 * 3600 ? 7200 : max > 2.5 * 3600 ? 3600 : 1800;
  const top = Math.ceil(max / stepH) * stepH;
  const plotW = w - padL, plotH = h - padB - padT;
  const bw = plotW / data.length;
  const gap = Math.max(2, Math.min(10, bw * 0.28));
  let svg = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Temps de jeu par jour">`;
  for (let v = 0; v <= top; v += stepH) {
    const y = padT + plotH - (v / top) * plotH;
    svg += `<line class="gridline" x1="${padL}" x2="${w}" y1="${y}" y2="${y}"/>`;
    svg += `<text class="axis" x="${padL - 8}" y="${y + 4}" text-anchor="end">${v ? v / 3600 + ' h' : '0'}</text>`;
  }
  data.forEach((d, i) => {
    const x = padL + i * bw + gap / 2;
    const bh = d.sec ? Math.max(4, (d.sec / top) * plotH) : 3;
    const y = padT + plotH - bh;
    const r = Math.min(4, (bw - gap) / 2);
    const label = fmtLabel ? fmtLabel(d) : '';
    // Barre arrondie en haut, ancrée sur la ligne de base
    const bwid = bw - gap;
    const path = `M${x},${padT + plotH} V${y + r} Q${x},${y} ${x + r},${y} H${x + bwid - r} Q${x + bwid},${y} ${x + bwid},${y + r} V${padT + plotH} Z`;
    svg += `<g data-tip="${esc(`<b>${fmtDur(d.sec)}</b> · ${label}`)}"><rect class="hit" x="${x - gap / 2}" y="${padT}" width="${bw}" height="${plotH}"/><path class="bar${d.sec ? '' : ' zero'}" d="${path}"/></g>`;
    if (i % labelEvery === 0) svg += `<text class="axis" x="${x + bwid / 2}" y="${h - 6}" text-anchor="middle">${esc(d.axis || '')}</text>`;
  });
  svg += '</svg>';
  container.innerHTML = svg;
  const tip = $('#tooltip');
  $$('g[data-tip]', container).forEach(g => {
    g.onmousemove = (e) => { tip.innerHTML = g.dataset.tip; tip.hidden = false; tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY - 34 + 'px'; };
    g.onmouseleave = () => (tip.hidden = true);
  });
}

// ---------- Actions communes ----------
async function launch(id) {
  const g = game(id);
  if (!g) return;
  if (isRunning(id)) { toast(`${g.title} est déjà en cours`); return; }
  try {
    const r = await api.launch(id);
    toast(r.installing ? `Ouverture de ${SOURCE_META[g.source].label} pour installer ${g.title}…` : `Lancement de ${g.title}…`);
    if (!r.installing) { g.lastPlayed = now(); H.emit(); }
  } catch (e) {
    toast('Impossible de lancer : ' + String(e.message || e).replace(/^Error invoking remote method '[\w-]+': (Error: )?/, ''), 4500);
  }
}

async function toggleList(list, g) {
  const on = await api.toggle(list, g.id);
  if (list === 'favorites') g.favorite = on;
  else { g.hidden = on; toast(on ? `${g.title} est masqué` : `${g.title} est de nouveau visible`); }
  H.emit();
}

function closeMenu() { $('#menu').hidden = true; }
function openMenu(g, x, y) {
  const m = $('#menu');
  const items = [
    [g.installed ? '▶  Jouer' : '⤓  Installer', () => launch(g.id)],
    ['Voir la fiche', () => openSheet(g.id)],
    [g.favorite ? '★  Retirer des favoris' : '☆  Ajouter aux favoris', () => toggleList('favorites', g)],
    '-',
    ['Changer la jaquette…', async () => { const p = await api.setCover(g.id); if (p) { g.art = { ...g.art, cover: p }; H.emit(); } }],
    ['Remettre la jaquette d\'origine', async () => { await api.setCover(g.id, true); await refresh(); }],
    g.installPath && g.installed ? ['Ouvrir le dossier du jeu', () => api.openFolder(g.id)] : null,
    g.store ? ['Voir sur le magasin', () => api.openStore(g.id)] : null,
    '-',
    g.source === 'custom' ? ['Renommer…', () => renameCustom(g)] : null,
    [g.hidden ? 'Ne plus masquer' : 'Masquer ce jeu', () => toggleList('hidden', g)],
    g.source === 'custom' ? ['Retirer de Hangar', async () => { await api.removeCustom(g.id); await refresh(); }, 'danger'] : null,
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
  const z = parseFloat(getComputedStyle(document.body).zoom) || 1;
  m.style.left = Math.min(x / z, innerWidth / z - r.width - 8) + 'px';
  m.style.top = Math.min(y / z, innerHeight / z - r.height - 8) + 'px';
  m.querySelector('button')?.focus();
}

function renameCustom(g) {
  const d = document.createElement('dialog');
  d.innerHTML = `<form method="dialog"><h2>Renommer</h2><label><input type="text" value="${esc(g.title)}"></label>
    <menu><button value="cancel" class="btn-ghost">Annuler</button><button value="ok" class="btn-primary">OK</button></menu></form>`;
  document.body.append(d);
  d.showModal();
  const input = d.querySelector('input');
  input.select();
  d.onclose = async () => {
    if (d.returnValue === 'ok' && input.value.trim()) { await api.renameCustom(g.id, input.value); await refresh(); }
    d.remove();
  };
}

async function refresh(full = true) {
  const [r, st] = await Promise.all([full ? api.scan() : api.games(), api.stats()]);
  H.games = r.games;
  H.sources = r.sources;
  H.settings = r.settings;
  H.running = st.running;
  H.sessions = st.sessions;
  // La dernière partie tient compte des sessions suivies par Hangar
  const last = new Map();
  for (const s of H.sessions) last.set(s.id, Math.max(last.get(s.id) || 0, s.end));
  for (const g of H.games) g.lastPlayed = Math.max(g.lastPlayed || 0, last.get(g.id) || 0);
  H.emit();
}
