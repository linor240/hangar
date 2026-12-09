// Réglages : onglets Général / Mode jeu / Comptes, capture du raccourci clavier.
const Settings = {
  hotkey: '',

  open() {
    const s = H.settings;
    $('#set-autostart').checked = !!s.autostart;
    $('#set-tray').checked = !!s.closeToTray;
    $('#set-minimize').checked = !!s.minimizeOnLaunch;
    $('#set-motion').checked = localStorage.getItem('hangar.reduceMotion') === '1';
    this.hotkey = s.hotkey || '';
    $('#set-hotkey').value = this.hotkey || 'Désactivé';
    $('#set-gm').checked = !!s.gameMode?.enabled;
    $('#set-gm-power').checked = s.gameMode?.powerPlan !== false;
    $('#set-gm-apps').value = (s.gameMode?.closeApps || []).join('\n');
    $('#set-steamkey').value = s.steamApiKey || '';
    $('#set-discord').value = s.discordClientId || '';
    $('#set-sources').innerHTML = Object.entries(H.sources).filter(([k]) => k !== 'custom').map(([, x]) =>
      `<div>${esc(x.name)} : ${x.status === 'ok' ? 'détecté' + (x.user ? ` (compte ${esc(x.user)})` : '') : x.status === 'absent' ? 'pas installé' : 'erreur — ' + esc(x.error)}</div>`).join('');
    this.tab('general');
    $('#settings').showModal();
  },

  tab(name) {
    $$('#set-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    $$('.set-page').forEach(p => (p.hidden = p.dataset.page !== name));
  },

  async save() {
    // Préférence d'affichage, gardée dans l'interface : Windows « effets d'animation » désactivés ne coupe plus tout
    localStorage.setItem('hangar.reduceMotion', $('#set-motion').checked ? '1' : '0');
    document.body.classList.toggle('reduce-motion', $('#set-motion').checked);
    const before = H.settings.steamApiKey;
    const r = await api.saveSettings({
      autostart: $('#set-autostart').checked,
      closeToTray: $('#set-tray').checked,
      minimizeOnLaunch: $('#set-minimize').checked,
      hotkey: this.hotkey,
      gameMode: {
        enabled: $('#set-gm').checked,
        powerPlan: $('#set-gm-power').checked,
        closeApps: $('#set-gm-apps').value.split(/[\n,]/).map(x => x.trim()).filter(Boolean),
      },
      steamApiKey: $('#set-steamkey').value,
      discordClientId: $('#set-discord').value,
    });
    H.settings = r.settings;
    App.hotkeyHint();
    if (!r.hotkeyOk) toast(`Le raccourci ${this.hotkey} est déjà pris par une autre appli`, 4000);
    else toast('Réglages enregistrés');
    if ((H.settings.steamApiKey || '') !== (before || '')) { toast('Clé Steam enregistrée, rescan…'); await refresh(); }
  },

  init() {
    $$('#set-tabs button').forEach(b => b.onclick = () => this.tab(b.dataset.tab));
    $('#btn-settings').onclick = () => this.open();
    $('#settings').onclose = () => { if ($('#settings').returnValue === 'ok') this.save(); };
    const hk = $('#set-hotkey');
    hk.onkeydown = (e) => {
      e.preventDefault();
      if (e.key === 'Tab') return;
      if (e.key === 'Backspace' || e.key === 'Delete') { this.hotkey = ''; hk.value = 'Désactivé'; return; }
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean);
      if (!mods.length && !/^F\d+$/.test(e.key)) { hk.value = 'Ajoute Ctrl, Alt ou Shift'; return; }
      const key = e.code === 'Space' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
      this.hotkey = [...mods, key].join('+');
      hk.value = this.hotkey;
    };
    hk.onfocus = () => { hk.value = 'Appuie sur ta combinaison…'; };
    hk.onblur = () => { hk.value = this.hotkey || 'Désactivé'; };
  },
};
