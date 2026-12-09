// Parseurs pour les formats Valve : VDF texte (libraryfolders.vdf, *.acf)
// et appinfo.vdf binaire (noms + types de toutes les applis de la bibliothèque Steam).

function parseText(src) {
  let i = 0;
  const n = src.length;

  function skip() {
    while (i < n) {
      const c = src[i];
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n') i++;
      else if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; }
      else break;
    }
  }

  function token() {
    skip();
    if (src[i] === '"') {
      i++;
      let out = '';
      while (i < n && src[i] !== '"') {
        if (src[i] === '\\' && i + 1 < n) { out += src[i + 1] === 'n' ? '\n' : src[i + 1]; i += 2; }
        else out += src[i++];
      }
      i++;
      return out;
    }
    if (src[i] === '{' || src[i] === '}') return src[i++];
    let out = '';
    while (i < n && !/[\s{}"]/.test(src[i])) out += src[i++];
    return out;
  }

  function object() {
    const obj = {};
    for (;;) {
      skip();
      if (i >= n) return obj;
      if (src[i] === '}') { i++; return obj; }
      const key = token();
      skip();
      if (src[i] === '{') { i++; obj[key] = object(); }
      else obj[key] = token();
    }
  }

  return object();
}

// appinfo.vdf : versions 27 (0x07564427), 28 (…28) et 29 (…29, clés dans une table de chaînes).
function parseAppInfo(buf, wanted) {
  const magic = buf.readUInt32LE(0);
  const version = magic & 0xff;
  if ((magic >>> 8) !== 0x075644 || version < 0x27 || version > 0x29) {
    throw new Error('Format appinfo.vdf inconnu : 0x' + magic.toString(16));
  }
  let off = 8;
  let strings = null;
  if (version >= 0x29) {
    const tableOff = Number(buf.readBigInt64LE(8));
    off = 16;
    strings = [];
    let p = tableOff;
    const count = buf.readUInt32LE(p); p += 4;
    for (let k = 0; k < count; k++) {
      const end = buf.indexOf(0, p);
      strings.push(buf.toString('utf8', p, end));
      p = end + 1;
    }
  }

  const out = new Map();

  function cstr(pos) {
    const end = buf.indexOf(0, pos);
    return [buf.toString('utf8', pos, end), end + 1];
  }

  function readKV(pos, end) {
    const obj = {};
    while (pos < end) {
      const type = buf[pos++];
      if (type === 0x08) return [obj, pos];
      let key;
      if (strings) { key = strings[buf.readUInt32LE(pos)]; pos += 4; }
      else [key, pos] = cstr(pos);
      switch (type) {
        case 0x00: { const [sub, np] = readKV(pos, end); obj[key] = sub; pos = np; break; }
        case 0x01: { const [s, np] = cstr(pos); obj[key] = s; pos = np; break; }
        case 0x02: obj[key] = buf.readInt32LE(pos); pos += 4; break;
        case 0x03: obj[key] = buf.readFloatLE(pos); pos += 4; break;
        case 0x04: case 0x06: pos += 4; break;
        case 0x07: case 0x0a: obj[key] = buf.readBigUInt64LE(pos).toString(); pos += 8; break;
        default: return [obj, end]; // type inconnu : on abandonne ce bloc proprement
      }
    }
    return [obj, pos];
  }

  for (;;) {
    const appid = buf.readUInt32LE(off);
    if (appid === 0) break;
    const size = buf.readUInt32LE(off + 4);
    const blockEnd = off + 8 + size;
    // infoState(4) lastUpdated(4) picsToken(8) sha1(20) changeNumber(4) [+ sha1 binaire(20) en v28+]
    const kvStart = off + 8 + 4 + 4 + 8 + 20 + 4 + (version >= 0x28 ? 20 : 0);
    if (!wanted || wanted.has(appid)) {
      try {
        const [kv] = readKV(kvStart, blockEnd);
        const common = (kv.appinfo || kv).common || {};
        out.set(appid, { name: common.name, type: String(common.type || '').toLowerCase() });
      } catch { /* entrée illisible : ignorée */ }
    }
    off = blockEnd;
  }
  return out;
}

module.exports = { parseText, parseAppInfo };
