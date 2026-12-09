// Discord Rich Presence sans dépendance : on parle directement au pipe local de Discord.
// Il faut un « Application ID » créé sur discord.com/developers (gratuit), à coller dans les réglages.
const net = require('net');
const crypto = require('crypto');

class DiscordPresence {
  constructor() {
    this.sock = null;
    this.clientId = null;
    this.ready = false;
    this.pending = null;
  }

  setClientId(id) {
    id = (id || '').trim();
    if (id === this.clientId) return;
    this.close();
    this.clientId = /^\d{15,25}$/.test(id) ? id : null;
  }

  frame(op, payload) {
    const json = Buffer.from(JSON.stringify(payload));
    const head = Buffer.alloc(8);
    head.writeInt32LE(op, 0);
    head.writeInt32LE(json.length, 4);
    return Buffer.concat([head, json]);
  }

  connect(i = 0) {
    if (!this.clientId || this.sock || i > 9) return;
    const sock = net.createConnection(`\\\\?\\pipe\\discord-ipc-${i}`);
    sock.once('error', () => { sock.destroy(); if (this.sock === sock) this.sock = null; this.connect(i + 1); });
    sock.once('connect', () => {
      this.sock = sock;
      sock.removeAllListeners('error');
      sock.on('error', () => this.close());
      sock.on('close', () => this.close());
      sock.write(this.frame(0, { v: 1, client_id: this.clientId }));
    });
    sock.on('data', (buf) => {
      // Premier message après la poignée de main : READY
      if (!this.ready && buf.length > 8 && buf.toString('utf8', 8).includes('"READY"')) {
        this.ready = true;
        if (this.pending !== null) this.send(this.pending);
      }
    });
  }

  send(activity) {
    if (!this.sock || !this.ready) { this.pending = activity; this.connect(); return; }
    this.pending = null;
    this.sock.write(this.frame(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity }, nonce: crypto.randomUUID() }));
  }

  playing(game, startSec) {
    if (!this.clientId) return;
    const img = [game.art?.header, game.art?.cover].find(u => /^https:/.test(u || ''));
    this.send({
      details: game.title,
      state: 'Lancé depuis Ludyssey',
      timestamps: { start: startSec * 1000 },
      assets: img ? { large_image: img, large_text: game.title } : undefined,
      instance: false,
    });
  }

  clear() {
    if (this.clientId && this.sock) this.send(null);
  }

  close() {
    try { this.sock?.destroy(); } catch {}
    this.sock = null;
    this.ready = false;
  }
}

module.exports = { DiscordPresence };
