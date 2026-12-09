// Stockage : ce que tes jeux prennent sur chaque disque, et ceux qui dorment depuis longtemps.
// Ludyssey ne supprime rien lui-même : « Désinstaller » passe par le launcher du jeu.
const Storage = {
  drives: [],
  IDLE_DAYS: 60,
  lastKey: '',

  async render() {
    const box = $('#storage');
    try { this.drives = await api.drives(); } catch { this.drives = []; }
    const G = 1024 ** 3;
    const inst = visible().filter(g => g.installed && !g.tool);
    const onDrive = (l) => inst.filter(g => (g.installPath || '')[0]?.toUpperCase() === l);
    const idleSince = now() - this.IDLE_DAYS * DAY;
    const sleepers = inst.filter(g => g.size >= G && !isRunning(g.id) && (g.lastPlayed || 0) < idleSince).sort((a, b) => b.size - a.size);
    const free = sleepers.reduce((s, g) => s + g.size, 0);
    const all = inst.slice().sort((a, b) => (b.size || 0) - (a.size || 0));
    const max = Math.max(...all.map(g => g.size || 0), 1);
    const key = Clips.data.clips.length + '|' + this.drives.map(d => d.drive + Math.round(d.free / 1e8)).join() + '|' + all.map(g => g.id + ':' + (g.size || 0) + ':' + (g.lastPlayed || 0)).join();
    if (key === this.lastKey && box.childElementCount) return;
    const first = !this.lastKey;
    this.lastKey = key;

    const clips = Clips.data.clips;
    const clipsOn = (l) => clips.filter(c => c.path[0].toUpperCase() === l).reduce((s, c) => s + c.size, 0);
    const clipsTotal = clips.reduce((s, c) => s + c.size, 0);
    const drive = (d) => {
      const games = onDrive(d.drive).reduce((s, g) => s + (g.size || 0), 0);
      const cl = clipsOn(d.drive);
      const used = d.total - d.free;
      const pct = (v) => (v / d.total * 100).toFixed(2) + '%';
      const low = d.free / d.total < .1;
      return `<div class="drive${low ? ' low' : ''}">
        <div class="dh"><b>Disque ${esc(d.drive)}:</b><span>${esc(fmtSize(d.free))} libres sur ${esc(fmtSize(d.total))}</span></div>
        <div class="dbar"><i class="g" style="width:${pct(games)}"></i><i class="c" style="width:${pct(cl)}"></i><i class="o" style="width:${pct(Math.max(0, used - games - cl))}"></i></div>
        <div class="dl"><span><i class="g"></i>Jeux ${esc(fmtSize(games) || '0 Go')}</span>${cl ? `<span><i class="c"></i>Clips ${esc(fmtSize(cl))}</span>` : ''}<span><i class="o"></i>Le reste ${esc(fmtSize(Math.max(0, used - games - cl)))}</span><span><i class="f"></i>Libre ${esc(fmtSize(d.free))}</span></div>
      </div>`;
    };
    const last = (g) => g.lastPlayed ? 'Joué ' + fmtAgo(g.lastPlayed) : 'Jamais lancé';
    const row = (g, i) => `<div class="srow" data-id="${esc(g.id)}" style="--d:${Math.min(i * 30, 400)}ms">
        <span class="th"></span>
        <span class="tx"><b>${esc(g.title)}</b><small>${esc(SOURCE_META[g.source].label)} · ${esc(last(g))}${g.installPath ? ' · ' + esc(g.installPath[0].toUpperCase()) + ':' : ''}</small></span>
        <span class="sz"><b>${g.size ? esc(fmtSize(g.size)) : 'mesure…'}</b><i style="width:${((g.size || 0) / max * 100).toFixed(1)}%"></i></span>
        <span class="ac"><button class="btn-text small" data-act="folder">Dossier</button><button class="btn-text small danger" data-act="uninstall">Désinstaller</button></span>
      </div>`;

    box.classList.toggle('in', first);
    box.innerHTML = `
      <div class="drives">${this.drives.map(drive).join('')}</div>
      <div class="block free-up">
        ${sleepers.length ? `<h2>Tu peux libérer ${esc(fmtSize(free))}<small>${sleepers.length} jeu${sleepers.length > 1 ? 'x' : ''} pas lancé${sleepers.length > 1 ? 's' : ''} depuis plus de 2 mois</small></h2>
          <div class="slist">${sleepers.map(row).join('')}</div>`
        : `<h2>Rien qui dort<small>Tous tes jeux installés ont été lancés ces 2 derniers mois</small></h2>`}
      </div>
      ${clipsTotal >= 1024 ** 3 ? `<div class="block clips-space"><h2>Tes clips prennent ${esc(fmtSize(clipsTotal))}<small>${clips.length} vidéos, la plus ancienne du ${esc(fmtDate(clips[clips.length - 1].mtime, { day: "numeric", month: "long", year: "numeric" }))}</small></h2><button class="btn-text small" id="st-clips">Trier mes clips</button></div>` : ''}
      <div class="block">
        <h2>Tous tes jeux installés<small>du plus lourd au plus léger</small></h2>
        <div class="slist">${all.map(row).join('')}</div>
      </div>
      <p class="storage-note">« Désinstaller » ouvre le launcher du jeu (ou les paramètres Windows) : c'est lui qui désinstalle, Ludyssey ne supprime aucun fichier.</p>`;
    const sc = $('#st-clips', box);
    if (sc) sc.onclick = () => Clips.open();
    for (const r of $$('.srow', box)) {
      const g = game(r.dataset.id);
      Home.thumb($('.th', r), g);
      $('[data-act="folder"]', r).onclick = () => api.openFolder(g.id);
      $('[data-act="uninstall"]', r).onclick = async () => { const m = await api.uninstall(g.id); if (m) toast(m, 4000); };
      r.oncontextmenu = (e) => { e.preventDefault(); openMenu(g, e.clientX, e.clientY); };
      r.ondblclick = () => { Home.select(g.id); App.go('home'); };
    }
  },
};
