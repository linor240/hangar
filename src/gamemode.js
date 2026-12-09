// Mode jeu : au lancement d'un jeu, passe Windows en plan « Performances élevées »
// et ferme les applis choisies ; à la fin de la partie, tout est remis comme avant.
const { execFile, spawn } = require('child_process');

const HIGH_PERF = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';
const ULTIMATE = 'e9a42b02-d5df-448d-aa00-03f14749eb61';

function run(cmd, args) {
  return new Promise((res) => execFile(cmd, args, { windowsHide: true, encoding: 'utf8' }, (err, out) => res(err ? '' : out)));
}

async function activeScheme() {
  const m = /([0-9a-f]{8}-[0-9a-f-]{27})/i.exec(await run('powercfg', ['/getactivescheme']));
  return m ? m[1] : null;
}

async function schemes() {
  const out = await run('powercfg', ['/list']);
  return [...out.matchAll(/([0-9a-f]{8}-[0-9a-f-]{27})/gi)].map(m => m[1].toLowerCase());
}

class GameMode {
  constructor() { this.saved = null; }

  get active() { return !!this.saved; }

  async enable({ closeApps = [], powerPlan = true } = {}) {
    if (this.saved) return this.saved.summary;
    const saved = { scheme: null, relaunch: [], summary: [] };

    if (powerPlan) {
      const current = await activeScheme();
      const list = await schemes();
      const target = list.includes(ULTIMATE) ? ULTIMATE : list.includes(HIGH_PERF) ? HIGH_PERF : null;
      if (current && target && current.toLowerCase() !== target) {
        await run('powercfg', ['/setactive', target]);
        saved.scheme = current;
        saved.summary.push('plan Performances élevées');
      }
    }

    const names = closeApps.map(n => n.trim()).filter(Boolean).map(n => n.replace(/\.exe$/i, ''));
    if (names.length) {
      // On note le chemin de chaque appli avant de la fermer, pour la relancer après
      const ps = `Get-Process -Name ${names.map(n => `'${n.replace(/'/g, "''")}'`).join(',')} -ErrorAction SilentlyContinue | Where-Object Path | Select-Object -ExpandProperty Path -Unique`;
      const paths = (await run('powershell.exe', ['-NoProfile', '-Command', ps])).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      for (const n of names) await run('taskkill', ['/IM', `${n}.exe`]);
      saved.relaunch = paths;
      if (paths.length) saved.summary.push(`${paths.length} appli${paths.length > 1 ? 's' : ''} fermée${paths.length > 1 ? 's' : ''}`);
    }

    this.saved = saved;
    return saved.summary;
  }

  async restore() {
    const s = this.saved;
    if (!s) return;
    this.saved = null;
    if (s.scheme) await run('powercfg', ['/setactive', s.scheme]);
    for (const p of s.relaunch) {
      try { spawn(p, [], { detached: true, stdio: 'ignore' }).unref(); } catch {}
    }
  }
}

module.exports = { GameMode };
