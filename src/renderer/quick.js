// Lancement rapide : fenêtre flottante ouverte par le raccourci global.
const api = window.hangar;
const COLORS = { steam: '#66c0f4', epic: '#d9d9d9', riot: '#ff4655', xbox: '#4cc15a', custom: '#f0a030' };
const LABELS = { steam: 'Steam', epic: 'Epic Games', riot: 'Riot Games', xbox: 'Xbox', custom: 'Ajouté' };
const q = document.getElementById('q');
const listEl = document.getElementById('list');
let games = [];
let running = [];
let results = [];
let sel = 0;

const img = (p) => !p ? null : /^(https?:|data:)/.test(p) ? p : 'hangar://file/' + encodeURIComponent(p);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Correspondance souple : « cs2 » → Counter-Strike 2, « lol » → League of Legends
function score(g, query) {
  const t = g.title.toLowerCase();
  if (!query) return 1;
  if (t.startsWith(query)) return 100;
  const initials = t.split(/[\s:\-]+/).filter(Boolean).map(w => /^\d/.test(w) ? w : w[0]).join('');
  if (initials.startsWith(query)) return 80;
  if (t.includes(query)) return 60;
  if (query.length < 3) return 0;
  let i = 0;
  for (const ch of t) if (ch === query[i]) i++;
  return i === query.length ? 20 : 0;
}

function render() {
  const query = q.value.trim().toLowerCase();
  const pool = games.filter(g => !g.hidden);
  if (!query) {
    results = pool.filter(g => g.installed && !g.tool).sort((a, b) => (running.some(r => r.id === b.id) - running.some(r => r.id === a.id)) || (b.lastPlayed || 0) - (a.lastPlayed || 0)).slice(0, 7);
  } else {
    results = pool.map(g => [g, score(g, query) + (g.installed ? 5 : 0) + (g.favorite ? 3 : 0)]).filter(([, s]) => s > 5)
      .sort((a, b) => b[1] - a[1] || (b[0].lastPlayed || 0) - (a[0].lastPlayed || 0)).slice(0, 8).map(([g]) => g);
  }
  sel = Math.min(sel, Math.max(0, results.length - 1));
  if (!results.length) { listEl.innerHTML = `<div class="empty">${query ? 'Aucun jeu trouvé' : 'Aucun jeu installé'}</div>`; return; }
  listEl.innerHTML = `<div class="sec">${query ? 'Résultats' : 'Récents'}</div>` + results.map((g, i) => {
    const live = running.some(r => r.id === g.id);
    return `<div class="row${i === sel ? ' sel' : ''}" data-i="${i}">
      ${g.art?.cover ? `<img src="${esc(img(g.art.cover))}" alt="">` : '<div class="ph"></div>'}
      <div style="min-width:0"><div class="t">${esc(g.title)}</div>
      <div class="s"><i class="dot" style="background:${COLORS[g.source]}"></i>${LABELS[g.source]}${live ? ' · <span class="live">en jeu</span>' : g.installed ? '' : ' · à installer'}</div></div>
      <span class="go">${g.installed ? 'Jouer ↵' : 'Installer ↵'}</span></div>`;
  }).join('');
  listEl.querySelectorAll('img').forEach(i => i.onerror = () => i.replaceWith(Object.assign(document.createElement('div'), { className: 'ph' })));
  listEl.querySelectorAll('.row').forEach(r => {
    r.onmousemove = () => { if (sel !== Number(r.dataset.i)) { sel = Number(r.dataset.i); highlight(); } };
    r.onclick = () => go(results[Number(r.dataset.i)]);
  });
}

function highlight() {
  listEl.querySelectorAll('.row').forEach(r => r.classList.toggle('sel', Number(r.dataset.i) === sel));
  listEl.querySelector('.row.sel')?.scrollIntoView({ block: 'nearest' });
  const g = results[sel];
  if (g) document.documentElement.style.setProperty('--accent', g.source === 'riot' ? '#ff4655' : 'rgb(124, 92, 255)');
}

async function go(g) {
  if (!g) return;
  try { await api.launch(g.id); } catch {}
  api.quickHide();
}

async function load() {
  const r = await api.games();
  games = r.games;
  running = r.running || [];
  render();
}

q.oninput = () => { sel = 0; render(); };
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') api.quickHide();
  else if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(results.length - 1, sel + 1); highlight(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); highlight(); }
  else if (e.key === 'Enter') go(results[sel]);
  else if (e.key === 'Tab') { e.preventDefault(); api.showMain(); }
});

api.onQuickOpen(() => { q.value = ''; sel = 0; load(); q.focus(); });
api.onQuickType((t) => { q.value = t; sel = 0; render(); });
api.onRunning((r) => { running = r; render(); });
load();
