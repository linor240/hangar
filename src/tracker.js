// Suivi du temps de jeu, quel que soit le launcher : un seul PowerShell en tâche de fond
// liste les exécutables en cours toutes les 10 s, et on les rapproche des dossiers des jeux.
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');
const procpaths = require('./procpaths');

const POLL_SEC = 10;
const MIN_SESSION_SEC = 60;

// Exécutables qui vivent dans le dossier d'un jeu sans être le jeu
const IGNORE = /\\(unins\d*|uninstall|crashreport|crashpad|unitycrashhandler\w*|easyanticheat_setup|vc_redist[^\\]*|dxsetup)\.exe$/i;

class Tracker extends EventEmitter {
  constructor(file) {
    super();
    this.file = file;
    this.data = { sessions: [] };
    try { this.data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
    this.matchers = [];
    this.running = new Map(); // id → { start, lastSeen, exe }
    this.proc = null;
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.data));
  }

  // Liste des jeux installés à reconnaître
  setGames(games) {
    this.matchers = [];
    for (const g of games) {
      if (!g.installed || g.tool) continue;
      if (g.source === 'custom' && g.launch?.type === 'exe') {
        this.matchers.push({ id: g.id, exact: g.launch.target.toLowerCase() });
      } else if (g.installPath && g.installPath.length > 8) {
        const dir = path.normalize(g.installPath).toLowerCase().replace(/\\?$/, '\\');
        this.matchers.push({ id: g.id, dir });
      }
    }
    // Les dossiers les plus longs d'abord : le plus précis gagne
    this.matchers.sort((a, b) => (b.dir || b.exact).length - (a.dir || a.exact).length);
  }

  start() {
    if (this.proc) return;
    // Accès minimal aux processus (voir procpaths.js) : rien que l'anti-triche puisse prendre pour une lecture mémoire
    const loop = `while ($true) { [Console]::Out.WriteLine('@@' + [HangarProc]::Paths($null)); [Console]::Out.Flush(); Start-Sleep -Seconds ${POLL_SEC} }`;
    this.proc = spawn('powershell.exe', procpaths.args(loop), { windowsHide: true });
    let buf = '';
    this.proc.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (line.startsWith('@@')) this.tick(line.slice(2).split('|'));
      }
    });
    this.proc.on('exit', () => { this.proc = null; });
  }

  stop() {
    for (const id of [...this.running.keys()]) this.end(id);
    this.proc?.kill();
    this.proc = null;
  }

  match(exe) {
    if (IGNORE.test(exe)) return null;
    const low = exe.toLowerCase();
    for (const m of this.matchers) {
      if (m.exact ? low === m.exact : low.startsWith(m.dir)) return m.id;
    }
    return null;
  }

  tick(paths) {
    const now = Math.floor(Date.now() / 1000);
    const seen = new Map();
    for (const p of paths) {
      const id = p && this.match(p);
      if (id && !seen.has(id)) seen.set(id, p);
    }
    for (const [id, exe] of seen) {
      const r = this.running.get(id);
      if (r) r.lastSeen = now;
      else {
        this.running.set(id, { start: now, lastSeen: now, exe });
        this.emit('start', id, now, exe);
      }
    }
    for (const id of [...this.running.keys()]) if (!seen.has(id)) this.end(id);
    this.emit('tick', this.snapshot());
  }

  end(id) {
    const r = this.running.get(id);
    if (!r) return;
    this.running.delete(id);
    const end = r.lastSeen + Math.round(POLL_SEC / 2);
    if (end - r.start >= MIN_SESSION_SEC) {
      this.data.sessions.push({ id, start: r.start, end });
      this.save();
    }
    this.emit('stop', id, end - r.start);
  }

  snapshot() {
    return [...this.running].map(([id, r]) => ({ id, start: r.start }));
  }

  sessions() {
    return this.data.sessions;
  }
}

module.exports = { Tracker };
