// Clips : Ludyssey retrouve les vidéos enregistrées par les outils de capture courants
// (Xbox Game Bar, NVIDIA, AMD, Medal, Outplayed, OBS…) et les range par jeu.
const fs = require('fs');
const path = require('path');

const VIDEO = /\.(mp4|mkv|mov|webm|avi)$/i;
const key = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[®™©]/g, '').replace(/[^a-z0-9]+/g, '');

function roots(videos, home, extra = []) {
  return [
    { app: 'Xbox Game Bar', dir: path.join(videos, 'Captures') },
    { app: 'NVIDIA', dir: path.join(videos, 'NVIDIA') },
    { app: 'NVIDIA', dir: videos, shallow: true },
    { app: 'AMD', dir: path.join(videos, 'Radeon ReLive') },
    { app: 'Medal', dir: path.join(videos, 'Medal') },
    { app: 'Medal', dir: 'C:\\Medal\\Clips' },
    { app: 'Outplayed', dir: path.join(videos, 'Overwolf', 'Outplayed') },
    { app: 'Clips', dir: path.join(home, 'Clips') },
    ...extra.map(dir => ({ app: path.basename(dir) || dir, dir, custom: true })),
  ];
}

// Liste les vidéos sous un dossier (profondeur limitée)
async function walk(dir, depth, out, limit = 4000) {
  let ents;
  try { ents = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    if (out.length >= limit) return;
    const p = path.join(dir, e.name);
    if (e.isDirectory() && depth > 0 && !e.name.startsWith('.')) await walk(p, depth - 1, out, limit);
    else if (e.isFile() && VIDEO.test(e.name)) out.push(p);
  }
}

// Trouve le jeu d'un clip : nom du dossier, sinon début du nom de fichier
function matcher(games) {
  const keys = games.map(g => ({ id: g.id, k: key(g.title) })).filter(x => x.k.length >= 3).sort((a, b) => b.k.length - a.k.length);
  return (candidates) => {
    for (const c of candidates) {
      const ck = key(c);
      if (ck.length < 3) continue;
      const hit = keys.find(x => ck.startsWith(x.k) || (ck.length >= 5 && x.k.startsWith(ck)));
      if (hit) return hit.id;
    }
    return null;
  };
}

async function scanClips({ videos, home, extra, games }) {
  const match = matcher(games);
  const seen = new Set();
  const found = [];
  const sources = [];
  for (const r of roots(videos, home, extra)) {
    if (!fs.existsSync(r.dir)) continue;
    const files = [];
    // Dossier Vidéos : seulement ses sous-dossiers par jeu (NVIDIA), pas tout le reste
    if (r.shallow) {
      let ents = [];
      try { ents = await fs.promises.readdir(r.dir, { withFileTypes: true }); } catch {}
      for (const e of ents) if (e.isDirectory() && match([e.name])) await walk(path.join(r.dir, e.name), 1, files);
    } else await walk(r.dir, 3, files);
    let n = 0;
    for (const f of files) {
      if (seen.has(f.toLowerCase())) continue;
      seen.add(f.toLowerCase());
      let st;
      try { st = await fs.promises.stat(f); } catch { continue; }
      const rel = path.relative(r.dir, f).split(path.sep);
      const folders = rel.slice(0, -1).reverse();
      const game = match([...folders, path.basename(f, path.extname(f))]);
      // Pas de jeu reconnu : on garde le nom du dossier (sauf les identifiants illisibles de NVIDIA)
      const label = folders.find(d => !/^[0-9a-f]{24,}$/i.test(d) && !/^(inbox|en-cours|prets|publies|rejets|clips)$/i.test(d)) || null;
      found.push({ path: f, name: path.basename(f), size: st.size, mtime: Math.floor(st.mtimeMs / 1000), game, label, app: r.app });
      n++;
    }
    if (n) sources.push({ app: r.app, dir: r.dir, count: n });
  }
  found.sort((a, b) => b.mtime - a.mtime);
  return { clips: found, sources };
}

module.exports = { scanClips };
